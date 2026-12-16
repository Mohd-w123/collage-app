import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AdminRole } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../app.js';
import { formatInactiveStudentMessage, requireAdmin, requireStudent, requireSuperAdmin, signToken } from '../../middleware/auth.js';
import { sendAdminPasswordResetEmail, sendPasswordResetEmail } from '../../config/mailer.js';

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

const ADMIN_COLLEGE_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  collegeId: true,
  isActive: true,
  createdAt: true,
  college: { select: { id: true, code: true, name: true } },
  colleges: {
    orderBy: { assignedAt: 'asc' as const },
    select: { college: { select: { id: true, code: true, name: true } } },
  },
};

function formatAdminUser(admin: {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  collegeId: string | null;
  isActive: boolean;
  createdAt?: Date;
  college: { id: string; code: string; name: string } | null;
  colleges?: Array<{ college: { id: string; code: string; name: string } }>;
}) {
  const collegeMap = new Map<string, { id: string; code: string; name: string }>();
  for (const link of admin.colleges || []) {
    collegeMap.set(link.college.id, link.college);
  }
  if (admin.college && !collegeMap.has(admin.college.id)) {
    collegeMap.set(admin.college.id, admin.college);
  }
  const colleges = admin.role === AdminRole.SUPER_ADMIN ? [] : Array.from(collegeMap.values());
  const collegeIds = colleges.map((c) => c.id);

  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role,
    collegeId: admin.role === AdminRole.SUPER_ADMIN ? null : admin.collegeId ?? collegeIds[0] ?? null,
    collegeIds,
    college: admin.role === AdminRole.SUPER_ADMIN ? null : admin.college ?? colleges[0] ?? null,
    colleges,
    isActive: admin.isActive,
    ...(admin.createdAt ? { createdAt: admin.createdAt } : {}),
  };
}

function normalizeRequestedCollegeIds(input: { collegeIds?: string[]; collegeId?: string | null }): string[] | undefined {
  if (input.collegeIds !== undefined) {
    return Array.from(new Set(input.collegeIds.map((id) => id.trim()).filter(Boolean)));
  }
  if (input.collegeId !== undefined) {
    return input.collegeId ? [input.collegeId.trim()] : [];
  }
  return undefined;
}

const adminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

adminAuthRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const body = adminLoginSchema.parse(req.body);
    const admin = await prisma.adminUser.findUnique({
      where: { email: body.email.toLowerCase().trim() },
      include: {
        college: { select: { id: true, code: true, name: true } },
        colleges: {
          orderBy: { assignedAt: 'asc' },
          select: { college: { select: { id: true, code: true, name: true } } },
        },
      },
    });
    if (!admin || !admin.isActive) {
      throw new AppError(401, 'Invalid email or inactive account');
    }
    const ok = await bcrypt.compare(body.password, admin.passwordHash);
    if (!ok) {
      throw new AppError(401, 'Invalid email or password');
    }
    const formatted = formatAdminUser(admin);
    const token = signToken({
      sub: admin.id,
      actor: 'ADMIN',
      role: admin.role,
      collegeId: formatted.collegeId,
      collegeIds: formatted.collegeIds,
    });
    res.json({
      token,
      admin: formatted,
    });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.get('/me', requireAdmin, async (req, res, next) => {
  try {
    const admin = await prisma.adminUser.findUnique({
      where: { id: req.admin!.id },
      select: ADMIN_COLLEGE_SELECT,
    });
    res.json({ admin: admin ? formatAdminUser(admin) : null });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.get('/users', requireAdmin, requireSuperAdmin, async (_req, res, next) => {
  try {
    const users = await prisma.adminUser.findMany({
      orderBy: { createdAt: 'desc' },
      select: ADMIN_COLLEGE_SELECT,
    });
    res.json({ users: users.map(formatAdminUser) });
  } catch (err) {
    next(err);
  }
});

function signAdminResetToken(admin: { id: string; passwordHash: string }): string {
  return jwt.sign(
    { sub: admin.id, purpose: 'ADMIN_PASSWORD_RESET' },
    `${env.JWT_SECRET}:${admin.passwordHash}`,
    { expiresIn: '30m' },
  );
}

function buildAdminResetUrl(token: string): string {
  const separator = env.RESET_WEB_URL.includes('?') ? '&' : '?';
  return `${env.RESET_WEB_URL}${separator}type=admin&token=${encodeURIComponent(token)}`;
}

const createAdminUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.nativeEnum(AdminRole),
  collegeId: z.string().nullable().optional(),
  collegeIds: z.array(z.string().min(1)).optional(),
  sendResetEmail: z.boolean().optional().default(false),
});

adminAuthRouter.post('/users', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const body = createAdminUserSchema.parse(req.body);
    const requestedIds = normalizeRequestedCollegeIds(body) ?? [];
    const assignedCollegeIds = body.role === AdminRole.SUPER_ADMIN ? [] : requestedIds;

    if (body.role === AdminRole.COLLEGE_STAFF && assignedCollegeIds.length === 0) {
      throw new AppError(400, 'Assign at least one college for COLLEGE_STAFF');
    }

    if (assignedCollegeIds.length > 0) {
      const validColleges = await prisma.college.findMany({
        where: { id: { in: assignedCollegeIds } },
        select: { id: true },
      });
      if (validColleges.length !== assignedCollegeIds.length) {
        throw new AppError(400, 'One or more selected colleges were not found');
      }
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await prisma.adminUser.create({
      data: {
        name: body.name.trim(),
        email: body.email.toLowerCase().trim(),
        passwordHash,
        role: body.role,
        collegeId: assignedCollegeIds[0] ?? null,
        ...(assignedCollegeIds.length > 0
          ? {
              colleges: {
                create: assignedCollegeIds.map((cId) => ({ collegeId: cId })),
              },
            }
          : {}),
      },
      select: ADMIN_COLLEGE_SELECT,
    });

    if (body.sendResetEmail) {
      const token = signAdminResetToken({ id: created.id, passwordHash });
      await sendAdminPasswordResetEmail({
        to: created.email,
        name: created.name,
        role: created.role,
        resetUrl: buildAdminResetUrl(token),
      });
    }

    res.status(201).json({ user: formatAdminUser(created), resetEmailSent: body.sendResetEmail });
  } catch (err) {
    next(err);
  }
});

const updateAdminUserSchema = z.object({
  name: z.string().min(2).optional(),
  email: z.string().email().optional(),
  role: z.nativeEnum(AdminRole).optional(),
  collegeId: z.string().nullable().optional(),
  collegeIds: z.array(z.string().min(1)).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

adminAuthRouter.patch('/users/:id', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const userId = String(req.params.id);
    const existing = await prisma.adminUser.findUnique({
      where: { id: userId },
      include: { colleges: { select: { collegeId: true }, orderBy: { assignedAt: 'asc' } } },
    });
    if (!existing) throw new AppError(404, 'Admin/staff user not found');

    const body = updateAdminUserSchema.parse(req.body);
    const nextRole = body.role ?? existing.role;
    const requestedIds = normalizeRequestedCollegeIds(body);
    const existingIds = Array.from(
      new Set([
        ...(existing.collegeId ? [existing.collegeId] : []),
        ...existing.colleges.map((c) => c.collegeId),
      ]),
    );
    const nextCollegeIds =
      nextRole === AdminRole.SUPER_ADMIN
        ? []
        : requestedIds !== undefined
          ? requestedIds
          : existingIds;

    if (nextRole === AdminRole.COLLEGE_STAFF && nextCollegeIds.length === 0) {
      throw new AppError(400, 'Assign at least one college for COLLEGE_STAFF');
    }
    if (req.admin!.id === existing.id) {
      if (body.isActive === false) {
        throw new AppError(400, 'You cannot deactivate your own active Super Admin login');
      }
      if (nextRole !== AdminRole.SUPER_ADMIN) {
        throw new AppError(400, 'You cannot demote your own Super Admin role');
      }
    }

    if (nextCollegeIds.length > 0 && (requestedIds !== undefined || body.role !== undefined)) {
      const validColleges = await prisma.college.findMany({
        where: { id: { in: nextCollegeIds } },
        select: { id: true },
      });
      if (validColleges.length !== nextCollegeIds.length) {
        throw new AppError(400, 'One or more selected colleges were not found');
      }
    }

    const passwordHash = body.newPassword ? await bcrypt.hash(body.newPassword, 10) : undefined;
    const shouldSyncColleges = requestedIds !== undefined || body.role !== undefined;

    const updated = await prisma.$transaction(async (tx) => {
      if (shouldSyncColleges) {
        await tx.adminUserCollege.deleteMany({ where: { adminUserId: existing.id } });
        if (nextCollegeIds.length > 0) {
          await tx.adminUserCollege.createMany({
            data: nextCollegeIds.map((cId) => ({ adminUserId: existing.id, collegeId: cId })),
          });
        }
      }

      return tx.adminUser.update({
        where: { id: existing.id },
        data: {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(body.email !== undefined ? { email: body.email.toLowerCase().trim() } : {}),
          ...(shouldSyncColleges ? { role: nextRole, collegeId: nextCollegeIds[0] ?? null } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          ...(passwordHash ? { passwordHash } : {}),
        },
        select: ADMIN_COLLEGE_SELECT,
      });
    });
    res.json({ user: formatAdminUser(updated) });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.patch('/users/:id/status', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    if (req.admin!.id === String(req.params.id) && !isActive) {
      throw new AppError(400, 'You cannot deactivate your own active Super Admin login');
    }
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

adminAuthRouter.post('/users/:id/reset-password', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const existing = await prisma.adminUser.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new AppError(404, 'Admin/staff user not found');

    const body = z
      .object({
        mode: z.enum(['EMAIL_LINK', 'SET_PASSWORD']).default('EMAIL_LINK'),
        newPassword: z.string().min(6, 'Password must be at least 6 characters').optional(),
      })
      .parse(req.body);

    if (body.mode === 'EMAIL_LINK') {
      if (!existing.isActive) {
        throw new AppError(400, 'Activate this staff/admin account before sending a password reset email');
      }
      const token = signAdminResetToken(existing);
      await sendAdminPasswordResetEmail({
        to: existing.email,
        name: existing.name,
        role: existing.role,
        resetUrl: buildAdminResetUrl(token),
      });
      res.json({ ok: true, message: `Set new password email link sent to ${existing.email}` });
      return;
    }

    if (!body.newPassword) {
      throw new AppError(400, 'newPassword is required when mode is SET_PASSWORD');
    }
    const passwordHash = await bcrypt.hash(body.newPassword, 10);
    await prisma.adminUser.update({
      where: { id: existing.id },
      data: { passwordHash },
    });
    res.json({ ok: true, message: `Password updated for ${existing.email}` });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const admin = await prisma.adminUser.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (admin && admin.isActive) {
      const token = signAdminResetToken(admin);
      await sendAdminPasswordResetEmail({
        to: admin.email,
        name: admin.name,
        role: admin.role,
        resetUrl: buildAdminResetUrl(token),
      });
    }

    res.json({
      ok: true,
      message: 'If an active staff/admin account matches that email, a set-new-password link has been sent.',
    });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({
        token: z.string().min(16),
        newPassword: z.string().min(6, 'Password must be at least 6 characters'),
      })
      .parse(req.body);

    const decodedUnverified = jwt.decode(body.token) as { sub?: string; purpose?: string } | null;
    if (!decodedUnverified?.sub || decodedUnverified.purpose !== 'ADMIN_PASSWORD_RESET') {
      throw new AppError(400, 'Invalid or expired admin password reset link');
    }

    const admin = await prisma.adminUser.findUnique({ where: { id: decodedUnverified.sub } });
    if (!admin || !admin.isActive) {
      throw new AppError(400, 'Invalid or expired admin password reset link');
    }

    try {
      const verified = jwt.verify(body.token, `${env.JWT_SECRET}:${admin.passwordHash}`) as {
        sub: string;
        purpose: string;
      };
      if (verified.sub !== admin.id || verified.purpose !== 'ADMIN_PASSWORD_RESET') {
        throw new Error('Mismatch');
      }
    } catch {
      throw new AppError(400, 'Invalid or expired admin password reset link');
    }

    const passwordHash = await bcrypt.hash(body.newPassword, 10);
    await prisma.adminUser.update({
      where: { id: admin.id },
      data: { passwordHash },
    });

    res.json({ ok: true, message: 'Admin/staff password updated successfully. You can now sign in.' });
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

    if (!student.email) {
      res.json({
        ok: true,
        message: 'If an active student account matches, a password reset link has been sent to the registered email.',
      });
      return;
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
