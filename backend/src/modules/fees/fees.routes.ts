import { Router } from 'express';
import { z } from 'zod';
import { LedgerDirection, LedgerEntryType, PaymentMode } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../app.js';
import { requireAdmin, requireStudent, resolveScopedCollegeFilter, resolveScopedCollegeId } from '../../middleware/auth.js';
import { getStudentFeeSummary } from './fee-ledger.service.js';
import { generateReceiptPdf } from '../../utils/receipt-pdf.js';
import { toNum } from '../../utils/decimal.js';

export const adminFeesRouter = Router();
export const studentFeesRouter = Router();

// Admin: Get full fee summary (including non-receipted admin-only entries)
adminFeesRouter.get('/student/:studentId', requireAdmin, async (req, res, next) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: String(req.params.studentId) },
      select: { id: true, collegeId: true, registrationNo: true, studentName: true },
    });
    if (!student) throw new AppError(404, 'Student not found');
    resolveScopedCollegeId(req, student.collegeId);

    const summary = await getStudentFeeSummary(student.id, true);
    res.json({ student, summary });
  } catch (err) {
    next(err);
  }
});

const customChargeSchema = z.object({
  studentId: z.string().optional(),
  collegeId: z.string().optional(),
  courseId: z.string().optional(),
  sessionId: z.string().optional(),
  title: z.string().min(2),
  amount: z.coerce.number().positive(),
  isReceipted: z.boolean().default(true),
  referenceNote: z.string().optional(),
});

// Admin: Add Custom Fee (Student-visible Receipted OR Admin-only Non-Receipted)
adminFeesRouter.post('/custom-charge', requireAdmin, async (req, res, next) => {
  try {
    const body = customChargeSchema.parse(req.body);
    if (!body.studentId && !body.collegeId) {
      throw new AppError(400, 'Provide either studentId or collegeId (+ optional courseId/sessionId)');
    }

    let targetStudents: Array<{ id: string; collegeId: string }> = [];
    if (body.studentId) {
      const student = await prisma.student.findUnique({
        where: { id: body.studentId },
        select: { id: true, collegeId: true },
      });
      if (!student) throw new AppError(404, 'Student not found');
      resolveScopedCollegeId(req, student.collegeId);
      targetStudents = [student];
    } else {
      const scopedCollegeId = resolveScopedCollegeFilter(req, body.collegeId);
      targetStudents = await prisma.student.findMany({
        where: {
          ...(scopedCollegeId ? { collegeId: scopedCollegeId } : {}),
          ...(body.courseId ? { courseId: body.courseId } : {}),
          ...(body.sessionId ? { sessionId: body.sessionId } : {}),
        },
        select: { id: true, collegeId: true },
      });
    }

    if (targetStudents.length === 0) {
      throw new AppError(404, 'No matching students found for custom fee charge');
    }

    const entryType = body.isReceipted ? LedgerEntryType.CUSTOM_FEE : LedgerEntryType.NON_RECEIPTED_INTERNAL;
    const isStudentVisible = body.isReceipted;

    const created = await prisma.$transaction(
      targetStudents.map((s) =>
        prisma.feeLedgerEntry.create({
          data: {
            studentId: s.id,
            collegeId: s.collegeId,
            entryType,
            title: body.title.trim(),
            amount: body.amount,
            direction: LedgerDirection.DEBIT,
            isStudentVisible,
            isReceipted: body.isReceipted,
            referenceNote: body.referenceNote?.trim() || null,
            createdByAdminId: req.admin!.id,
          },
        }),
      ),
    );

    res.status(201).json({
      count: created.length,
      isStudentVisible,
      isReceipted: body.isReceipted,
    });
  } catch (err) {
    next(err);
  }
});

const offlinePaymentSchema = z.object({
  studentId: z.string().min(1),
  amount: z.coerce.number().positive(),
  paymentMode: z.enum(['OFFLINE_CASH', 'OFFLINE_BANK']).default('OFFLINE_CASH'),
  referenceNote: z.string().optional(),
});

// Admin: Record offline payment + issue sequential college receipt PDF
adminFeesRouter.post('/offline-payment', requireAdmin, async (req, res, next) => {
  try {
    const body = offlinePaymentSchema.parse(req.body);

    const { receipt, student, college, course, session } = await prisma.$transaction(async (tx) => {
      const st = await tx.student.findUnique({
        where: { id: body.studentId },
        include: { college: true, course: true, session: true },
      });
      if (!st) throw new AppError(404, 'Student not found');
      resolveScopedCollegeId(req, st.collegeId);

      const summary = await getStudentFeeSummary(st.id, false, tx);
      if (body.amount > summary.pendingFee) {
        throw new AppError(400, `Payment amount (${body.amount}) exceeds pending balance (${summary.pendingFee})`);
      }

      const ledgerEntry = await tx.feeLedgerEntry.create({
        data: {
          studentId: st.id,
          collegeId: st.collegeId,
          entryType: LedgerEntryType.OFFLINE_PAYMENT,
          title: `Counter Payment (${body.paymentMode === 'OFFLINE_CASH' ? 'Cash' : 'Bank/Cheque'})`,
          amount: body.amount,
          direction: LedgerDirection.CREDIT,
          isStudentVisible: true,
          isReceipted: true,
          referenceNote: body.referenceNote?.trim() || null,
          createdByAdminId: req.admin!.id,
        },
      });

      const fiscalYear = new Date().getFullYear();
      const counter = await tx.receiptCounter.upsert({
        where: { collegeId_fiscalYear: { collegeId: st.collegeId, fiscalYear } },
        update: { lastSeq: { increment: 1 } },
        create: { collegeId: st.collegeId, fiscalYear, lastSeq: 1 },
      });
      const receiptNo = `${st.college.receiptPrefix}-${fiscalYear}-${String(counter.lastSeq).padStart(4, '0')}`;

      const rec = await tx.receipt.create({
        data: {
          receiptNo,
          collegeId: st.collegeId,
          studentId: st.id,
          ledgerEntryId: ledgerEntry.id,
          amount: body.amount,
          paymentMode: body.paymentMode as PaymentMode,
        },
      });

      return { receipt: rec, student: st, college: st.college, course: st.course, session: st.session };
    });

    const pdfKey = await generateReceiptPdf({
      receiptNo: receipt.receiptNo,
      collegeCode: college.code,
      collegeName: college.name,
      collegeCity: college.city,
      studentName: student.studentName,
      registrationNo: student.registrationNo,
      courseName: course.name,
      sessionName: session.name,
      amount: toNum(receipt.amount),
      paymentMode: receipt.paymentMode,
      gatewayPaymentId: body.referenceNote || 'Office Counter',
      collectedBy: req.admin!.name,
      issuedAt: receipt.issuedAt,
    });

    const finalReceipt = await prisma.receipt.update({
      where: { id: receipt.id },
      data: { pdfFileKey: pdfKey },
    });

    res.status(201).json({
      receipt: {
        ...finalReceipt,
        amount: toNum(finalReceipt.amount),
        collectedBy: {
          id: req.admin!.id,
          name: req.admin!.name,
          role: req.admin!.role,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// Admin: List offline / counter payment receipts with fee collector name
adminFeesRouter.get('/offline-payments', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const receipts = await prisma.receipt.findMany({
      where: {
        paymentMode: { in: [PaymentMode.OFFLINE_CASH, PaymentMode.OFFLINE_BANK] },
        ...(scopedCollegeId ? { collegeId: scopedCollegeId } : {}),
      },
      include: {
        college: { select: { id: true, code: true, name: true } },
        student: { select: { id: true, registrationNo: true, studentName: true } },
        ledgerEntry: {
          select: {
            referenceNote: true,
            createdByAdmin: { select: { id: true, name: true, role: true } },
          },
        },
      },
      orderBy: { issuedAt: 'desc' },
      take: 250,
    });

    res.json({
      collections: receipts.map((r) => ({
        id: r.id,
        receiptNo: r.receiptNo,
        amount: toNum(r.amount),
        paymentMode: r.paymentMode,
        issuedAt: r.issuedAt,
        referenceNote: r.ledgerEntry?.referenceNote || null,
        college: r.college,
        student: r.student,
        collectedBy: r.ledgerEntry?.createdByAdmin || null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Student App: View ONLY student-visible fee breakdown (non-receipted admin charges excluded)
studentFeesRouter.get('/', requireStudent, async (req, res, next) => {
  try {
    const summary = await getStudentFeeSummary(req.student!.id, false);
    res.json({ feeSummary: summary });
  } catch (err) {
    next(err);
  }
});
