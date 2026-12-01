import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AdminRole } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../app.js';
import { formatInactiveStudentMessage, requireAdmin, requireStudent, requireSuperAdmin, signToken } from '../../middleware/auth.js';
import { sendPasswordResetEmail } from '../../config/mailer.js';

export const adminAuthRouter = Router();
export const studentAuthRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
});

// ============================================================================
// ADMIN AUTH & STAFF RBAC MANAGEMENT
// ============================================================================

const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

adminAuthRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const body = adminLoginSchema.parse(req.body);
    const admin = await prisma.adminUser.findUnique({
      where: { email: body.email.toLowerCase().trim() },
      include: { college: { select: { id: true, code: true, name: true } } },
    });
    if (!admin || !admin.isActive) {
      throw new AppError(401, 'Invalid email or inactive account');
    }
    const ok = await bcrypt.compare(body.password, admin.passwordHash);
    if (!ok) {
      throw new AppError(401, 'Invalid email or password');
    }
    const token = signToken({
      sub: admin.id,
      actor: 'ADMIN',
      role: admin.role,
      collegeId: admin.collegeId,
    });
    res.json({
      token,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        collegeId: admin.collegeId,
        college: admin.college,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.get('/me', requireAdmin, async (req, res, next) => {
  try {
    const admin = await prisma.adminUser.findUnique({
      where: { id: req.admin!.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        collegeId: true,
        isActive: true,
        college: { select: { id: true, code: true, name: true } },
      },
    });
    res.json({ admin });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.get('/users', requireAdmin, requireSuperAdmin, async (_req, res, next) => {
  try {
    const users = await prisma.adminUser.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        collegeId: true,
        isActive: true,
        createdAt: true,
        college: { select: { id: true, code: true, name: true } },
      },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

const createAdminUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.nativeEnum(AdminRole),
  collegeId: z.string().nullable().optional(),
});

adminAuthRouter.post('/users', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const body = createAdminUserSchema.parse(req.body);
    if (body.role === AdminRole.COLLEGE_STAFF && !body.collegeId) {
      throw new AppError(400, 'College assignment is required for COLLEGE_STAFF');
    }
    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await prisma.adminUser.create({
      data: {
        name: body.name.trim(),
        email: body.email.toLowerCase().trim(),
        passwordHash,
        role: body.role,
        collegeId: body.role === AdminRole.SUPER_ADMIN ? null : body.collegeId ?? null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        collegeId: true,
        isActive: true,
      },
    });
    res.status(201).json({ user: created });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.patch('/users/:id/status', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const updated = await prisma.adminUser.update({
      where: { id: String(req.params.id) },
      data: { isActive },
      select: { id: true, name: true, email: true, role: true, collegeId: true, isActive: true },
    });
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// STUDENT AUTH (NO SELF-REGISTRATION; CLICKABLE EMAIL RESET LINK)
// ============================================================================

const studentLoginSchema = z.object({
  identifier: z.string().min(2), // registrationNo OR email
  password: z.string().min(4),
});

studentAuthRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const body = studentLoginSchema.parse(req.body);
    const rawId = body.identifier.trim();
    const student = await prisma.student.findFirst({
      where: {
        OR: [
          { registrationNo: { equals: rawId, mode: 'insensitive' } },
          { email: rawId.toLowerCase() },
        ],
      },
      include: {
        college: { select: { id: true, code: true, name: true, city: true } },
        course: { select: { id: true, name: true, code: true, admissionType: true, durationYears: true } },
        session: { select: { id: true, name: true } },
      },
    });

    if (!student) {
      throw new AppError(401, 'Invalid Registration No / Email or password');
    }
    if (student.accountStatus !== 'ACTIVE') {
      throw new AppError(403, formatInactiveStudentMessage(student.accountStatus, student.dropoutReason));
    }

    const ok = await bcrypt.compare(body.password, student.passwordHash);
    if (!ok) {
      throw new AppError(401, 'Invalid Registration No / Email or password');
    }

    const token = signToken({
      sub: student.id,
      actor: 'STUDENT',
      collegeId: student.collegeId,
      registrationNo: student.registrationNo,
    });

    res.json({
      token,
      student: {
        id: student.id,
        registrationNo: student.registrationNo,
        studentName: student.studentName,
        email: student.email,
        studyYear: student.studyYear,
        mustChangePassword: student.mustChangePassword,
        college: student.college,
        course: student.course,
        session: student.session,
      },
    });
  } catch (err) {
    next(err);
  }
});

const forgotPasswordSchema = z.object({
  identifier: z.string().min(2),
});

studentAuthRouter.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { identifier } = forgotPasswordSchema.parse(req.body);
    const raw = identifier.trim();
    const student = await prisma.student.findFirst({
      where: {
        OR: [
          { registrationNo: { equals: raw, mode: 'insensitive' } },
          { email: raw.toLowerCase() },
        ],
      },
    });

    if (!student) {
      // Do not enumerate whether account exists in detail
      res.json({ ok: true, message: 'If an active student account matches, a password reset link has been sent to the registered email.' });
      return;
    }

    if (student.accountStatus !== 'ACTIVE') {
      throw new AppError(403, formatInactiveStudentMessage(student.accountStatus, student.dropoutReason));
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await prisma.student.update({
      where: { id: student.id },
      data: {
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: expiresAt,
      },
    });

    const resetUrl = `${env.RESET_WEB_URL}?token=${rawToken}`;
    await sendPasswordResetEmail({
      to: student.email,
      studentName: student.studentName,
      registrationNo: student.registrationNo,
      resetUrl,
    });

    res.json({
      ok: true,
      message: 'Password reset link has been sent to your registered email address.',
    });
  } catch (err) {
    next(err);
  }
});

const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(6, 'Password must be at least 6 characters'),
});

studentAuthRouter.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const body = resetPasswordSchema.parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(body.token).digest('hex');

    const student = await prisma.student.findFirst({
      where: {
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: { gt: new Date() },
      },
    });

    if (!student) {
      throw new AppError(400, 'Reset link is invalid or has expired');
    }
    if (student.accountStatus !== 'ACTIVE') {
      throw new AppError(403, formatInactiveStudentMessage(student.accountStatus, student.dropoutReason));
    }

    const passwordHash = await bcrypt.hash(body.newPassword, 10);
    await prisma.student.update({
      where: { id: student.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    });

    res.json({ ok: true, message: 'Password updated successfully. You can now log in on the Student Mobile App.' });
  } catch (err) {
    next(err);
  }
});

studentAuthRouter.get('/me', requireStudent, async (req, res, next) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: req.student!.id },
      select: {
        id: true,
        registrationNo: true,
        email: true,
        studentName: true,
        fatherName: true,
        motherName: true,
        dob: true,
        gender: true,
        category: true,
        studentMobile: true,
        guardianMobile: true,
        aadharNumber: true,
        abcApaarId: true,
        address: true,
        studyYear: true,
        accountStatus: true,
        college: { select: { id: true, code: true, name: true, city: true } },
        course: { select: { id: true, name: true, code: true, admissionType: true, durationYears: true } },
        session: { select: { id: true, name: true } },
      },
    });
    res.json({ student });
  } catch (err) {
    next(err);
  }
});
