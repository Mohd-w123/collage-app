import { Router } from 'express';
import { DocumentStatus, LedgerDirection, LedgerEntryType, ReferralStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { requireAdmin, requireStudent, resolveScopedCollegeFilter } from '../../middleware/auth.js';
import { getStudentFeeSummary } from '../fees/fee-ledger.service.js';
import { toNum } from '../../utils/decimal.js';

export const adminReportsRouter = Router();
export const studentDashboardRouter = Router();

// Admin Dashboard KPIs & 6-College Breakdown
adminReportsRouter.get('/dashboard', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);

    const [colleges, students, ledgerEntries, docCounts, referrals] = await Promise.all([
      prisma.college.findMany({
        where: scopedCollegeId ? { id: scopedCollegeId } : undefined,
        orderBy: { name: 'asc' },
      }),
      prisma.student.findMany({
        where: scopedCollegeId ? { collegeId: scopedCollegeId } : undefined,
        select: { id: true, collegeId: true, accountStatus: true },
      }),
      prisma.feeLedgerEntry.findMany({
        where: scopedCollegeId ? { collegeId: scopedCollegeId } : undefined,
        select: { collegeId: true, entryType: true, amount: true, direction: true, isStudentVisible: true },
      }),
      prisma.studentDocument.findMany({
        where: scopedCollegeId ? { student: { collegeId: scopedCollegeId } } : undefined,
        select: { status: true, student: { select: { collegeId: true } } },
      }),
      prisma.referral.findMany({
        where: {
          status: ReferralStatus.APPROVED,
          ...(scopedCollegeId ? { referrerStudent: { collegeId: scopedCollegeId } } : {}),
        },
        select: { waiverAmount: true, referrerStudent: { select: { collegeId: true } } },
      }),
    ]);

    const collegeStats = colleges.map((col) => {
      const colStudents = students.filter((s) => s.collegeId === col.id);
      const colLedger = ledgerEntries.filter((l) => l.collegeId === col.id);

      let charges = 0;
      let paid = 0;
      let waivers = 0;
      let nonReceipted = 0;

      for (const l of colLedger) {
        const amt = toNum(l.amount);
        if (!l.isStudentVisible) {
          nonReceipted += amt;
          continue;
        }
        if (l.direction === LedgerDirection.DEBIT) {
          charges += amt;
        } else {
          if (l.entryType === LedgerEntryType.REFERRAL_WAIVER) waivers += amt;
          else paid += amt;
        }
      }

      const pending = Math.max(0, charges - paid - waivers);
      const colDocs = docCounts.filter((d) => d.student.collegeId === col.id);

      return {
        collegeId: col.id,
        code: col.code,
        name: col.name,
        iciciBankAccountLabel: col.iciciBankAccountLabel,
        studentCount: colStudents.length,
        activeStudentCount: colStudents.filter((s) => s.accountStatus === 'ACTIVE').length,
        totalCollected: Math.round(paid * 100) / 100,
        totalPending: Math.round(pending * 100) / 100,
        totalWaivers: Math.round(waivers * 100) / 100,
        nonReceiptedInternalTotal: Math.round(nonReceipted * 100) / 100,
        pendingDocs: colDocs.filter((d) => d.status === DocumentStatus.PENDING).length,
        approvedDocs: colDocs.filter((d) => d.status === DocumentStatus.APPROVED).length,
        rejectedDocs: colDocs.filter((d) => d.status === DocumentStatus.REJECTED).length,
      };
    });

    const totals = {
      totalStudents: students.length,
      activeStudents: students.filter((s) => s.accountStatus === 'ACTIVE').length,
      totalCollected: collegeStats.reduce((a, b) => a + b.totalCollected, 0),
      totalPending: collegeStats.reduce((a, b) => a + b.totalPending, 0),
      totalWaivers: referrals.reduce((a, b) => a + toNum(b.waiverAmount), 0),
      nonReceiptedInternalTotal: collegeStats.reduce((a, b) => a + b.nonReceiptedInternalTotal, 0),
      pendingDocs: docCounts.filter((d) => d.status === DocumentStatus.PENDING).length,
      approvedDocs: docCounts.filter((d) => d.status === DocumentStatus.APPROVED).length,
      rejectedDocs: docCounts.filter((d) => d.status === DocumentStatus.REJECTED).length,
    };

    res.json({ totals, collegeStats });
  } catch (err) {
    next(err);
  }
});

// Admin Receipts & Collection Report
adminReportsRouter.get('/receipts', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const receipts = await prisma.receipt.findMany({
      where: scopedCollegeId ? { collegeId: scopedCollegeId } : undefined,
      include: {
        college: { select: { id: true, code: true, name: true, iciciBankAccountLabel: true } },
        student: { select: { id: true, registrationNo: true, studentName: true } },
        ledgerEntry: {
          select: {
            referenceNote: true,
            createdByAdmin: { select: { id: true, name: true, role: true } },
          },
        },
      },
      orderBy: { issuedAt: 'desc' },
      take: 200,
    });

    res.json({
      receipts: receipts.map((r) => ({
        ...r,
        amount: toNum(r.amount),
        collectedBy: r.ledgerEntry?.createdByAdmin || null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Student App Home Dashboard Aggregate
studentDashboardRouter.get('/', requireStudent, async (req, res, next) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: req.student!.id },
      include: {
        college: { select: { id: true, code: true, name: true, city: true } },
        course: { select: { id: true, name: true, code: true, admissionType: true, durationYears: true } },
        session: { select: { id: true, name: true } },
      },
    });
    if (!student) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }

    const [feeSummary, rules, docs, referralsGiven] = await Promise.all([
      getStudentFeeSummary(student.id, false),
      prisma.courseDocumentRule.findMany({
        where: { collegeId: student.collegeId, courseId: student.courseId, isEnabled: true },
      }),
      prisma.studentDocument.findMany({
        where: { studentId: student.id },
      }),
      prisma.referral.findMany({
        where: { referrerStudentId: student.id, status: ReferralStatus.APPROVED },
      }),
    ]);

    const approvedDocs = docs.filter((d) => d.status === DocumentStatus.APPROVED).length;
    const pendingDocs = docs.filter((d) => d.status === DocumentStatus.PENDING).length;
    const rejectedDocs = docs.filter((d) => d.status === DocumentStatus.REJECTED).length;

    res.json({
      profile: {
        id: student.id,
        registrationNo: student.registrationNo,
        studentName: student.studentName,
        email: student.email,
        studyYear: student.studyYear,
        college: student.college,
        course: student.course,
        session: student.session,
      },
      fees: {
        totalCharges: feeSummary.totalCharges,
        totalPaid: feeSummary.totalPaid,
        totalWaivers: feeSummary.totalWaivers,
        pendingFee: feeSummary.pendingFee,
        advanceCredit: feeSummary.advanceCredit,
      },
      referrals: {
        approvedCount: referralsGiven.length,
        totalWaiverEarned: referralsGiven.reduce((acc, r) => acc + toNum(r.waiverAmount), 0),
      },
      documents: {
        totalRequired: rules.length,
        approved: approvedDocs,
        pending: pendingDocs,
        rejected: rejectedDocs,
      },
    });
  } catch (err) {
    next(err);
  }
});
