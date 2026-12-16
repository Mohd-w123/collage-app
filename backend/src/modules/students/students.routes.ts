import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { AccountStatus, EnquiryStatus, LedgerDirection, LedgerEntryType, ReferralStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../app.js';
import { requireAdmin, requireSuperAdmin, resolveScopedCollegeFilter, resolveScopedCollegeId } from '../../middleware/auth.js';
import { getStudentFeeSummary } from '../fees/fee-ledger.service.js';
import { sendPasswordResetEmail, sendStudentStatusNotificationEmail } from '../../config/mailer.js';
import { toNum } from '../../utils/decimal.js';

export const adminStudentsRouter = Router();

function generateTempPassword(): string {
  return crypto.randomBytes(4).toString('hex') + 'A1!';
}

// List students with search, college RBAC filter, pending fee & doc progress
adminStudentsRouter.get('/', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const courseId = req.query.courseId as string | undefined;
    const status = req.query.accountStatus as AccountStatus | undefined;
    const search = (req.query.search as string | undefined)?.trim();
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 25));

    const where = {
      ...(scopedCollegeId ? { collegeId: scopedCollegeId } : {}),
      ...(courseId ? { courseId } : {}),
      ...(status ? { accountStatus: status } : {}),
      ...(search
        ? {
          OR: [
            { registrationNo: { contains: search, mode: 'insensitive' as const } },
            { enrollmentNo: { contains: search, mode: 'insensitive' as const } },
            { studentName: { contains: search, mode: 'insensitive' as const } },
            { email: { contains: search, mode: 'insensitive' as const } },
            { studentMobile: { contains: search, mode: 'insensitive' as const } },
            { guardianMobile: { contains: search, mode: 'insensitive' as const } },
          ],
        }
        : {}),
    };

    const [total, students] = await Promise.all([
      hasPagination ? prisma.student.count({ where }) : Promise.resolve(0),
      prisma.student.findMany({
        where,
        include: {
          college: { select: { id: true, code: true, name: true } },
          course: { select: { id: true, name: true, code: true, admissionType: true } },
          session: { select: { id: true, name: true } },
          documents: { select: { status: true } },
          ledgerEntries: {
            where: { isStudentVisible: true },
            select: { amount: true, direction: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        ...(hasPagination ? { skip: (page - 1) * limit, take: limit } : {}),
      }),
    ]);

    const items = students.map((st) => {
      let debits = 0;
      let credits = 0;
      for (const l of st.ledgerEntries) {
        if (l.direction === LedgerDirection.DEBIT) debits += toNum(l.amount);
        else credits += toNum(l.amount);
      }
      const pendingFee = Math.max(0, Math.round((debits - credits) * 100) / 100);
      const docStats = {
        approved: st.documents.filter((d) => d.status === 'APPROVED').length,
        pending: st.documents.filter((d) => d.status === 'PENDING').length,
        rejected: st.documents.filter((d) => d.status === 'REJECTED').length,
      };
      const { ledgerEntries: _l, documents: _d, passwordHash: _p, resetTokenHash: _r, ...rest } = st;
      return {
        ...rest,
        customFeeOverride: st.customFeeOverride ? toNum(st.customFeeOverride) : null,
        pendingFee,
        docStats,
      };
    });

    res.json({
      students: items,
      ...(hasPagination
        ? {
            pagination: {
              page,
              limit,
              total,
              totalPages: Math.max(1, Math.ceil(total / limit)),
            },
          }
        : {}),
    });
  } catch (err) {
    next(err);
  }
});

adminStudentsRouter.get('/:id', requireAdmin, async (req, res, next) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: String(req.params.id) },
      include: {
        college: true,
        course: true,
        session: true,
        documents: { include: { documentType: true } },
        referralsGiven: {
          include: { referredStudent: { select: { id: true, registrationNo: true, studentName: true } } },
        },
        referralReceived: {
          include: { referrerStudent: { select: { id: true, registrationNo: true, studentName: true } } },
        },
      },
    });
    if (!student) throw new AppError(404, 'Student not found');
    resolveScopedCollegeId(req, student.collegeId);

    const feeSummary = await getStudentFeeSummary(student.id, true);
    const { passwordHash: _p, resetTokenHash: _r, ...safeStudent } = student;
    res.json({
      student: {
        ...safeStudent,
        customFeeOverride: student.customFeeOverride ? toNum(student.customFeeOverride) : null,
      },
      feeSummary,
    });
  } catch (err) {
    next(err);
  }
});

const createStudentSchema = z.object({
  collegeId: z.string().min(1),
  courseId: z.string().min(1),
  sessionId: z.string().min(1),
  studyYear: z.coerce.number().int().min(1).max(6).default(1),
  registrationNo: z.string().min(3).optional(),
  enrollmentNo: z.string().optional(),
  email: z.string().email(),
  initialPassword: z.string().min(6).optional(),
  sendSetPasswordEmail: z.boolean().default(true),
  studentName: z.string().min(2),
  fatherName: z.string().min(2),
  motherName: z.string().optional(),
  dob: z.string().min(4),
  gender: z.string().min(1),
  category: z.string().optional().default(''),
  studentMobile: z.string().min(10).max(15),
  guardianMobile: z.string().optional(),
  aadharNumber: z.string().min(12).max(12),
  abcApaarId: z.string().optional(),
  address: z.string().optional(),
  customFeeOverride: z.coerce.number().min(0).optional(),
  enquiryId: z.string().optional(),
  referral: z
    .object({
      referrerStudentId: z.string().min(1),
      waiverAmount: z.coerce.number().positive(),
      autoApprove: z.boolean().default(false),
    })
    .optional(),
});

adminStudentsRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = createStudentSchema.parse(req.body);
    resolveScopedCollegeId(req, body.collegeId);

    const [college, course, session] = await Promise.all([
      prisma.college.findUnique({ where: { id: body.collegeId } }),
      prisma.course.findUnique({ where: { id: body.courseId } }),
      prisma.academicSession.findUnique({ where: { id: body.sessionId } }),
    ]);
    if (!college) throw new AppError(404, 'College not found');
    if (!course || course.collegeId !== college.id) {
      throw new AppError(400, 'Course does not belong to the selected college');
    }
    if (!session) throw new AppError(404, 'Academic session not found');

    const regNo =
      body.registrationNo?.trim().toUpperCase() ||
      `${college.code}-${session.name.slice(0, 4)}-${course.code}-${crypto.randomInt(100, 999)}`;

    const plainInitialPassword = body.initialPassword || generateTempPassword();
    const passwordHash = await bcrypt.hash(plainInitialPassword, 10);

    let resetRawToken: string | null = null;
    let resetTokenHash: string | null = null;
    let resetTokenExpiresAt: Date | null = null;
    if (body.sendSetPasswordEmail) {
      resetRawToken = crypto.randomBytes(32).toString('hex');
      resetTokenHash = crypto.createHash('sha256').update(resetRawToken).digest('hex');
      resetTokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    }

    // Check referral program setting if referral provided
    if (body.referral) {
      const refSetting = await prisma.systemSetting.findUnique({ where: { key: 'referral_program_enabled' } });
      const enabled = (refSetting?.valueJson as { enabled?: boolean } | null)?.enabled ?? true;
      if (!enabled) {
        throw new AppError(400, 'Referral program is currently disabled in system settings');
      }
      const referrer = await prisma.student.findUnique({ where: { id: body.referral.referrerStudentId } });
      if (!referrer) throw new AppError(404, 'Referring existing student not found');
    }

    const result = await prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          collegeId: college.id,
          courseId: course.id,
          sessionId: session.id,
          studyYear: body.studyYear,
          registrationNo: regNo,
          enrollmentNo: body.enrollmentNo?.trim() || null,
          email: body.email.toLowerCase().trim(),
          passwordHash,
          mustChangePassword: !body.initialPassword,
          resetTokenHash,
          resetTokenExpiresAt,
          accountStatus: AccountStatus.ACTIVE,
          studentName: body.studentName.trim(),
          fatherName: body.fatherName.trim(),
          motherName: body.motherName?.trim() || null,
          dob: body.dob.trim(),
          gender: body.gender.trim(),
          category: body.category.trim(),
          studentMobile: body.studentMobile.trim(),
          guardianMobile: body.guardianMobile?.trim() || null,
          aadharNumber: body.aadharNumber.trim(),
          abcApaarId: body.abcApaarId?.trim() || null,
          address: body.address?.trim() || null,
          customFeeOverride: body.customFeeOverride ?? null,
          createdByAdminId: req.admin!.id,
        },
      });

      // Initialize fee ledger from FeeStructure or customFeeOverride
      if (body.customFeeOverride !== undefined) {
        await tx.feeLedgerEntry.create({
          data: {
            studentId: student.id,
            collegeId: college.id,
            entryType: LedgerEntryType.BASE_FEE,
            title: `${course.name} (${session.name}) — Custom Admission Fee`,
            amount: body.customFeeOverride,
            direction: LedgerDirection.DEBIT,
            isStudentVisible: true,
            isReceipted: true,
            createdByAdminId: req.admin!.id,
          },
        });
      } else {
        const feeStructure = await tx.feeStructure.findUnique({
          where: {
            collegeId_courseId_sessionId: {
              collegeId: college.id,
              courseId: course.id,
              sessionId: session.id,
            },
          },
          include: { feeHeads: { where: { isDefaultOnAdmission: true } } },
        });

        if (feeStructure) {
          for (const fh of feeStructure.feeHeads) {
            if (toNum(fh.amount) <= 0) continue;
            await tx.feeLedgerEntry.create({
              data: {
                studentId: student.id,
                collegeId: college.id,
                entryType: LedgerEntryType.BASE_FEE,
                title: fh.name,
                amount: fh.amount,
                direction: LedgerDirection.DEBIT,
                isStudentVisible: fh.isStudentVisible,
                isReceipted: fh.isReceipted,
                createdByAdminId: req.admin!.id,
              },
            });
          }
        }
      }

      // Optional Referral link (credits REFERRING student on approval)
      let referralRecord = null;
      if (body.referral) {
        const referrer = await tx.student.findUniqueOrThrow({
          where: { id: body.referral.referrerStudentId },
        });
        let ledgerEntryId: string | null = null;
        if (body.referral.autoApprove) {
          const entry = await tx.feeLedgerEntry.create({
            data: {
              studentId: referrer.id,
              collegeId: referrer.collegeId,
              entryType: LedgerEntryType.REFERRAL_WAIVER,
              title: `Referral Waiver (Referred ${student.studentName} - ${student.registrationNo})`,
              amount: body.referral.waiverAmount,
              direction: LedgerDirection.CREDIT,
              isStudentVisible: true,
              isReceipted: true,
              referenceNote: `Referred ${student.registrationNo}`,
              createdByAdminId: req.admin!.id,
            },
          });
          ledgerEntryId = entry.id;
        }
        referralRecord = await tx.referral.create({
          data: {
            referrerStudentId: referrer.id,
            referredStudentId: student.id,
            waiverAmount: body.referral.waiverAmount,
            status: body.referral.autoApprove ? ReferralStatus.APPROVED : ReferralStatus.PENDING,
            ledgerEntryId,
            reviewedByAdminId: body.referral.autoApprove ? req.admin!.id : null,
            reviewedAt: body.referral.autoApprove ? new Date() : null,
          },
        });
      }

      if (body.enquiryId) {
        await tx.enquiry.update({
          where: { id: body.enquiryId },
          data: { status: EnquiryStatus.CONVERTED, convertedStudentId: student.id },
        });
      }

      return { student, referralRecord };
    });

    if (resetRawToken && result.student.email) {
      await sendPasswordResetEmail({
        to: result.student.email,
        studentName: result.student.studentName,
        registrationNo: result.student.registrationNo,
        resetUrl: `${env.RESET_WEB_URL}?token=${resetRawToken}`,
      });
    }

    const { passwordHash: _p, resetTokenHash: _r, ...safeStudent } = result.student;
    res.status(201).json({
      student: safeStudent,
      initialCredentials: {
        userId: result.student.registrationNo,
        email: result.student.email,
        temporaryPassword: plainInitialPassword,
        resetEmailSent: Boolean(resetRawToken),
      },
      referral: result.referralRecord,
    });
  } catch (err) {
    next(err);
  }
});

adminStudentsRouter.patch('/:id', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const existing = await prisma.student.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new AppError(404, 'Student not found');
    resolveScopedCollegeId(req, existing.collegeId);

    const body = z
      .object({
        studentName: z.string().trim().min(2).optional(),
        fatherName: z.string().trim().min(2).optional(),
        motherName: z.string().optional(),
        dob: z.string().trim().min(4).optional(),
        gender: z.string().trim().min(1).optional(),
        category: z.string().optional(),
        email: z.string().trim().email().or(z.literal('')).optional(),
        studentMobile: z.string().trim().min(10).max(15).optional(),
        guardianMobile: z.string().optional(),
        aadharNumber: z.string().trim().min(12).max(12).optional(),
        abcApaarId: z.string().optional(),
        enrollmentNo: z.string().optional(),
        address: z.string().optional(),
        studyYear: z.coerce.number().int().min(1).max(6).optional(),
        newPassword: z.string().optional(),
      })
      .parse(req.body);

    const normalizedEmail = body.email !== undefined ? body.email.toLowerCase().trim() || null : undefined;
    if (normalizedEmail && normalizedEmail !== existing.email) {
      const conflict = await prisma.student.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (conflict && conflict.id !== existing.id) {
        throw new AppError(409, 'Another student is already registered with this email');
      }
    }

    const passwordData: {
      passwordHash?: string;
      mustChangePassword?: boolean;
      resetTokenHash?: null;
      resetTokenExpiresAt?: null;
    } = {};
    if (body.newPassword !== undefined && body.newPassword !== '') {
      if (body.newPassword.length < 6) {
        throw new AppError(400, 'New password must be at least 6 characters');
      }
      passwordData.passwordHash = await bcrypt.hash(body.newPassword, 10);
      passwordData.mustChangePassword = false;
      passwordData.resetTokenHash = null;
      passwordData.resetTokenExpiresAt = null;
    }

    const updated = await prisma.student.update({
      where: { id: existing.id },
      data: {
        ...(body.studentName ? { studentName: body.studentName.trim() } : {}),
        ...(body.fatherName ? { fatherName: body.fatherName.trim() } : {}),
        ...(body.motherName !== undefined ? { motherName: body.motherName.trim() || null } : {}),
        ...(body.dob ? { dob: body.dob.trim() } : {}),
        ...(body.gender ? { gender: body.gender.trim() } : {}),
        ...(body.category !== undefined ? { category: body.category.trim() } : {}),
        ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
        ...(body.studentMobile ? { studentMobile: body.studentMobile.trim() } : {}),
        ...(body.guardianMobile !== undefined ? { guardianMobile: body.guardianMobile.trim() || null } : {}),
        ...(body.aadharNumber ? { aadharNumber: body.aadharNumber.trim() } : {}),
        ...(body.abcApaarId !== undefined ? { abcApaarId: body.abcApaarId.trim() || null } : {}),
        ...(body.enrollmentNo !== undefined ? { enrollmentNo: body.enrollmentNo.trim() || null } : {}),
        ...(body.address !== undefined ? { address: body.address.trim() || null } : {}),
        ...(body.studyYear ? { studyYear: body.studyYear } : {}),
        ...passwordData,
      },
    });
    const { passwordHash: _p, resetTokenHash: _r, ...safeStudent } = updated;
    res.json({
      student: safeStudent,
      passwordUpdated: Boolean(passwordData.passwordHash),
    });
  } catch (err) {
    next(err);
  }
});

adminStudentsRouter.patch('/:id/status', requireAdmin, async (req, res, next) => {
  try {
    const existing = await prisma.student.findUnique({
      where: { id: String(req.params.id) },
      include: { college: { select: { name: true } } },
    });
    if (!existing) throw new AppError(404, 'Student not found');
    resolveScopedCollegeId(req, existing.collegeId);

    const body = z
      .object({
        accountStatus: z.nativeEnum(AccountStatus),
        reason: z.string().trim().max(500).optional(),
        notifyStudent: z.boolean().default(true),
      })
      .parse(req.body);

    const cleanedReason = body.reason?.trim() || null;
    if (body.accountStatus !== AccountStatus.ACTIVE && !cleanedReason) {
      throw new AppError(400, `Please provide a reason before marking the student as ${body.accountStatus}`);
    }

    const updated = await prisma.student.update({
      where: { id: existing.id },
      data: {
        accountStatus: body.accountStatus,
        dropoutReason: body.accountStatus === AccountStatus.ACTIVE ? null : cleanedReason,
        droppedOutAt: body.accountStatus === AccountStatus.ACTIVE ? null : new Date(),
      },
      select: {
        id: true,
        registrationNo: true,
        studentName: true,
        email: true,
        accountStatus: true,
        dropoutReason: true,
        droppedOutAt: true,
      },
    });

    let notificationSent = false;
    let notificationMessage = `Student status updated to ${updated.accountStatus}.`;
    if (body.notifyStudent && existing.email) {
      try {
        const sentViaSmtp = await sendStudentStatusNotificationEmail({
          to: existing.email,
          studentName: existing.studentName,
          registrationNo: existing.registrationNo,
          collegeName: existing.college.name,
          status: updated.accountStatus,
          reason: updated.dropoutReason,
        });
        notificationSent = true;
        notificationMessage = sentViaSmtp
          ? `${updated.studentName} marked as ${updated.accountStatus} and notified at ${existing.email}.`
          : `${updated.studentName} marked as ${updated.accountStatus} (notification logged in dev mailer for ${existing.email}).`;
      } catch (mailErr) {
        console.error('Failed to send student status notification email:', mailErr);
        notificationMessage = `${updated.studentName} marked as ${updated.accountStatus}, but email notification to ${existing.email} failed.`;
      }
    }

    res.json({ student: updated, notificationSent, notificationMessage });
  } catch (err) {
    next(err);
  }
});

adminStudentsRouter.post('/:id/reset-password', requireAdmin, async (req, res, next) => {
  try {
    const existing = await prisma.student.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new AppError(404, 'Student not found');
    resolveScopedCollegeId(req, existing.collegeId);

    const body = z
      .object({
        mode: z.enum(['EMAIL_LINK', 'TEMP_PASSWORD']).default('EMAIL_LINK'),
        newPassword: z.string().min(6).optional(),
      })
      .parse(req.body);

    if (body.mode === 'EMAIL_LINK') {
      if (!existing.email) {
        throw new AppError(400, 'This student has no email address on file. Add an email via Edit or set a password directly.');
      }
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      await prisma.student.update({
        where: { id: existing.id },
        data: {
          resetTokenHash: tokenHash,
          resetTokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      await sendPasswordResetEmail({
        to: existing.email,
        studentName: existing.studentName,
        registrationNo: existing.registrationNo,
        resetUrl: `${env.RESET_WEB_URL}?token=${rawToken}`,
      });
      res.json({ ok: true, message: `Password reset email sent to ${existing.email}` });
      return;
    }

    const tempPass = body.newPassword || generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPass, 10);
    await prisma.student.update({
      where: { id: existing.id },
      data: { passwordHash, mustChangePassword: true, resetTokenHash: null, resetTokenExpiresAt: null },
    });
    res.json({ ok: true, temporaryPassword: tempPass, userId: existing.registrationNo });
  } catch (err) {
    next(err);
  }
});
