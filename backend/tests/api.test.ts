import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  ICICI_UAT_DEFAULT_MERCHANT_ID,
  generateIciciSecureHash,
  generateIciciTxnNo,
  getPaymentGatewayAdapter,
  interpretIciciResponseStatus,
  resolveCollegeIciciCredentials,
  verifyIciciSecureHash,
} from '../src/modules/payments/gateway.adapter.js';
import {
  formatInactiveStudentMessage,
  requireSuperAdmin,
  resolveScopedCollegeFilter,
  resolveScopedCollegeId,
} from '../src/middleware/auth.js';
import {
  buildExistingStudentLookup,
  matchExistingStudent,
  parsePaymentBreakup,
  parseWorkbookRows,
} from '../src/modules/excel/excel.routes.js';
import { buildStudentBulkImportWorkbook } from '../src/modules/excel/excel-template.js';
import { renderReceiptPdfBuffer } from '../src/utils/receipt-pdf.js';
import { env } from '../src/config/env.js';

const app = createApp();

describe('Backend API & Gateway Adapter Smoke Tests', () => {
  it('GET /api/health returns service status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe('collage-app-backend');
  });

  it('rejects unauthenticated admin and student requests with 401', async () => {
    const adminRes = await request(app).get('/api/admin/students');
    expect(adminRes.status).toBe(401);

    const studentRes = await request(app).get('/api/student/dashboard');
    expect(studentRes.status).toBe(401);

    const adminDocChecklist = await request(app).get('/api/admin/documents/student/stu_1');
    expect(adminDocChecklist.status).toBe(401);

    const adminDocDelete = await request(app).delete('/api/admin/documents/doc_1');
    expect(adminDocDelete.status).toBe(401);

    const adminStudentEdit = await request(app)
      .patch('/api/admin/students/stu_1')
      .send({ studentName: 'Updated Name' });
    expect(adminStudentEdit.status).toBe(401);

    const offlineFeesList = await request(app).get('/api/admin/fees/offline-payments');
    expect(offlineFeesList.status).toBe(401);
  });

  it('scopes multi-college COLLEGE_STAFF properly via resolveScopedCollegeId and resolveScopedCollegeFilter', () => {
    const reqMulti = {
      admin: {
        id: 'adm_staff',
        actor: 'ADMIN' as const,
        role: 'COLLEGE_STAFF' as const,
        collegeId: 'col_1',
        collegeIds: ['col_1', 'col_2'],
        name: 'Multi Staff',
        email: 'multi@example.com',
      },
    } as any;

    expect(resolveScopedCollegeFilter(reqMulti, 'ALL')).toEqual({ in: ['col_1', 'col_2'] });
    expect(resolveScopedCollegeFilter(reqMulti, 'col_2')).toBe('col_2');
    expect(resolveScopedCollegeId(reqMulti, 'col_2')).toBe('col_2');
    expect(() => resolveScopedCollegeId(reqMulti, 'col_3')).toThrowError(/Access denied/);
  });

  it('allows only SUPER_ADMIN to pass requireSuperAdmin middleware', () => {
    const errors: unknown[] = [];
    const reqStaff = {
      admin: {
        id: 'adm_staff',
        actor: 'ADMIN' as const,
        role: 'COLLEGE_STAFF' as const,
        collegeId: 'col_1',
        name: 'Staff',
        email: 'staff@example.com',
      },
    };
    requireSuperAdmin(reqStaff as any, {} as any, (err?: unknown) => errors.push(err));
    expect(errors[0]).toMatchObject({ statusCode: 403 });

    const superErrors: unknown[] = [];
    const reqSuper = {
      admin: {
        id: 'adm_super',
        actor: 'ADMIN' as const,
        role: 'SUPER_ADMIN' as const,
        collegeId: null,
        name: 'Super Admin',
        email: 'super@example.com',
      },
    };
    requireSuperAdmin(reqSuper as any, {} as any, (err?: unknown) => superErrors.push(err));
    expect(superErrors).toEqual([undefined]);
  });

  it('rejects ICICI webhook calls without a valid signature', async () => {
    const res = await request(app)
      .post('/api/payments/icici/webhook')
      .send({ gatewayOrderId: 'ORD_1', gatewayPaymentId: 'PAY_1', status: 'SUCCESS' });
    expect(res.status).toBe(401);

    const settlementRes = await request(app)
      .post('/api/payments/icici/settlement-advice')
      .send({ merchantTxnNo: '' });
    expect(settlementRes.status).toBe(400);
  });

  it('creates college-routed mock gateway order and verifies HMAC signature', async () => {
    const adapter = getPaymentGatewayAdapter('mock');
    const order = await adapter.createOrder({
      orderId: 'ORD-TEST-1',
      amount: 4000,
      studentRegistrationNo: 'NIPC-2025-EE-001',
      studentEmail: 'rahul.sharma@example.com',
      studentMobile: '9876543210',
      college: {
        collegeId: 'col_1',
        collegeCode: 'NIPC',
        collegeName: 'New Indian Polytechnic College Dundlod',
        iciciMerchantId: 'ICICI_NIPC_01',
        iciciBankAccountLabel: 'ICICI Bank Account #1 (NIPC)',
        iciciConfigJson: null,
      },
    });

    expect(order.provider).toBe('MOCK');
    expect(order.settlementTarget).toContain('NIPC');
    expect(order.upiIntentUri).toContain('am=4000.00');

    const body = JSON.stringify({ gatewayOrderId: order.gatewayOrderId, gatewayPaymentId: 'PAY_1', status: 'SUCCESS' });
    const sig = crypto.createHmac('sha256', env.ICICI_WEBHOOK_SECRET).update(body).digest('hex');
    expect(adapter.verifyWebhookSignature(body, sig)).toBe(true);
    expect(adapter.verifyWebhookSignature(body, 'invalid_sig')).toBe(false);
  });

  it('generates and verifies ICICI PG v2 ksort HMAC-SHA256 secureHash and txn numbers', () => {
    const txnNo = generateIciciTxnNo('NIPC');
    expect(txnNo).toMatch(/^[A-Z0-9]{1,20}$/);

    const samplePayload = {
      merchantId: '100000000007164',
      aggregatorID: 'A100000000007164',
      merchantTxnNo: txnNo,
      amount: '1500.00',
      currencyCode: '356',
      transactionType: 'SALE',
      udfFields: { udf21: 'NIPC' },
      emptyField: '',
    };
    const secret = '317fe3b5-5915-480b-88df-09b962665512';
    const secureHash = generateIciciSecureHash(samplePayload, secret);
    expect(secureHash).toMatch(/^[0-9a-f]{64}$/);

    expect(verifyIciciSecureHash({ ...samplePayload, secureHash }, secret)).toBe(true);
    expect(verifyIciciSecureHash({ ...samplePayload, amount: '9999.00', secureHash }, secret)).toBe(false);

    // Real ICICI UAT STATUS response signature where oth_charge=false is omitted from secureHash
    const uatStatusResponse = {
      secureHash: '34e214c2391df54e92eb7e4367387fffab0928023df7b2b56ebabaca995a8db9',
      merchantId: '100000000010247',
      respDescription: 'Awaiting user action',
      merchantTxnNo: 'NIPC1797492574058',
      aggregatorID: '100000000010246',
      oth_charge: false,
      responseCode: 'P0030',
    };
    expect(verifyIciciSecureHash(uatStatusResponse, secret)).toBe(true);
  });

  it('ignores seeded placeholder MID and resolves UAT or college override credentials', () => {
    const uatResolved = resolveCollegeIciciCredentials({
      collegeId: 'col_1',
      collegeCode: 'NIPC',
      collegeName: 'New Indian Polytechnic College',
      iciciMerchantId: 'ICICI_NIPC_PLACEHOLDER',
      iciciBankAccountLabel: 'ICICI Bank Account #1 (NIPC)',
      iciciConfigJson: { mode: 'placeholder' },
    });
    expect(uatResolved.merchantId).toBe(ICICI_UAT_DEFAULT_MERCHANT_ID);

    const customResolved = resolveCollegeIciciCredentials({
      collegeId: 'col_1',
      collegeCode: 'NIPC',
      collegeName: 'New Indian Polytechnic College',
      iciciMerchantId: 'ICICI_NIPC_PLACEHOLDER',
      iciciBankAccountLabel: 'ICICI Bank Account #1 (NIPC)',
      iciciConfigJson: { merchantId: '100000000099999', secretKey: 'custom-secret-key' },
    });
    expect(customResolved.merchantId).toBe('100000000099999');
    expect(customResolved.secretKey).toBe('custom-secret-key');
  });

  it('interprets ICICI status response codes accurately including P0030 pending', () => {
    expect(interpretIciciResponseStatus({ txnStatus: 'SUC', txnResponseCode: '0000', responseCode: '000' })).toBe('SUCCESS');
    expect(interpretIciciResponseStatus({ txnStatus: 'REQ', txnResponseCode: 'P0030', responseCode: '000' })).toBe('PENDING');
    expect(interpretIciciResponseStatus({ txnStatus: 'REJ', txnResponseCode: '039', responseCode: '000' })).toBe('FAILED');
  });

  it('enforces dummy ICICI sandbox checkout rules based on gateway mode', async () => {
    const res = await request(app).get('/api/payments/dummy-icici/checkout');
    expect(res.status).toBe(env.PAYMENT_GATEWAY_MODE === 'mock' ? 400 : 403);
  });

  it('formats dropout and inactive messages with reason for student notification', () => {
    expect(formatInactiveStudentMessage('DROPOUT', 'Moved to another city')).toContain('Dropout');
    expect(formatInactiveStudentMessage('DROPOUT', 'Moved to another city')).toContain('Moved to another city');
    expect(formatInactiveStudentMessage('INACTIVE', 'Pending verification')).toContain('deactivated');
    expect(formatInactiveStudentMessage('INACTIVE', 'Pending verification')).toContain('Pending verification');
  });

  it('parses partial payment breakup syntax and validates totals', () => {
    const ok = parsePaymentBreakup(
      'REC-101:5000:CASH:10-07-2025 | REC-102:10000:UPI:12-08-2025 | REC-103:10000:BANK:15-09-2025',
      25000,
    );
    expect(ok.errors).toEqual([]);
    expect(ok.items).toHaveLength(3);
    expect(ok.items[0]).toMatchObject({ receiptNo: 'REC-101', amount: 5000, mode: 'OFFLINE_CASH' });
    expect(ok.items[1]).toMatchObject({ receiptNo: 'REC-102', amount: 10000, mode: 'UPI_GATEWAY' });
    expect(ok.items[2]).toMatchObject({ receiptNo: 'REC-103', amount: 10000, mode: 'OFFLINE_BANK' });

    const shortOk = parsePaymentBreakup('REC-101:5000 | REC-102:10000', 15000);
    expect(shortOk.errors).toEqual([]);
    expect(shortOk.items).toHaveLength(2);
    expect(shortOk.items[0].mode).toBe('OFFLINE_CASH');

    const mismatch = parsePaymentBreakup('REC-101:5000 | REC-102:10000', 25000);
    expect(mismatch.errors[0]).toContain('does not match Previously_Paid_Amount');

    const plain = parsePaymentBreakup('Paid at counter earlier', 25000);
    expect(plain.errors).toEqual([]);
    expect(plain.items).toEqual([]);
  });

  it('renders official receipt PDF buffer with logo in memory', async () => {
    const pdfBuf = await renderReceiptPdfBuffer({
      receiptNo: 'NIPC-TEST-0001',
      collegeCode: 'NIPC',
      collegeName: 'New Indian Polytechnic College Dundlod',
      collegeCity: 'Dundlod',
      studentName: 'Rahul Sharma',
      registrationNo: 'NIPC-2025-EE-001',
      courseName: 'Electrical Engineering',
      sessionName: '2025-26',
      amount: 5000,
      paymentMode: 'OFFLINE_CASH',
      collectedBy: 'Office Collector',
      issuedAt: new Date('2025-07-10T12:00:00Z'),
    });
    expect(pdfBuf.subarray(0, 4).toString('utf8')).toBe('%PDF');
    expect(pdfBuf.length).toBeGreaterThan(1000);
  });

  it('rejects invalid admin password reset tokens cleanly with 400', async () => {
    const res = await request(app)
      .post('/api/admin/auth/reset-password')
      .send({ token: 'invalid-token-1234567890', newPassword: 'NewPassword@123' });
    expect(res.status).toBe(400);
  });

  it('accepts query token auth on Excel template/report download endpoints', async () => {
    const missing = await request(app).get('/api/admin/excel/template.xlsx');
    expect(missing.status).toBe(401);
    expect(missing.body.error).toBe('Authentication token required');

    const badQuery = await request(app).get('/api/admin/excel/template.xlsx?token=not-a-valid-jwt');
    expect(badQuery.status).toBe(401);
    expect(badQuery.body.error).toBe('Invalid or expired authentication token');
  });

  it('validates public website enquiry submission payload', async () => {
    const res = await request(app)
      .post('/api/public/enquiries')
      .send({ collegeId: '', courseId: '', studentName: 'A', mobile: '12' });
    expect(res.status).toBe(400);
  });

  it('treats Registration_No and Email_ID as optional in Excel template and parser', async () => {
    const wb = buildStudentBulkImportWorkbook();
    const sheet = wb.getWorksheet('Student_Data_Import')!;
    const headerRow = sheet.getRow(2);
    const headers: string[] = [];
    headerRow.eachCell((cell) => headers.push(String(cell.value)));
    expect(headers).toContain('Registration_No');
    expect(headers).toContain('Email_ID');
    expect(headers).not.toContain('Registration_No*');
    expect(headers).not.toContain('Email_ID*');

    // Clear Registration_No (col F / 6) and Email_ID (col P / 16) on row 3 and parse
    sheet.getCell('F3').value = '';
    sheet.getCell('P3').value = '';
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const parsed = await parseWorkbookRows(buf);
    expect(parsed.rows.length).toBeGreaterThan(0);
    expect(parsed.rows[0].registrationNo).toBe('');
    expect(parsed.rows[0].email).toBe('');
  });

  it('matches existing students by Enrollment_No and Aadhar_Number when Registration_No is blank', () => {
    const lookup = buildExistingStudentLookup([
      {
        id: 'stu_1',
        collegeId: 'col_nipc',
        registrationNo: 'NIPC-2025-EE-1Y-201',
        enrollmentNo: 'EE20250056/109',
        aadharNumber: '861694620658',
        email: null,
      },
    ]);

    expect(
      matchExistingStudent(lookup, {
        registrationNo: '',
        collegeId: 'col_nipc',
        enrollmentNo: 'ee20250056/109',
        aadharNumber: '999999999999',
      }),
    ).toMatchObject({
      matchedBy: 'Enrollment_No',
      student: { id: 'stu_1', registrationNo: 'NIPC-2025-EE-1Y-201' },
    });

    expect(
      matchExistingStudent(lookup, {
        registrationNo: '',
        collegeId: 'col_nipc',
        enrollmentNo: '',
        aadharNumber: '861694620658',
      }),
    ).toMatchObject({
      matchedBy: 'Aadhar_Number',
      student: { id: 'stu_1', registrationNo: 'NIPC-2025-EE-1Y-201' },
    });

    expect(
      matchExistingStudent(lookup, {
        registrationNo: '',
        collegeId: 'col_other',
        enrollmentNo: 'EE20250056/109',
        aadharNumber: '111122223333',
      }),
    ).toBeNull();
  });
});
