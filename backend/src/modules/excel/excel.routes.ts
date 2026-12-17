import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import multer from 'multer';
import { z } from 'zod';
import {
  AccountStatus,
  AdmissionType,
  DocumentStatus,
  DuplicateMode,
  LedgerDirection,
  LedgerEntryType,
  PaymentMode,
  ReferralStatus,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../app.js';
import { requireAdmin, requireAdminOrQueryToken } from '../../middleware/auth.js';
import { generateReceiptPdf } from '../../utils/receipt-pdf.js';
import { buildStudentBulkImportWorkbook } from './excel-template.js';

export const excelRouter = Router();

const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function extractCellValue(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('result' in v && v.result !== undefined && v.result !== null) {
      return String(v.result).trim();
    }
    if ('formula' in v) {
      return '';
    }
    if ('text' in v && v.text !== undefined) {
      return String(v.text).trim();
    }
    if ('richText' in v && Array.isArray(v.richText)) {
      return v.richText.map((r) => r.text).join('').trim();
    }
    if (v instanceof Date) {
      const dd = String(v.getDate()).padStart(2, '0');
      const mm = String(v.getMonth() + 1).padStart(2, '0');
      const yyyy = v.getFullYear();
      return `${dd}-${mm}-${yyyy}`;
    }
  }
  return String(v).trim();
}

function normalizeHeader(h: string): string {
  return h.replace(/\*/g, '').replace(/\(.*?\)/g, '').trim().toLowerCase().replace(/[\s/]+/g, '_');
}

function parseAdmissionType(raw: string): AdmissionType {
  const s = raw.toLowerCase();
  if (s.includes('direct') || s.includes('2nd')) return AdmissionType.DIRECT_2ND_YEAR;
  if (s.includes('wp') || s.includes('working')) return AdmissionType.WP;
  return AdmissionType.REGULAR_1ST_YEAR;
}

function parseNumber(val: string, fallback = 0): number {
  if (!val) return fallback;
  const cleaned = val.replace(/[₹,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

export interface BreakupReceiptItem {
  receiptNo: string;
  amount: number;
  mode: PaymentMode;
  issuedAt: Date;
}

function parsePaymentModeToken(raw: string): PaymentMode | null {
  const s = raw.trim().toUpperCase();
  if (!s || s === 'CASH' || s === 'OFFLINE_CASH') return PaymentMode.OFFLINE_CASH;
  if (s === 'BANK' || s === 'NEFT' || s === 'RTGS' || s === 'IMPS' || s === 'CHEQUE' || s === 'DD' || s === 'OFFLINE_BANK') {
    return PaymentMode.OFFLINE_BANK;
  }
  if (s === 'UPI' || s === 'ONLINE' || s === 'UPI_GATEWAY') return PaymentMode.UPI_GATEWAY;
  return null;
}

function parseReceiptDateToken(raw: string): Date | null {
  const s = raw.trim();
  if (!s) return new Date();

  let yyyy: number;
  let mm: number;
  let dd: number;
  const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  const ymd = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (dmy) {
    dd = Number(dmy[1]);
    mm = Number(dmy[2]);
    yyyy = Number(dmy[3]);
  } else if (ymd) {
    yyyy = Number(ymd[1]);
    mm = Number(ymd[2]);
    dd = Number(ymd[3]);
  } else {
    return null;
  }

  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const d = new Date(Date.UTC(yyyy, mm - 1, dd, 12, 0, 0));
  if (d.getUTCFullYear() !== yyyy || d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== dd) return null;
  return d;
}

/**
 * Parses single-sheet partial payment breakup syntax in `Last_Payment_Reference`:
 * e.g. `REC-101:5000:CASH:10-07-2025 | REC-102:10000:UPI:12-08-2025`.
 * Plain text (no `:` or `|`) returns `items: []` so legacy single-entry import stays compatible.
 */
export function parsePaymentBreakup(
  rawReference: string,
  expectedPaidAmount: number,
): { items: BreakupReceiptItem[]; errors: string[] } {
  const trimmed = rawReference.trim();
  if (!trimmed || (!trimmed.includes(':') && !trimmed.includes('|'))) {
    return { items: [], errors: [] };
  }

  const parts = trimmed
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);
  const items: BreakupReceiptItem[] = [];
  const errors: string[] = [];

  for (const part of parts) {
    const segs = part.split(':').map((s) => s.trim());
    if (segs.length < 2 || segs.length > 4) {
      errors.push(`Invalid breakup segment "${part}" (expected ReceiptNo:Amount[:Mode[:DD-MM-YYYY]])`);
      continue;
    }

    const [receiptNo, amountRaw, modeRaw = '', dateRaw = ''] = segs;
    if (!receiptNo) {
      errors.push(`Missing receipt number in "${part}"`);
      continue;
    }

    const amount = parseNumber(amountRaw, NaN);
    if (Number.isNaN(amount) || amount <= 0) {
      errors.push(`Invalid amount "${amountRaw}" for receipt "${receiptNo}"`);
      continue;
    }

    const mode = parsePaymentModeToken(modeRaw);
    if (!mode) {
      errors.push(`Invalid payment mode "${modeRaw}" for receipt "${receiptNo}" (use CASH, BANK, or UPI)`);
      continue;
    }

    const issuedAt = parseReceiptDateToken(dateRaw);
    if (!issuedAt) {
      errors.push(`Invalid date "${dateRaw}" for receipt "${receiptNo}" (use DD-MM-YYYY)`);
      continue;
    }

    items.push({ receiptNo, amount, mode, issuedAt });
  }

  if (errors.length === 0 && items.length > 0) {
    const sum = Math.round(items.reduce((acc, item) => acc + item.amount, 0) * 100) / 100;
    if (expectedPaidAmount <= 0 || Math.abs(sum - expectedPaidAmount) > 1) {
      errors.push(
        `Receipt breakup sum (${sum}) does not match Previously_Paid_Amount (${expectedPaidAmount})`,
      );
    }
  }

  return { items, errors };
}

interface ParsedRow {
  rowNumber: number;
  collegeName: string;
  sessionName: string;
  courseName: string;
  admissionTypeRaw: string;
  studyYear: number;
  registrationNo: string;
  enrollmentNo: string;
  studentName: string;
  fatherName: string;
  motherName: string;
  dob: string;
  gender: string;
  category: string;
  studentMobile: string;
  guardianMobile: string;
  email: string;
  aadharNumber: string;
  abcApaarId: string;
  address: string;
  totalApplicableFee: number;
  registrationOrExtraFee: number;
  feeWaiverDiscount: number;
  previouslyPaidAmount: number;
  pendingFeeAmount: number;
  lastPaymentReference: string;
  referredByRegNo: string;
  portalLoginStatus: AccountStatus;
  docsAlreadyVerified: boolean;
}

function generateUniqueRegistrationNo(
  collegeCode: string,
  sessionName: string,
  courseCode: string,
  usedRegs: Set<string>,
): string {
  const yearPart = sessionName.replace(/\D/g, '').slice(0, 4) || String(new Date().getFullYear());
  for (let attempt = 0; attempt < 50; attempt++) {
    const digits = attempt < 20 ? crypto.randomInt(100, 999) : crypto.randomInt(1000, 9999);
    const candidate = `${collegeCode}-${yearPart}-${courseCode}-${digits}`.toUpperCase();
    if (!usedRegs.has(candidate)) {
      usedRegs.add(candidate);
      return candidate;
    }
  }
  const fallback = `${collegeCode}-${yearPart}-${courseCode}-${crypto.randomBytes(3).toString('hex')}`.toUpperCase();
  usedRegs.add(fallback);
  return fallback;
}

export async function parseWorkbookRows(buffer: Buffer): Promise<{ rows: ParsedRow[]; headerDetectedRow: number }> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as any);

  const sheet = workbook.getWorksheet('Student_Data_Import') ?? workbook.worksheets[0];
  if (!sheet) {
    throw new AppError(400, 'Excel workbook has no worksheets');
  }

  // Detect header row (Row 2 if Row 1 is a merged group banner, else Row 1)
  let headerRowIdx = 1;
  for (let r = 1; r <= Math.min(5, sheet.rowCount); r++) {
    const row = sheet.getRow(r);
    const values: string[] = [];
    row.eachCell((cell) => values.push(normalizeHeader(extractCellValue(cell))));
    if (
      values.some((v) => v.includes('college_name')) &&
      (values.some((v) => v.includes('registration_no')) || values.some((v) => v.includes('student_name')))
    ) {
      headerRowIdx = r;
      break;
    }
  }

  const headerRow = sheet.getRow(headerRowIdx);
  const colByKey = new Map<string, number>();
  headerRow.eachCell((cell, colNumber) => {
    const norm = normalizeHeader(extractCellValue(cell));
    if (norm) colByKey.set(norm, colNumber);
  });

  if (!colByKey.has('college_name') || !colByKey.has('student_name')) {
    throw new AppError(
      400,
      'Invalid Excel format. Please use the agreed Student_Data_Import template with College_Name* and Student_Name* columns.',
    );
  }

  const get = (row: ExcelJS.Row, key: string): string => {
    const col = colByKey.get(key);
    if (!col) return '';
    return extractCellValue(row.getCell(col));
  };

  const rows: ParsedRow[] = [];
  for (let r = headerRowIdx + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const reg = get(row, 'registration_no');
    const name = get(row, 'student_name');
    const collegeName = get(row, 'college_name');
    const mobile = get(row, 'student_mobile');
    // Skip completely blank template rows
    if (!reg && !name && !collegeName && !mobile) continue;

    const totalFee = parseNumber(get(row, 'total_applicable_fee'), 0);
    const extraFee = parseNumber(get(row, 'registration_or_extra_fee'), 0);
    const waiver = parseNumber(get(row, 'fee_waiver_discount'), 0);
    const paid = parseNumber(get(row, 'previously_paid_amount'), 0);
    const pendingRaw = get(row, 'pending_fee_amount');
    const pending = pendingRaw ? parseNumber(pendingRaw, 0) : totalFee + extraFee - waiver - paid;

    const loginRaw = get(row, 'portal_login_status').toLowerCase();
    const docsRaw = get(row, 'docs_already_verified').toLowerCase();

    rows.push({
      rowNumber: r,
      collegeName,
      sessionName: get(row, 'admission_session'),
      courseName: get(row, 'course_or_trade'),
      admissionTypeRaw: get(row, 'admission_type') || 'Regular 1st Year',
      studyYear: Number(get(row, 'current_study_year') || 1),
      registrationNo: reg.toUpperCase(),
      enrollmentNo: get(row, 'enrollment_no'),
      studentName: name,
      fatherName: get(row, 'father_name'),
      motherName: get(row, 'mother_name'),
      dob: get(row, 'dob'),
      gender: get(row, 'gender') || 'Other',
      category: get(row, 'category'),
      studentMobile: get(row, 'student_mobile').replace(/\D/g, ''),
      guardianMobile: get(row, 'guardian_mobile').replace(/\D/g, ''),
      email: get(row, 'email_id').toLowerCase(),
      aadharNumber: get(row, 'aadhar_number').replace(/\D/g, ''),
      abcApaarId: get(row, 'abc_apaar_id'),
      address: get(row, 'address'),
      totalApplicableFee: totalFee,
      registrationOrExtraFee: extraFee,
      feeWaiverDiscount: waiver,
      previouslyPaidAmount: paid,
      pendingFeeAmount: pending,
      lastPaymentReference: get(row, 'last_payment_reference'),
      referredByRegNo: get(row, 'referred_by_reg_no').toUpperCase(),
      portalLoginStatus: loginRaw === 'inactive' ? AccountStatus.INACTIVE : AccountStatus.ACTIVE,
      docsAlreadyVerified: docsRaw === 'yes' || docsRaw === 'true' || docsRaw === '1',
    });
  }

  return { rows, headerDetectedRow: headerRowIdx };
}

export type DuplicateMatchField = 'Registration_No' | 'Enrollment_No' | 'Aadhar_Number';

export interface ExistingStudentLookupRecord {
  id: string;
  collegeId: string;
  registrationNo: string;
  enrollmentNo: string | null;
  aadharNumber: string;
  email: string | null;
}

export function buildExistingStudentLookup(existingStudents: ExistingStudentLookupRecord[]) {
  const byReg = new Map<string, ExistingStudentLookupRecord>();
  const byCollegeEnrollment = new Map<string, ExistingStudentLookupRecord>();
  const byAadhar = new Map<string, ExistingStudentLookupRecord>();

  for (const s of existingStudents) {
    const regKey = s.registrationNo.trim().toUpperCase();
    if (regKey && !byReg.has(regKey)) byReg.set(regKey, s);

    const enrollKey = (s.enrollmentNo || '').trim().toUpperCase();
    if (enrollKey) {
      const composite = `${s.collegeId}:${enrollKey}`;
      if (!byCollegeEnrollment.has(composite)) byCollegeEnrollment.set(composite, s);
    }

    const aadharKey = (s.aadharNumber || '').replace(/\D/g, '');
    if (aadharKey.length === 12 && !byAadhar.has(aadharKey)) {
      byAadhar.set(aadharKey, s);
    }
  }

  return { byReg, byCollegeEnrollment, byAadhar };
}

export function matchExistingStudent(
  lookup: ReturnType<typeof buildExistingStudentLookup>,
  input: {
    registrationNo?: string;
    collegeId?: string;
    enrollmentNo?: string;
    aadharNumber?: string;
  },
): { student: ExistingStudentLookupRecord; matchedBy: DuplicateMatchField } | null {
  const regKey = (input.registrationNo || '').trim().toUpperCase();
  if (regKey) {
    const byReg = lookup.byReg.get(regKey);
    if (byReg) return { student: byReg, matchedBy: 'Registration_No' };
  }

  const enrollKey = (input.enrollmentNo || '').trim().toUpperCase();
  if (input.collegeId && enrollKey) {
    const byEnroll = lookup.byCollegeEnrollment.get(`${input.collegeId}:${enrollKey}`);
    if (byEnroll) return { student: byEnroll, matchedBy: 'Enrollment_No' };
  }

  const aadharKey = (input.aadharNumber || '').replace(/\D/g, '');
  if (aadharKey.length === 12) {
    const byAadhar = lookup.byAadhar.get(aadharKey);
    if (byAadhar) return { student: byAadhar, matchedBy: 'Aadhar_Number' };
  }

  return null;
}

async function validateRows(rows: ParsedRow[], allowedCollegeIds?: string[]) {
  const [colleges, courses, sessions, existingStudents, existingReceipts] = await Promise.all([
    prisma.college.findMany(),
    prisma.course.findMany(),
    prisma.academicSession.findMany(),
    prisma.student.findMany({
      select: { id: true, collegeId: true, registrationNo: true, enrollmentNo: true, aadharNumber: true, email: true },
    }),
    prisma.receipt.findMany({ select: { receiptNo: true } }),
  ]);

  const collegeByName = new Map(colleges.map((c) => [c.name.toLowerCase(), c]));
  const sessionByName = new Map(sessions.map((s) => [s.name.toLowerCase(), s]));
  const existingLookup = buildExistingStudentLookup(existingStudents);
  const existingByEmail = new Map(
    existingStudents.filter((s) => Boolean(s.email)).map((s) => [s.email!.toLowerCase(), s]),
  );
  const existingReceiptNos = new Set(existingReceipts.map((r) => r.receiptNo.toUpperCase()));

  const seenRegsInFile = new Set<string>();
  const seenEnrollmentsInFile = new Set<string>();
  const seenAadharsInFile = new Set<string>();
  const seenEmailsInFile = new Set<string>();
  const seenReceiptsInFile = new Set<string>();

  return rows.map((row) => {
    const errors: string[] = [];
    const college = collegeByName.get(row.collegeName.toLowerCase());
    if (!college) {
      errors.push(`Unknown College_Name "${row.collegeName}"`);
    } else if (allowedCollegeIds && !allowedCollegeIds.includes(college.id)) {
      errors.push(`Staff permission denied for college "${college.name}"`);
    }

    const session = sessionByName.get(row.sessionName.toLowerCase());
    if (!session) errors.push(`Unknown Admission_Session "${row.sessionName}"`);

    const admissionType = parseAdmissionType(row.admissionTypeRaw);
    const course = college
      ? courses.find(
        (c) =>
          c.collegeId === college.id &&
          c.name.toLowerCase() === row.courseName.toLowerCase() &&
          c.admissionType === admissionType,
      ) ||
      courses.find((c) => c.collegeId === college.id && c.name.toLowerCase() === row.courseName.toLowerCase())
      : undefined;
    if (college && !course) {
      errors.push(`Course "${row.courseName}" (${row.admissionTypeRaw}) not found in ${college.code}`);
    }

    if (!row.studentName) errors.push('Student_Name* is required');
    if (!row.fatherName) errors.push('Father_Name* is required');
    if (!row.dob) errors.push('DOB* is required');
    if (!row.studentMobile || row.studentMobile.length < 10) errors.push('Valid 10-digit Student_Mobile* required');
    if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      errors.push('Email_ID must be a valid email address if provided');
    }
    if (!row.aadharNumber || row.aadharNumber.length !== 12) errors.push('Valid 12-digit Aadhar_Number* required');

    if (
      Number.isNaN(row.totalApplicableFee) ||
      Number.isNaN(row.registrationOrExtraFee) ||
      Number.isNaN(row.feeWaiverDiscount) ||
      Number.isNaN(row.previouslyPaidAmount) ||
      Number.isNaN(row.pendingFeeAmount)
    ) {
      errors.push('Fee columns must contain valid numbers');
    } else {
      const expectedPending = Math.round(
        (row.totalApplicableFee + row.registrationOrExtraFee - row.feeWaiverDiscount - row.previouslyPaidAmount) * 100,
      ) / 100;
      if (Math.abs(expectedPending - row.pendingFeeAmount) > 1) {
        errors.push(`Pending fee mismatch (expected ${expectedPending}, got ${row.pendingFeeAmount})`);
      }
      if (expectedPending < 0) {
        errors.push('Pending fee cannot be negative');
      }
    }

    if (row.registrationNo) {
      if (seenRegsInFile.has(row.registrationNo)) {
        errors.push(`Duplicate Registration_No "${row.registrationNo}" within Excel file`);
      }
      seenRegsInFile.add(row.registrationNo);
    }

    const normEnrollment = row.enrollmentNo.trim().toUpperCase();
    if (normEnrollment) {
      const fileEnrollKey = `${row.collegeName.trim().toLowerCase()}:${normEnrollment}`;
      if (seenEnrollmentsInFile.has(fileEnrollKey)) {
        errors.push(`Duplicate Enrollment_No "${row.enrollmentNo}" within Excel file`);
      }
      seenEnrollmentsInFile.add(fileEnrollKey);
    }

    if (row.aadharNumber && row.aadharNumber.length === 12) {
      if (seenAadharsInFile.has(row.aadharNumber)) {
        errors.push(`Duplicate Aadhar_Number "${row.aadharNumber}" within Excel file`);
      }
      seenAadharsInFile.add(row.aadharNumber);
    }

    if (row.email) {
      if (seenEmailsInFile.has(row.email)) {
        errors.push(`Duplicate Email_ID "${row.email}" within Excel file`);
      }
      seenEmailsInFile.add(row.email);
    }

    const matched = matchExistingStudent(existingLookup, {
      registrationNo: row.registrationNo,
      collegeId: college?.id,
      enrollmentNo: row.enrollmentNo,
      aadharNumber: row.aadharNumber,
    });
    const existingEmail = row.email ? existingByEmail.get(row.email) : undefined;
    if (existingEmail && (!matched || existingEmail.id !== matched.student.id)) {
      errors.push(`Email_ID "${row.email}" already belongs to another student`);
    }

    const breakup = parsePaymentBreakup(row.lastPaymentReference, row.previouslyPaidAmount);
    errors.push(...breakup.errors);
    for (const rec of breakup.items) {
      const upperRec = rec.receiptNo.toUpperCase();
      if (seenReceiptsInFile.has(upperRec)) {
        errors.push(`Duplicate receipt number "${rec.receiptNo}" within Excel file`);
      }
      seenReceiptsInFile.add(upperRec);
      if (existingReceiptNos.has(upperRec)) {
        errors.push(`Receipt number "${rec.receiptNo}" already exists in database`);
      }
    }

    return {
      row,
      college,
      course,
      session,
      breakupReceipts: breakup.items,
      isDuplicateInDb: Boolean(matched),
      matchedBy: matched?.matchedBy ?? null,
      existingRegistrationNo: matched?.student.registrationNo ?? null,
      existingStudentId: matched?.student.id ?? null,
      errors,
      isValid: errors.length === 0,
    };
  });
}

// 1. Preview & Validate Excel without committing
excelRouter.post('/preview', requireAdmin, uploadExcel.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, 'Please attach an .xlsx file');
    const allowedCollegeIds =
      req.admin!.role === 'COLLEGE_STAFF' ? req.admin!.collegeIds : undefined;
    const { rows } = await parseWorkbookRows(req.file.buffer);
    const validated = await validateRows(rows, allowedCollegeIds);

    res.json({
      fileName: req.file.originalname,
      totalRows: validated.length,
      validNewCount: validated.filter((v) => v.isValid && !v.isDuplicateInDb).length,
      duplicateCount: validated.filter((v) => v.isValid && v.isDuplicateInDb).length,
      errorCount: validated.filter((v) => !v.isValid).length,
      rows: validated.map((v) => ({
        rowNumber: v.row.rowNumber,
        registrationNo: v.row.registrationNo || v.existingRegistrationNo || '',
        enrollmentNo: v.row.enrollmentNo,
        studentName: v.row.studentName,
        collegeName: v.row.collegeName,
        courseName: v.row.courseName,
        email: v.row.email,
        pendingFeeAmount: v.row.pendingFeeAmount,
        receiptCount: v.breakupReceipts.length,
        isDuplicateInDb: v.isDuplicateInDb,
        matchedBy: v.matchedBy,
        isValid: v.isValid,
        errors: v.errors,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// 2. Commit Bulk Excel Import
excelRouter.post('/import', requireAdmin, uploadExcel.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, 'Please attach an .xlsx file');
    const { duplicateMode } = z
      .object({ duplicateMode: z.nativeEnum(DuplicateMode).default(DuplicateMode.SKIP) })
      .parse(req.body);

    const allowedCollegeIds =
      req.admin!.role === 'COLLEGE_STAFF' ? req.admin!.collegeIds : undefined;
    const { rows } = await parseWorkbookRows(req.file.buffer);
    const validated = await validateRows(rows, allowedCollegeIds);

    const existingRegRows = await prisma.student.findMany({ select: { registrationNo: true } });
    const usedRegs = new Set(existingRegRows.map((s) => s.registrationNo.toUpperCase()));
    for (const v of validated) {
      if (v.row.registrationNo) usedRegs.add(v.row.registrationNo);
    }

    let successCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const reportRows: Array<{
      rowNumber: number;
      registrationNo: string;
      studentName: string;
      status: 'IMPORTED' | 'UPDATED' | 'SKIPPED_DUPLICATE' | 'FAILED';
      message: string;
    }> = [];
    const generatedCredentials: Array<{ registrationNo: string; studentName: string; email: string; tempPassword: string }> = [];

    for (const item of validated) {
      if (!item.isValid || !item.college || !item.course || !item.session) {
        failedCount++;
        reportRows.push({
          rowNumber: item.row.rowNumber,
          registrationNo: item.row.registrationNo,
          studentName: item.row.studentName,
          status: 'FAILED',
          message: item.errors.join('; '),
        });
        continue;
      }

      if (item.isDuplicateInDb && duplicateMode === DuplicateMode.SKIP) {
        skippedCount++;
        reportRows.push({
          rowNumber: item.row.rowNumber,
          registrationNo: item.row.registrationNo || item.existingRegistrationNo || '',
          studentName: item.row.studentName,
          status: 'SKIPPED_DUPLICATE',
          message: `Skipped: ${item.matchedBy || 'Student'} already exists in database`,
        });
        continue;
      }

      try {
        if (item.isDuplicateInDb && item.existingStudentId && duplicateMode === DuplicateMode.UPDATE) {
          await prisma.student.update({
            where: { id: item.existingStudentId },
            data: {
              studyYear: item.row.studyYear,
              enrollmentNo: item.row.enrollmentNo || null,
              studentName: item.row.studentName,
              fatherName: item.row.fatherName,
              motherName: item.row.motherName || null,
              studentMobile: item.row.studentMobile,
              guardianMobile: item.row.guardianMobile || null,
              ...(item.row.email ? { email: item.row.email } : {}),
              abcApaarId: item.row.abcApaarId || null,
              address: item.row.address || null,
              accountStatus: item.row.portalLoginStatus,
            },
          });
          successCount++;
          reportRows.push({
            rowNumber: item.row.rowNumber,
            registrationNo: item.row.registrationNo || item.existingRegistrationNo || '',
            studentName: item.row.studentName,
            status: 'UPDATED',
            message: `Updated existing student profile & status (matched by ${item.matchedBy || 'Registration_No'})`,
          });
          continue;
        }

        const assignedRegNo =
          item.row.registrationNo ||
          generateUniqueRegistrationNo(item.college.code, item.session.name, item.course.code, usedRegs);
        const tempPass = crypto.randomBytes(4).toString('hex') + 'A1!';
        const passwordHash = await bcrypt.hash(tempPass, 10);

        const createdReceipts: Array<{
          id: string;
          receiptNo: string;
          amount: number;
          paymentMode: PaymentMode;
          issuedAt: Date;
        }> = [];

        await prisma.$transaction(async (tx) => {
          const student = await tx.student.create({
            data: {
              collegeId: item.college!.id,
              courseId: item.course!.id,
              sessionId: item.session!.id,
              studyYear: item.row.studyYear,
              registrationNo: assignedRegNo,
              enrollmentNo: item.row.enrollmentNo || null,
              email: item.row.email || null,
              passwordHash,
              mustChangePassword: true,
              accountStatus: item.row.portalLoginStatus,
              studentName: item.row.studentName,
              fatherName: item.row.fatherName,
              motherName: item.row.motherName || null,
              dob: item.row.dob,
              gender: item.row.gender,
              category: item.row.category,
              studentMobile: item.row.studentMobile,
              guardianMobile: item.row.guardianMobile || null,
              aadharNumber: item.row.aadharNumber,
              abcApaarId: item.row.abcApaarId || null,
              address: item.row.address || null,
              createdByAdminId: req.admin!.id,
            },
          });

          // Historical Opening Balance Ledger Entries (NOT PaymentTransaction)
          if (item.row.totalApplicableFee > 0) {
            await tx.feeLedgerEntry.create({
              data: {
                studentId: student.id,
                collegeId: item.college!.id,
                entryType: LedgerEntryType.BASE_FEE,
                title: `${item.course!.name} (${item.session!.name}) — Imported Applicable Fee`,
                amount: item.row.totalApplicableFee,
                direction: LedgerDirection.DEBIT,
                isStudentVisible: true,
                isReceipted: true,
                referenceNote: 'Imported via Excel',
                createdByAdminId: req.admin!.id,
              },
            });
          }

          if (item.row.registrationOrExtraFee > 0) {
            await tx.feeLedgerEntry.create({
              data: {
                studentId: student.id,
                collegeId: item.college!.id,
                entryType: LedgerEntryType.CUSTOM_FEE,
                title: 'Registration / Extra Fee (Imported)',
                amount: item.row.registrationOrExtraFee,
                direction: LedgerDirection.DEBIT,
                isStudentVisible: true,
                isReceipted: true,
                referenceNote: 'Imported via Excel',
                createdByAdminId: req.admin!.id,
              },
            });
          }

          if (item.row.feeWaiverDiscount > 0) {
            await tx.feeLedgerEntry.create({
              data: {
                studentId: student.id,
                collegeId: item.college!.id,
                entryType: LedgerEntryType.REFERRAL_WAIVER,
                title: 'Historical Fee Waiver / Concession (Imported)',
                amount: item.row.feeWaiverDiscount,
                direction: LedgerDirection.CREDIT,
                isStudentVisible: true,
                isReceipted: true,
                referenceNote: item.row.lastPaymentReference || 'Imported Waiver',
                createdByAdminId: req.admin!.id,
              },
            });
          }

          if (item.breakupReceipts.length > 0) {
            for (const rec of item.breakupReceipts) {
              const ledgerEntry = await tx.feeLedgerEntry.create({
                data: {
                  studentId: student.id,
                  collegeId: item.college!.id,
                  entryType: LedgerEntryType.OPENING_PAID,
                  title: `Historical Paid Fee (${rec.receiptNo})`,
                  amount: rec.amount,
                  direction: LedgerDirection.CREDIT,
                  isStudentVisible: true,
                  isReceipted: true,
                  referenceNote: `${rec.receiptNo} (${rec.mode})`,
                  createdByAdminId: req.admin!.id,
                  createdAt: rec.issuedAt,
                },
              });

              const createdRec = await tx.receipt.create({
                data: {
                  receiptNo: rec.receiptNo,
                  collegeId: item.college!.id,
                  studentId: student.id,
                  ledgerEntryId: ledgerEntry.id,
                  amount: rec.amount,
                  paymentMode: rec.mode,
                  issuedAt: rec.issuedAt,
                },
              });

              createdReceipts.push({
                id: createdRec.id,
                receiptNo: createdRec.receiptNo,
                amount: rec.amount,
                paymentMode: rec.mode,
                issuedAt: rec.issuedAt,
              });
            }
          } else if (item.row.previouslyPaidAmount > 0) {
            await tx.feeLedgerEntry.create({
              data: {
                studentId: student.id,
                collegeId: item.college!.id,
                entryType: LedgerEntryType.OPENING_PAID,
                title: 'Historical Paid Fee (Opening Record)',
                amount: item.row.previouslyPaidAmount,
                direction: LedgerDirection.CREDIT,
                isStudentVisible: true,
                isReceipted: true,
                referenceNote: item.row.lastPaymentReference || 'Historical Import',
                createdByAdminId: req.admin!.id,
              },
            });
          }

          // Auto-approve documents if Docs_Already_Verified = Yes
          if (item.row.docsAlreadyVerified) {
            const rules = await tx.courseDocumentRule.findMany({
              where: { collegeId: item.college!.id, courseId: item.course!.id, isEnabled: true },
            });
            for (const rule of rules) {
              await tx.studentDocument.create({
                data: {
                  studentId: student.id,
                  documentTypeId: rule.documentTypeId,
                  status: DocumentStatus.APPROVED,
                  adminRemarks: 'Verified physically (Legacy Excel Import)',
                  reviewedByAdminId: req.admin!.id,
                  reviewedAt: new Date(),
                },
              });
            }
          }

          // Link referral relationship if Referred_By_Reg_No exists
          if (item.row.referredByRegNo && item.row.referredByRegNo !== assignedRegNo) {
            const referrer = await tx.student.findUnique({ where: { registrationNo: item.row.referredByRegNo } });
            if (referrer) {
              await tx.referral.create({
                data: {
                  referrerStudentId: referrer.id,
                  referredStudentId: student.id,
                  waiverAmount: 0,
                  status: ReferralStatus.APPROVED,
                  remarks: 'Imported referral history link',
                  reviewedByAdminId: req.admin!.id,
                  reviewedAt: new Date(),
                },
              });
            }
          }
        });

        for (const rec of createdReceipts) {
          const pdfKey = await generateReceiptPdf({
            receiptNo: rec.receiptNo,
            collegeCode: item.college!.code,
            collegeName: item.college!.name,
            collegeCity: item.college!.city,
            studentName: item.row.studentName,
            registrationNo: assignedRegNo,
            courseName: item.course!.name,
            sessionName: item.session!.name,
            amount: rec.amount,
            paymentMode: rec.paymentMode,
            gatewayPaymentId: 'Historical Import',
            issuedAt: rec.issuedAt,
          });
          await prisma.receipt.update({
            where: { id: rec.id },
            data: { pdfFileKey: pdfKey },
          });
        }

        successCount++;
        generatedCredentials.push({
          registrationNo: assignedRegNo,
          studentName: item.row.studentName,
          email: item.row.email || '',
          tempPassword: tempPass,
        });
        reportRows.push({
          rowNumber: item.row.rowNumber,
          registrationNo: assignedRegNo,
          studentName: item.row.studentName,
          status: 'IMPORTED',
          message: item.row.registrationNo
            ? 'Imported successfully'
            : `Imported successfully (Auto-generated Reg No: ${assignedRegNo})`,
        });
      } catch (err) {
        failedCount++;
        reportRows.push({
          rowNumber: item.row.rowNumber,
          registrationNo: item.row.registrationNo,
          studentName: item.row.studentName,
          status: 'FAILED',
          message: err instanceof Error ? err.message : 'Database write error',
        });
      }
    }

    const batch = await prisma.excelImportBatch.create({
      data: {
        uploadedByAdminId: req.admin!.id,
        fileName: req.file.originalname,
        duplicateMode,
        totalRows: validated.length,
        successCount,
        skippedCount,
        failedCount,
        reportJson: reportRows as any,
      },
    });

    res.status(201).json({
      batch: {
        id: batch.id,
        fileName: batch.fileName,
        duplicateMode: batch.duplicateMode,
        totalRows: batch.totalRows,
        successCount,
        skippedCount,
        failedCount,
        createdAt: batch.createdAt,
      },
      reportRows,
      generatedCredentials,
    });
  } catch (err) {
    next(err);
  }
});

excelRouter.get('/template.xlsx', requireAdminOrQueryToken, async (_req, res, next) => {
  try {
    const wb = buildStudentBulkImportWorkbook();

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="student-bulk-import-template.xlsx"');
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

excelRouter.get('/batches', requireAdmin, async (_req, res, next) => {
  try {
    const batches = await prisma.excelImportBatch.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { uploadedByAdmin: { select: { name: true, email: true } } },
    });
    res.json({ batches });
  } catch (err) {
    next(err);
  }
});

excelRouter.get('/batches/:id/report.xlsx', requireAdminOrQueryToken, async (req, res, next) => {
  try {
    const batch = await prisma.excelImportBatch.findUnique({ where: { id: String(req.params.id) } });
    if (!batch) throw new AppError(404, 'Import batch not found');

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Import_Report');
    ws.columns = [
      { header: 'Excel Row', key: 'rowNumber', width: 12 },
      { header: 'Registration_No', key: 'registrationNo', width: 22 },
      { header: 'Student_Name', key: 'studentName', width: 26 },
      { header: 'Status', key: 'status', width: 20 },
      { header: 'Details / Error Reason', key: 'message', width: 55 },
    ];
    const rows = (batch.reportJson as Array<Record<string, unknown>>) || [];
    for (const r of rows) ws.addRow(r);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="import-report-${batch.id}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});
