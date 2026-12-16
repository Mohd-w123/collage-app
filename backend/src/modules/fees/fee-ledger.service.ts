import { LedgerDirection, LedgerEntryType, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { roundMoney, toNum } from '../../utils/decimal.js';

export interface StudentFeeSummary {
  totalCharges: number;
  totalCredits: number;
  totalWaivers: number;
  totalPaid: number;
  pendingFee: number;
  advanceCredit: number;
  nonReceiptedTotal?: number;
  entries: Array<{
    id: string;
    entryType: LedgerEntryType;
    title: string;
    amount: number;
    direction: LedgerDirection;
    isStudentVisible: boolean;
    isReceipted: boolean;
    referenceNote: string | null;
    createdByName?: string | null;
    createdByRole?: string | null;
    createdAt: Date;
  }>;
}

export async function getStudentFeeSummary(
  studentId: string,
  includeAdminOnly = false,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<StudentFeeSummary> {
  const entries = await tx.feeLedgerEntry.findMany({
    where: {
      studentId,
      ...(includeAdminOnly ? {} : { isStudentVisible: true }),
    },
    ...(includeAdminOnly
      ? {
          include: {
            createdByAdmin: { select: { name: true, role: true } },
          },
        }
      : {}),
    orderBy: { createdAt: 'asc' },
  });

  let totalCharges = 0;
  let totalCredits = 0;
  let totalWaivers = 0;
  let totalPaid = 0;
  let nonReceiptedTotal = 0;

  for (const e of entries) {
    const amt = toNum(e.amount);
    if (!e.isStudentVisible) {
      nonReceiptedTotal += amt;
      continue;
    }
    if (e.direction === LedgerDirection.DEBIT) {
      totalCharges += amt;
    } else {
      totalCredits += amt;
      if (e.entryType === LedgerEntryType.REFERRAL_WAIVER) {
        totalWaivers += amt;
      } else if (
        e.entryType === LedgerEntryType.OPENING_PAID ||
        e.entryType === LedgerEntryType.LIVE_PAYMENT ||
        e.entryType === LedgerEntryType.OFFLINE_PAYMENT
      ) {
        totalPaid += amt;
      }
    }
  }

  totalCharges = roundMoney(totalCharges);
  totalCredits = roundMoney(totalCredits);
  const pendingFee = Math.max(0, roundMoney(totalCharges - totalCredits));
  const advanceCredit = Math.max(0, roundMoney(totalCredits - totalCharges));

  return {
    totalCharges,
    totalCredits,
    totalWaivers: roundMoney(totalWaivers),
    totalPaid: roundMoney(totalPaid),
    pendingFee,
    advanceCredit,
    ...(includeAdminOnly ? { nonReceiptedTotal: roundMoney(nonReceiptedTotal) } : {}),
    entries: entries.map((e: any) => ({
      id: e.id,
      entryType: e.entryType,
      title: e.title,
      amount: toNum(e.amount),
      direction: e.direction,
      isStudentVisible: e.isStudentVisible,
      isReceipted: e.isReceipted,
      referenceNote: e.referenceNote,
      ...(includeAdminOnly
        ? {
            createdByName: e.createdByAdmin?.name ?? null,
            createdByRole: e.createdByAdmin?.role ?? null,
          }
        : {}),
      createdAt: e.createdAt,
    })),
  };
}
