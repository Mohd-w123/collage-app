import { Router } from 'express';
import { z } from 'zod';
import { LedgerDirection, LedgerEntryType, ReferralStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../app.js';
import { requireAdmin, requireStudent, resolveScopedCollegeFilter, resolveScopedCollegeId } from '../../middleware/auth.js';
import { toNum } from '../../utils/decimal.js';

export const adminReferralsRouter = Router();
export const studentReferralsRouter = Router();

adminReferralsRouter.get('/', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const status = req.query.status as ReferralStatus | undefined;

    const referrals = await prisma.referral.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(scopedCollegeId
          ? {
              OR: [
                { referrerStudent: { collegeId: scopedCollegeId } },
                { referredStudent: { collegeId: scopedCollegeId } },
              ],
            }
          : {}),
      },
      include: {
        referrerStudent: {
          select: {
            id: true,
            registrationNo: true,
            studentName: true,
            college: { select: { id: true, code: true, name: true } },
          },
        },
        referredStudent: {
          select: {
            id: true,
            registrationNo: true,
            studentName: true,
            college: { select: { id: true, code: true, name: true } },
            course: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      referrals: referrals.map((r) => ({ ...r, waiverAmount: toNum(r.waiverAmount) })),
    });
  } catch (err) {
    next(err);
  }
});

const createReferralSchema = z.object({
  referrerStudentId: z.string().min(1),
  referredStudentId: z.string().min(1),
  waiverAmount: z.coerce.number().positive(),
  remarks: z.string().optional(),
});

adminReferralsRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = createReferralSchema.parse(req.body);
    if (body.referrerStudentId === body.referredStudentId) {
      throw new AppError(400, 'A student cannot refer themselves');
    }

    const [referrer, referred] = await Promise.all([
      prisma.student.findUnique({ where: { id: body.referrerStudentId } }),
      prisma.student.findUnique({ where: { id: body.referredStudentId } }),
    ]);
    if (!referrer || !referred) throw new AppError(404, 'Student not found');
    resolveScopedCollegeId(req, referred.collegeId);

    const existing = await prisma.referral.findUnique({
      where: { referredStudentId: body.referredStudentId },
    });
    if (existing) {
      throw new AppError(409, 'This newly admitted student already has a referral linked');
    }

    const created = await prisma.referral.create({
      data: {
        referrerStudentId: referrer.id,
        referredStudentId: referred.id,
        waiverAmount: body.waiverAmount,
        remarks: body.remarks?.trim() || null,
        status: ReferralStatus.PENDING,
      },
    });
    res.status(201).json({ referral: { ...created, waiverAmount: toNum(created.waiverAmount) } });
  } catch (err) {
    next(err);
  }
});

const reviewReferralSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  waiverAmount: z.coerce.number().positive().optional(),
  remarks: z.string().optional(),
});

// Approving a referral credits the REFERRING existing student's fee balance atomically
adminReferralsRouter.patch('/:id/review', requireAdmin, async (req, res, next) => {
  try {
    const body = reviewReferralSchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const referral = await tx.referral.findUnique({
        where: { id: String(req.params.id) },
        include: {
          referrerStudent: true,
          referredStudent: true,
        },
      });
      if (!referral) throw new AppError(404, 'Referral record not found');
      resolveScopedCollegeId(req, referral.referrerStudent.collegeId);

      if (referral.status !== ReferralStatus.PENDING) {
        throw new AppError(409, `Referral is already ${referral.status}`);
      }

      const finalAmount = body.waiverAmount ?? toNum(referral.waiverAmount);
      let ledgerEntryId: string | null = null;

      if (body.status === 'APPROVED') {
        const entry = await tx.feeLedgerEntry.create({
          data: {
            studentId: referral.referrerStudentId,
            collegeId: referral.referrerStudent.collegeId,
            entryType: LedgerEntryType.REFERRAL_WAIVER,
            title: `Referral Waiver (Referred ${referral.referredStudent.studentName} - ${referral.referredStudent.registrationNo})`,
            amount: finalAmount,
            direction: LedgerDirection.CREDIT,
            isStudentVisible: true,
            isReceipted: true,
            referenceNote: `Referral #${referral.id}`,
            createdByAdminId: req.admin!.id,
          },
        });
        ledgerEntryId = entry.id;
      }

      return tx.referral.update({
        where: { id: referral.id },
        data: {
          status: body.status,
          waiverAmount: finalAmount,
          remarks: body.remarks?.trim() || referral.remarks,
          ledgerEntryId,
          reviewedByAdminId: req.admin!.id,
          reviewedAt: new Date(),
        },
      });
    });

    res.json({ referral: { ...updated, waiverAmount: toNum(updated.waiverAmount) } });
  } catch (err) {
    next(err);
  }
});

// Student App: View referrals I gave and waivers credited to my account
studentReferralsRouter.get('/', requireStudent, async (req, res, next) => {
  try {
    const referralsGiven = await prisma.referral.findMany({
      where: { referrerStudentId: req.student!.id },
      include: {
        referredStudent: {
          select: {
            registrationNo: true,
            studentName: true,
            course: { select: { name: true } },
            college: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalApprovedWaiver = referralsGiven
      .filter((r) => r.status === ReferralStatus.APPROVED)
      .reduce((acc, r) => acc + toNum(r.waiverAmount), 0);

    res.json({
      totalApprovedWaiver,
      referrals: referralsGiven.map((r) => ({
        id: r.id,
        waiverAmount: toNum(r.waiverAmount),
        status: r.status,
        remarks: r.remarks,
        reviewedAt: r.reviewedAt,
        referredStudent: r.referredStudent,
      })),
    });
  } catch (err) {
    next(err);
  }
});
