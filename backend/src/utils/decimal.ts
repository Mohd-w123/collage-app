import { Prisma } from '@prisma/client';

export function toNum(val: Prisma.Decimal | number | string | null | undefined): number {
  if (val === null || val === undefined) return 0;
  return Number(val);
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}
