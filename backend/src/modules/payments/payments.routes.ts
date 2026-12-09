import crypto from 'node:crypto';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { AdminRole, LedgerDirection, LedgerEntryType, PaymentMode, PaymentStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../app.js';
import { requireStudent } from '../../middleware/auth.js';
import { getStudentFeeSummary } from '../fees/fee-ledger.service.js';
import { getPaymentGatewayAdapter } from './gateway.adapter.js';
import { generateReceiptPdf, renderReceiptPdfBuffer } from '../../utils/receipt-pdf.js';
import { readStoredFile } from '../../utils/storage.js';
import { toNum } from '../../utils/decimal.js';

export const studentPaymentsRouter = Router();
export const paymentsWebhookRouter = Router();
export const sharedReceiptsRouter = Router();

async function finalizeSuccessfulPayment(params: {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  rawPayload: unknown;
}) {
  const txResult = await prisma.$transaction(async (tx) => {
    const txn = await tx.paymentTransaction.findUnique({
      where: { gatewayOrderId: params.gatewayOrderId },
      include: {
        student: { include: { college: true, course: true, session: true } },
      },
    });
    if (!txn) throw new AppError(404, 'Payment order not found');

    // Idempotency guard: if already SUCCESS, return existing receipt without double-crediting
    if (txn.status === PaymentStatus.SUCCESS) {
      const existingReceipt = await tx.receipt.findUnique({ where: { paymentTransactionId: txn.id } });
      return { alreadyProcessed: true, txn, receipt: existingReceipt };
    }

    // Also guard duplicate gatewayPaymentId
    const dupPay = await tx.paymentTransaction.findUnique({
      where: { gatewayPaymentId: params.gatewayPaymentId },
    });
    if (dupPay && dupPay.id !== txn.id) {
      throw new AppError(409, 'Duplicate gatewayPaymentId detected');
    }

    const ledgerEntry = await tx.feeLedgerEntry.create({
      data: {
        studentId: txn.studentId,
        collegeId: txn.collegeId,
        entryType: LedgerEntryType.LIVE_PAYMENT,
        title: `Online UPI Payment (${txn.gatewayProvider})`,
        amount: txn.amount,
        direction: LedgerDirection.CREDIT,
        isStudentVisible: true,
        isReceipted: true,
        referenceNote: params.gatewayPaymentId,
      },
    });

    const updatedTxn = await tx.paymentTransaction.update({
      where: { id: txn.id },
      data: {
        status: PaymentStatus.SUCCESS,
        gatewayPaymentId: params.gatewayPaymentId,
        rawWebhookPayload: params.rawPayload as any,
        ledgerEntryId: ledgerEntry.id,
      },
    });

    const fiscalYear = new Date().getFullYear();
    const counter = await tx.receiptCounter.upsert({
      where: { collegeId_fiscalYear: { collegeId: txn.collegeId, fiscalYear } },
      update: { lastSeq: { increment: 1 } },
      create: { collegeId: txn.collegeId, fiscalYear, lastSeq: 1 },
    });
    const receiptNo = `${txn.student.college.receiptPrefix}-${fiscalYear}-${String(counter.lastSeq).padStart(4, '0')}`;

    const receipt = await tx.receipt.create({
      data: {
        receiptNo,
        collegeId: txn.collegeId,
        studentId: txn.studentId,
        paymentTransactionId: txn.id,
        ledgerEntryId: ledgerEntry.id,
        amount: txn.amount,
        paymentMode: PaymentMode.UPI_GATEWAY,
      },
    });

    return { alreadyProcessed: false, txn: updatedTxn, receipt, student: txn.student };
  });

  if (!txResult.alreadyProcessed && txResult.receipt && txResult.student) {
    const pdfKey = await generateReceiptPdf({
      receiptNo: txResult.receipt.receiptNo,
      collegeCode: txResult.student.college.code,
      collegeName: txResult.student.college.name,
      collegeCity: txResult.student.college.city,
      studentName: txResult.student.studentName,
      registrationNo: txResult.student.registrationNo,
      courseName: txResult.student.course.name,
      sessionName: txResult.student.session.name,
      amount: toNum(txResult.receipt.amount),
      paymentMode: 'ICICI UPI / Online Gateway',
      gatewayPaymentId: params.gatewayPaymentId,
      issuedAt: txResult.receipt.issuedAt,
    });

    const updatedReceipt = await prisma.receipt.update({
      where: { id: txResult.receipt.id },
      data: { pdfFileKey: pdfKey },
    });
    return { alreadyProcessed: false, receipt: updatedReceipt };
  }

  return { alreadyProcessed: true, receipt: txResult.receipt };
}

// 1. Student App: Create flexible partial payment order routed to college's ICICI bank account
studentPaymentsRouter.post('/create-order', requireStudent, async (req, res, next) => {
  try {
    const { amount } = z.object({ amount: z.coerce.number().positive() }).parse(req.body);

    const student = await prisma.student.findUnique({
      where: { id: req.student!.id },
      include: { college: true },
    });
    if (!student) throw new AppError(404, 'Student not found');

    const summary = await getStudentFeeSummary(student.id, false);
    if (summary.pendingFee <= 0) {
      throw new AppError(400, 'No pending fee balance remaining');
    }
    if (amount > summary.pendingFee) {
      throw new AppError(400, `Amount (${amount}) exceeds pending balance (${summary.pendingFee})`);
    }

    const adapter = getPaymentGatewayAdapter();
    const order = await adapter.createOrder({
      orderId: `ORD-${Date.now()}`,
      amount,
      studentRegistrationNo: student.registrationNo,
      studentEmail: student.email,
      studentMobile: student.studentMobile,
      college: {
        collegeId: student.college.id,
        collegeCode: student.college.code,
        collegeName: student.college.name,
        iciciMerchantId: student.college.iciciMerchantId,
        iciciBankAccountLabel: student.college.iciciBankAccountLabel,
        iciciConfigJson: student.college.iciciConfigJson,
      },
    });

    const txn = await prisma.paymentTransaction.create({
      data: {
        studentId: student.id,
        collegeId: student.collegeId,
        amount,
        gatewayProvider: order.provider,
        gatewayOrderId: order.gatewayOrderId,
        status: PaymentStatus.CREATED,
      },
    });

    const checkoutUrl =
      order.provider === 'MOCK'
        ? `${req.protocol}://${req.get('host')}/api/payments/dummy-icici/checkout?orderId=${encodeURIComponent(order.gatewayOrderId)}`
        : order.checkoutUrl;

    res.status(201).json({
      transactionId: txn.id,
      gatewayProvider: order.provider,
      gatewayOrderId: order.gatewayOrderId,
      amount,
      settlementTarget: order.settlementTarget,
      checkoutUrl,
      upiIntentUri: order.upiIntentUri,
    });
  } catch (err) {
    next(err);
  }
});

// 2. Local Dummy ICICI Sandbox Helper (only active when PAYMENT_GATEWAY_MODE=mock)
studentPaymentsRouter.post('/mock-confirm', requireStudent, async (req, res, next) => {
  try {
    if (env.PAYMENT_GATEWAY_MODE !== 'mock') {
      throw new AppError(403, 'Mock payment endpoint is disabled in live ICICI mode');
    }
    const { gatewayOrderId, outcome, method } = z
      .object({
        gatewayOrderId: z.string().min(3),
        outcome: z.enum(['SUCCESS', 'FAILED']).default('SUCCESS'),
        method: z.enum(['UPI', 'CARD', 'NETBANKING']).default('UPI'),
      })
      .parse(req.body);

    const txn = await prisma.paymentTransaction.findUnique({ where: { gatewayOrderId } });
    if (!txn || txn.studentId !== req.student!.id) {
      throw new AppError(404, 'Payment order not found');
    }

    const paymentId = `DUMMY_ICICI_${method}_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

    if (outcome === 'FAILED') {
      await prisma.paymentTransaction.updateMany({
        where: { gatewayOrderId, status: PaymentStatus.CREATED },
        data: {
          status: PaymentStatus.FAILED,
          gatewayPaymentId: paymentId,
          rawWebhookPayload: { mode: 'DUMMY_ICICI_FAIL', method, gatewayOrderId, paymentId },
        },
      });
      res.json({ ok: true, status: 'FAILED', receipt: null });
      return;
    }

    const result = await finalizeSuccessfulPayment({
      gatewayOrderId,
      gatewayPaymentId: paymentId,
      rawPayload: { mode: 'DUMMY_ICICI_SUCCESS', method, gatewayOrderId, paymentId },
    });
    res.json({
      ok: true,
      status: 'SUCCESS',
      alreadyProcessed: result.alreadyProcessed,
      receipt: result.receipt ? { ...result.receipt, amount: toNum(result.receipt.amount) } : null,
    });
  } catch (err) {
    next(err);
  }
});

// 2b. Hosted Dummy ICICI Checkout HTML Page (for browser/WebView testing without real deduction)
paymentsWebhookRouter.get('/dummy-icici/checkout', async (req, res, next) => {
  try {
    if (env.PAYMENT_GATEWAY_MODE !== 'mock') {
      throw new AppError(403, 'Dummy ICICI checkout is disabled in live mode');
    }
    const orderId = String(req.query.orderId || '');
    if (!orderId) throw new AppError(400, 'orderId query parameter is required');

    const txn = await prisma.paymentTransaction.findUnique({
      where: { gatewayOrderId: orderId },
      include: {
        student: { select: { studentName: true, registrationNo: true } },
        college: { select: { name: true, iciciBankAccountLabel: true } },
      },
    });
    if (!txn) throw new AppError(404, 'Payment order not found');

    const amtFormatted = toNum(txn.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ICICI Payment Gateway (Dummy Sandbox)</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f1f5f9; margin: 0; padding: 24px; color: #0f172a; }
    .card { max-width: 420px; margin: 20px auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(15,23,42,.1); border: 1px solid #e2e8f0; }
    .hdr { background: linear-gradient(135deg,#9a3412,#ea580c); color: #fff; padding: 18px 20px; }
    .hdr small { opacity: .9; display: block; font-size: 12px; }
    .body { padding: 20px; font-size: 14px; }
    .row { display: flex; justify-content: space-between; margin: 8px 0; }
    .amt { font-size: 24px; font-weight: 800; color: #1e3a8a; margin: 12px 0; }
    .btn { width: 100%; padding: 12px; border: 0; border-radius: 10px; font-weight: 700; cursor: pointer; margin-top: 10px; font-size: 14px; }
    .ok { background: #047857; color: #fff; }
    .fail { background: #ffe4e6; color: #be123c; }
    .note { font-size: 12px; color: #64748b; margin-top: 12px; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">
      <strong>ICICI Payment Gateway — Test Sandbox</strong>
      <small>No real money will be deducted</small>
    </div>
    <div class="body">
      <div class="row"><span>College</span><strong>${txn.college.name}</strong></div>
      <div class="row"><span>Settlement</span><strong>${txn.college.iciciBankAccountLabel || 'College Bank'}</strong></div>
      <div class="row"><span>Student</span><strong>${txn.student.studentName} (${txn.student.registrationNo})</strong></div>
      <div class="row"><span>Order ID</span><span style="font-family:monospace;font-size:12px">${txn.gatewayOrderId}</span></div>
      <div class="amt">₹${amtFormatted}</div>
      <form method="POST" action="/api/payments/dummy-icici/complete">
        <input type="hidden" name="gatewayOrderId" value="${txn.gatewayOrderId}" />
        <button class="btn ok" type="submit" name="outcome" value="SUCCESS">Simulate Successful Payment</button>
        <button class="btn fail" type="submit" name="outcome" value="FAILED">Simulate Failed / Cancelled</button>
      </form>
      <div class="note">Status: ${txn.status} · Safe Test Environment</div>
    </div>
  </div>
</body>
</html>`);
  } catch (err) {
    next(err);
  }
});

paymentsWebhookRouter.post('/dummy-icici/complete', async (req, res, next) => {
  try {
    if (env.PAYMENT_GATEWAY_MODE !== 'mock') {
      throw new AppError(403, 'Dummy ICICI checkout is disabled in live mode');
    }
    const { gatewayOrderId, outcome } = z
      .object({
        gatewayOrderId: z.string().min(3),
        outcome: z.enum(['SUCCESS', 'FAILED']),
      })
      .parse(req.body);

    const paymentId = `DUMMY_ICICI_WEB_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    if (outcome === 'FAILED') {
      await prisma.paymentTransaction.updateMany({
        where: { gatewayOrderId, status: PaymentStatus.CREATED },
        data: { status: PaymentStatus.FAILED, gatewayPaymentId: paymentId, rawWebhookPayload: { outcome, paymentId } },
      });
      res.send('<h2>Payment Marked as FAILED (Test Mode)</h2><p>No fee balance was deducted. You may close this window and return to the app.</p>');
      return;
    }

    const result = await finalizeSuccessfulPayment({
      gatewayOrderId,
      gatewayPaymentId: paymentId,
      rawPayload: { mode: 'DUMMY_ICICI_WEB', gatewayOrderId, paymentId },
    });
    res.send(`<h2>Payment Successful (Test Mode)</h2><p>Receipt No: <strong>${result.receipt?.receiptNo}</strong></p><p>You may close this window and refresh the app.</p>`);
  } catch (err) {
    next(err);
  }
});

// 3. Student App: List my official receipts
studentPaymentsRouter.get('/receipts', requireStudent, async (req, res, next) => {
  try {
    const receipts = await prisma.receipt.findMany({
      where: { studentId: req.student!.id },
      include: { college: { select: { code: true, name: true } } },
      orderBy: { issuedAt: 'desc' },
    });
    res.json({
      receipts: receipts.map((r) => ({ ...r, amount: toNum(r.amount) })),
    });
  } catch (err) {
    next(err);
  }
});

// 4. ICICI Payment Gateway Webhook (Signature-verified + Idempotent)
paymentsWebhookRouter.post('/icici/webhook', async (req, res, next) => {
  try {
    const signature = (req.headers['x-icici-signature'] || req.headers['x-gateway-signature']) as string | undefined;
    const rawBody = JSON.stringify(req.body);
    const adapter = getPaymentGatewayAdapter();

    if (!adapter.verifyWebhookSignature(rawBody, signature)) {
      throw new AppError(401, 'Invalid gateway webhook signature');
    }

    const body = z
      .object({
        gatewayOrderId: z.string().min(1),
        gatewayPaymentId: z.string().min(1),
        status: z.enum(['SUCCESS', 'FAILED']),
      })
      .parse(req.body);

    if (body.status === 'FAILED') {
      await prisma.paymentTransaction.updateMany({
        where: { gatewayOrderId: body.gatewayOrderId, status: PaymentStatus.CREATED },
        data: { status: PaymentStatus.FAILED, gatewayPaymentId: body.gatewayPaymentId, rawWebhookPayload: req.body },
      });
      res.json({ ok: true, status: 'FAILED' });
      return;
    }

    const result = await finalizeSuccessfulPayment({
      gatewayOrderId: body.gatewayOrderId,
      gatewayPaymentId: body.gatewayPaymentId,
      rawPayload: req.body,
    });

    res.json({
      ok: true,
      alreadyProcessed: result.alreadyProcessed,
      receiptNo: result.receipt?.receiptNo,
    });
  } catch (err) {
    next(err);
  }
});

// 5. Authenticated Receipt PDF Download (Student own OR Scoped Admin)
sharedReceiptsRouter.get('/:id/pdf', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const queryToken = req.query.token as string | undefined;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : queryToken;
    if (!token) throw new AppError(401, 'Authentication token required');

    const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string; actor: string };
    const receipt = await prisma.receipt.findUnique({
      where: { id: String(req.params.id) },
      include: {
        college: true,
        paymentTransaction: true,
        student: {
          include: {
            course: true,
            session: true,
          },
        },
      },
    });
    if (!receipt) throw new AppError(404, 'Receipt not found');

    if (decoded.actor === 'STUDENT') {
      if (receipt.studentId !== decoded.sub) throw new AppError(403, 'Access denied');
    } else if (decoded.actor === 'ADMIN') {
      const admin = await prisma.adminUser.findUnique({ where: { id: decoded.sub } });
      if (!admin || !admin.isActive) throw new AppError(401, 'Invalid admin');
      if (admin.role === AdminRole.COLLEGE_STAFF && admin.collegeId !== receipt.collegeId) {
        throw new AppError(403, 'Access denied for this college receipt');
      }
    } else {
      throw new AppError(403, 'Unauthorized');
    }

    let pdfBuffer = receipt.pdfFileKey ? await readStoredFile(receipt.pdfFileKey) : null;
    if (!pdfBuffer) {
      pdfBuffer = await renderReceiptPdfBuffer({
        receiptNo: receipt.receiptNo,
        collegeCode: receipt.college.code,
        collegeName: receipt.college.name,
        collegeCity: receipt.college.city,
        studentName: receipt.student.studentName,
        registrationNo: receipt.student.registrationNo,
        courseName: receipt.student.course.name,
        sessionName: receipt.student.session.name,
        amount: toNum(receipt.amount),
        paymentMode: receipt.paymentMode,
        gatewayPaymentId: receipt.paymentTransaction?.gatewayPaymentId || 'College Office Counter',
        issuedAt: receipt.issuedAt,
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${receipt.receiptNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, 'Invalid token'));
  }
});
