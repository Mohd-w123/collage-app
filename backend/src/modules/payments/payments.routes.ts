import crypto from 'node:crypto';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { AdminRole, LedgerDirection, LedgerEntryType, PaymentMode, PaymentStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../app.js';
import { extractAdminCollegeIds, requireStudent } from '../../middleware/auth.js';
import { getStudentFeeSummary } from '../fees/fee-ledger.service.js';
import {
  CollegeGatewayConfig,
  IciciGatewayAdapter,
  getPaymentGatewayAdapter,
  resolveCollegeIciciCredentials,
  verifyIciciSecureHash,
} from './gateway.adapter.js';
import { generateReceiptPdf, renderReceiptPdfBuffer } from '../../utils/receipt-pdf.js';
import { readStoredFile } from '../../utils/storage.js';
import { toNum } from '../../utils/decimal.js';

export const studentPaymentsRouter = Router();
export const paymentsWebhookRouter = Router();
export const sharedReceiptsRouter = Router();

function toCollegeGatewayConfig(college: {
  id: string;
  code: string;
  name: string;
  iciciMerchantId: string | null;
  iciciBankAccountLabel: string | null;
  iciciConfigJson: unknown;
}): CollegeGatewayConfig {
  return {
    collegeId: college.id,
    collegeCode: college.code,
    collegeName: college.name,
    iciciMerchantId: college.iciciMerchantId,
    iciciBankAccountLabel: college.iciciBankAccountLabel,
    iciciConfigJson: college.iciciConfigJson,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function reconcileIciciTransaction(
  txn: {
    id: string;
    gatewayOrderId: string;
    gatewayPaymentId: string | null;
    status: PaymentStatus;
    amount: unknown;
    college: {
      id: string;
      code: string;
      name: string;
      iciciMerchantId: string | null;
      iciciBankAccountLabel: string | null;
      iciciConfigJson: unknown;
    };
  },
  sourcePayload: Record<string, unknown>,
  sourceName: string,
) {
  if (txn.status === PaymentStatus.SUCCESS) {
    const receipt = await prisma.receipt.findUnique({ where: { paymentTransactionId: txn.id } });
    return {
      status: 'SUCCESS' as const,
      alreadyProcessed: true,
      receipt,
      gatewayPaymentId: txn.gatewayPaymentId,
      message: 'Payment already verified',
    };
  }

  const iciciAdapter = new IciciGatewayAdapter();
  const statusCheck = await iciciAdapter.checkTransactionStatus({
    originalTxnNo: txn.gatewayOrderId,
    college: toCollegeGatewayConfig(txn.college),
  });

  if (statusCheck.normalizedStatus === 'SUCCESS') {
    const gatewayPaymentId =
      statusCheck.gatewayPaymentId ||
      (sourcePayload.txnID ? String(sourcePayload.txnID) : '') ||
      (sourcePayload.paymentID ? String(sourcePayload.paymentID) : '') ||
      txn.gatewayOrderId;

    const finalized = await finalizeSuccessfulPayment({
      gatewayOrderId: txn.gatewayOrderId,
      gatewayPaymentId,
      rawPayload: {
        source: sourceName,
        callback: sourcePayload,
        statusCheck: statusCheck.rawResponse,
      },
    });

    return {
      status: 'SUCCESS' as const,
      alreadyProcessed: finalized.alreadyProcessed,
      receipt: finalized.receipt,
      gatewayPaymentId,
      message: statusCheck.respDescription || 'Payment verified with ICICI Bank',
    };
  }

  if (statusCheck.normalizedStatus === 'FAILED') {
    const gatewayPaymentId =
      statusCheck.gatewayPaymentId ||
      (sourcePayload.txnID ? String(sourcePayload.txnID) : null);

    await prisma.paymentTransaction.updateMany({
      where: { gatewayOrderId: txn.gatewayOrderId, status: PaymentStatus.CREATED },
      data: {
        status: PaymentStatus.FAILED,
        ...(gatewayPaymentId ? { gatewayPaymentId } : {}),
        rawWebhookPayload: {
          source: sourceName,
          callback: sourcePayload,
          statusCheck: statusCheck.rawResponse,
        } as any,
      },
    });

    return {
      status: 'FAILED' as const,
      alreadyProcessed: false,
      receipt: null,
      gatewayPaymentId,
      message: statusCheck.respDescription || 'Transaction failed or was cancelled',
    };
  }

  // Keep CREATED state for P0030 / pending transactions per ICICI integration FAQ #9
  await prisma.paymentTransaction.updateMany({
    where: { gatewayOrderId: txn.gatewayOrderId, status: PaymentStatus.CREATED },
    data: {
      rawWebhookPayload: {
        source: sourceName,
        callback: sourcePayload,
        statusCheck: statusCheck.rawResponse,
      } as any,
    },
  });

  return {
    status: 'PENDING' as const,
    alreadyProcessed: false,
    receipt: null,
    gatewayPaymentId: statusCheck.gatewayPaymentId,
    message: statusCheck.respDescription || 'Transaction is pending confirmation from bank',
  };
}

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

    const publicBaseUrl =
      env.ICICI_PUBLIC_BASE_URL.trim().replace(/\/+$/, '') || `${req.protocol}://${req.get('host')}`;
    const returnUrl = `${publicBaseUrl}/api/payments/icici/return`;

    const adapter = getPaymentGatewayAdapter();
    let order: Awaited<ReturnType<typeof adapter.createOrder>>;
    try {
      order = await adapter.createOrder({
        orderId: `ORD-${Date.now()}`,
        amount,
        studentName: student.studentName,
        studentRegistrationNo: student.registrationNo,
        studentEmail: student.email || '',
        studentMobile: student.studentMobile,
        returnUrl,
        college: toCollegeGatewayConfig(student.college),
      });
    } catch (gatewayErr) {
      throw new AppError(
        502,
        gatewayErr instanceof Error ? gatewayErr.message : 'Unable to initiate payment with ICICI gateway',
      );
    }

    const txn = await prisma.paymentTransaction.create({
      data: {
        studentId: student.id,
        collegeId: student.collegeId,
        amount,
        gatewayProvider: order.provider,
        gatewayOrderId: order.gatewayOrderId,
        status: PaymentStatus.CREATED,
        rawWebhookPayload: order.payload as any,
      },
    });

    const checkoutUrl =
      order.provider === 'MOCK'
        ? `${publicBaseUrl}/api/payments/dummy-icici/checkout?orderId=${encodeURIComponent(order.gatewayOrderId)}`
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

// 2c. Student App: Query & reconcile payment order status (calls ICICI Status Check API if still pending)
studentPaymentsRouter.get('/orders/:orderId/status', requireStudent, async (req, res, next) => {
  try {
    const orderId = String(req.params.orderId || '').trim();
    if (!orderId) throw new AppError(400, 'orderId is required');

    const txn = await prisma.paymentTransaction.findUnique({
      where: { gatewayOrderId: orderId },
      include: { college: true, receipt: true },
    });
    if (!txn || txn.studentId !== req.student!.id) {
      throw new AppError(404, 'Payment order not found');
    }

    if (txn.status === PaymentStatus.SUCCESS) {
      res.json({
        gatewayOrderId: txn.gatewayOrderId,
        status: 'SUCCESS',
        gatewayPaymentId: txn.gatewayPaymentId,
        amount: toNum(txn.amount),
        receipt: txn.receipt ? { ...txn.receipt, amount: toNum(txn.receipt.amount) } : null,
      });
      return;
    }

    if (txn.status === PaymentStatus.FAILED) {
      res.json({
        gatewayOrderId: txn.gatewayOrderId,
        status: 'FAILED',
        gatewayPaymentId: txn.gatewayPaymentId,
        amount: toNum(txn.amount),
        receipt: null,
      });
      return;
    }

    if (txn.gatewayProvider === 'ICICI') {
      try {
        const reconciled = await reconcileIciciTransaction(txn, {}, 'STUDENT_STATUS_POLL');
        res.json({
          gatewayOrderId: txn.gatewayOrderId,
          status: reconciled.status,
          gatewayPaymentId: reconciled.gatewayPaymentId,
          message: reconciled.message,
          amount: toNum(txn.amount),
          receipt: reconciled.receipt ? { ...reconciled.receipt, amount: toNum(reconciled.receipt.amount) } : null,
        });
        return;
      } catch (statusErr) {
        res.json({
          gatewayOrderId: txn.gatewayOrderId,
          status: 'PENDING',
          gatewayPaymentId: txn.gatewayPaymentId,
          message: statusErr instanceof Error ? statusErr.message : 'Unable to reach ICICI status API yet',
          amount: toNum(txn.amount),
          receipt: null,
        });
        return;
      }
    }

    res.json({
      gatewayOrderId: txn.gatewayOrderId,
      status: 'PENDING',
      gatewayPaymentId: txn.gatewayPaymentId,
      amount: toNum(txn.amount),
      receipt: null,
    });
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

// 4. ICICI Bank Return URL (receives application/x-www-form-urlencoded POST from bank page)
paymentsWebhookRouter.all('/icici/return', async (req, res) => {
  const isPost = req.method.toUpperCase() === 'POST';
  const postBody = (isPost && req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const fallbackQuery = (!isPost && req.query && typeof req.query === 'object' ? req.query : {}) as Record<string, unknown>;
  const params = Object.keys(postBody).length > 0 ? postBody : fallbackQuery;

  const merchantTxnNo = String(params.merchantTxnNo || params.gatewayOrderId || '').trim();
  const deepLinkBase = env.ICICI_MOBILE_DEEP_LINK;

  const sendHtmlPage = (opts: {
    status: 'SUCCESS' | 'PENDING' | 'FAILED' | 'ERROR';
    title: string;
    message: string;
    orderId?: string;
    receiptNo?: string;
    amountLabel?: string;
  }) => {
    const qs = new URLSearchParams({
      status: opts.status,
      ...(opts.orderId ? { orderId: opts.orderId } : {}),
      ...(opts.receiptNo ? { receiptNo: opts.receiptNo } : {}),
    }).toString();
    const deepLink = `${deepLinkBase}${deepLinkBase.includes('?') ? '&' : '?'}${qs}`;
    const headerBg =
      opts.status === 'SUCCESS'
        ? '#047857'
        : opts.status === 'PENDING'
          ? '#d97706'
          : '#be123c';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline'");
    res.send(`<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="refresh" content="1;url=${escapeHtml(deepLink)}" />
  <title>${escapeHtml(opts.title)} — New Indian Campus</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f1f5f9; margin: 0; padding: 24px; color: #0f172a; }
    .card { max-width: 440px; margin: 28px auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 28px rgba(15,23,42,.12); border: 1px solid #e2e8f0; }
    .hdr { background: ${headerBg}; color: #fff; padding: 20px; }
    .body { padding: 20px; font-size: 14px; line-height: 1.5; }
    .meta { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin: 14px 0; font-size: 13px; }
    .btn { display: block; text-align: center; background: #1e3a8a; color: #fff; text-decoration: none; font-weight: 700; padding: 13px 16px; border-radius: 10px; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr"><h2 style="margin:0;font-size:18px">${escapeHtml(opts.title)}</h2></div>
    <div class="body">
      <p>${escapeHtml(opts.message)}</p>
      <div class="meta">
        ${opts.orderId ? `<div><strong>Transaction Ref:</strong> ${escapeHtml(opts.orderId)}</div>` : ''}
        ${opts.amountLabel ? `<div><strong>Amount:</strong> ${escapeHtml(opts.amountLabel)}</div>` : ''}
        ${opts.receiptNo ? `<div><strong>Official Receipt No:</strong> ${escapeHtml(opts.receiptNo)}</div>` : ''}
        <div><strong>Status:</strong> ${escapeHtml(opts.status)}</div>
      </div>
      <a class="btn" href="${escapeHtml(deepLink)}">Return to New Indian Campus App</a>
    </div>
  </div>
</body>
</html>`);
  };

  try {
    if (!merchantTxnNo) {
      sendHtmlPage({
        status: 'ERROR',
        title: 'Invalid Payment Callback',
        message: 'No transaction reference was received from ICICI Payment Gateway.',
      });
      return;
    }

    const txn = await prisma.paymentTransaction.findUnique({
      where: { gatewayOrderId: merchantTxnNo },
      include: { college: true, receipt: true },
    });
    if (!txn) {
      sendHtmlPage({
        status: 'ERROR',
        title: 'Transaction Not Found',
        message: 'This payment reference was not found in our system.',
        orderId: merchantTxnNo,
      });
      return;
    }

    // Per ICICI PG spec Section 2.3: only POST body parameters are used for secureHash check
    if (isPost && typeof postBody.secureHash === 'string' && postBody.secureHash) {
      const creds = resolveCollegeIciciCredentials(toCollegeGatewayConfig(txn.college));
      const validHash = verifyIciciSecureHash(postBody, creds.secretKey);
      if (!validHash) {
        sendHtmlPage({
          status: 'ERROR',
          title: 'Signature Verification Failed',
          message:
            'The response signature from ICICI could not be verified. Open the mobile app to refresh your payment status.',
          orderId: merchantTxnNo,
        });
        return;
      }
    }

    let finalStatus: 'SUCCESS' | 'PENDING' | 'FAILED' = 'PENDING';
    let receiptNo = txn.receipt?.receiptNo || '';
    let statusMessage = 'Your transaction is pending confirmation from the bank.';

    if (txn.gatewayProvider === 'ICICI') {
      try {
        const reconciled = await reconcileIciciTransaction(txn, params, 'ICICI_RETURN_URL');
        finalStatus = reconciled.status;
        receiptNo = reconciled.receipt?.receiptNo || receiptNo;
        statusMessage =
          finalStatus === 'SUCCESS'
            ? 'Your fee payment has been verified and credited to your student ledger.'
            : reconciled.message;
      } catch (err) {
        finalStatus = 'PENDING';
        statusMessage =
          err instanceof Error ? err.message : 'Waiting for final bank confirmation. Refresh inside the app.';
      }
    }

    const amountLabel = `₹${toNum(txn.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
    sendHtmlPage({
      status: finalStatus,
      title:
        finalStatus === 'SUCCESS'
          ? 'Payment Successful'
          : finalStatus === 'FAILED'
            ? 'Payment Not Completed'
            : 'Payment Pending Confirmation',
      message: statusMessage,
      orderId: txn.gatewayOrderId,
      receiptNo: receiptNo || undefined,
      amountLabel,
    });
  } catch (err) {
    sendHtmlPage({
      status: 'ERROR',
      title: 'Payment Processing Error',
      message: err instanceof Error ? err.message : 'Unable to process payment return callback.',
      orderId: merchantTxnNo || undefined,
    });
  }
});

// 5. ICICI Payment Gateway Payment Advice Webhook (supports ICICI PG v2 Advice & legacy signature format)
paymentsWebhookRouter.post('/icici/webhook', async (req, res, next) => {
  try {
    const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

    // Path A: Official ICICI PG v2 Payment Advice (application/json or application/x-www-form-urlencoded with secureHash)
    if (typeof bodyObj.merchantTxnNo === 'string' && bodyObj.merchantTxnNo.trim()) {
      const merchantTxnNo = bodyObj.merchantTxnNo.trim();
      const txn = await prisma.paymentTransaction.findUnique({
        where: { gatewayOrderId: merchantTxnNo },
        include: { college: true },
      });
      if (!txn) throw new AppError(404, 'Payment transaction not found');

      const creds = resolveCollegeIciciCredentials(toCollegeGatewayConfig(txn.college));
      if (!verifyIciciSecureHash(bodyObj, creds.secretKey)) {
        throw new AppError(401, 'Invalid ICICI Payment Advice secureHash');
      }

      const reconciled = await reconcileIciciTransaction(txn, bodyObj, 'ICICI_PAYMENT_ADVICE');
      res.status(200).json({
        ok: true,
        status: reconciled.status,
        alreadyProcessed: reconciled.alreadyProcessed,
        receiptNo: reconciled.receipt?.receiptNo || null,
      });
      return;
    }

    // Path B: Legacy / Mock Sandbox Webhook Payload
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

// 5b. ICICI Payment Gateway Settlement Advice Webhook (Spec Chapter 9, pages 29-31)
paymentsWebhookRouter.post('/icici/settlement-advice', async (req, res, next) => {
  try {
    const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const merchantTxnNo = typeof bodyObj.merchantTxnNo === 'string' ? bodyObj.merchantTxnNo.trim() : '';
    const settlementID = typeof bodyObj.settlementID === 'string' ? bodyObj.settlementID.trim() : '';

    if (!merchantTxnNo || !settlementID) {
      throw new AppError(400, 'merchantTxnNo and settlementID are required');
    }

    const txn = await prisma.paymentTransaction.findUnique({
      where: { gatewayOrderId: merchantTxnNo },
      include: { college: true },
    });
    if (!txn) {
      throw new AppError(404, 'Payment transaction not found');
    }

    const creds = resolveCollegeIciciCredentials(toCollegeGatewayConfig(txn.college));
    if (!verifyIciciSecureHash(bodyObj, creds.secretKey)) {
      throw new AppError(401, 'Invalid ICICI Settlement Advice secureHash');
    }

    const existingPayload =
      txn.rawWebhookPayload && typeof txn.rawWebhookPayload === 'object' && !Array.isArray(txn.rawWebhookPayload)
        ? (txn.rawWebhookPayload as Record<string, unknown>)
        : {};

    await prisma.$transaction([
      prisma.paymentTransaction.update({
        where: { id: txn.id },
        data: {
          rawWebhookPayload: {
            ...existingPayload,
            settlementAdvice: bodyObj,
          } as any,
        },
      }),
      prisma.auditLog.create({
        data: {
          actorType: 'ICICI_PG',
          actorId: String(bodyObj.merchantId || creds.merchantId),
          collegeId: txn.collegeId,
          action: 'ICICI_SETTLEMENT_ADVICE',
          entityType: 'PaymentTransaction',
          entityId: txn.id,
          metadata: bodyObj as any,
        },
      }),
    ]);

    res.status(200).json({
      ok: true,
      merchantTxnNo,
      settlementID,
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
        ledgerEntry: {
          select: {
            createdByAdmin: { select: { name: true } },
          },
        },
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
      const admin = await prisma.adminUser.findUnique({
        where: { id: decoded.sub },
        include: { colleges: { select: { collegeId: true } } },
      });
      if (!admin || !admin.isActive) throw new AppError(401, 'Invalid admin');
      const allowedIds = extractAdminCollegeIds(admin);
      if (admin.role === AdminRole.COLLEGE_STAFF && !allowedIds.includes(receipt.collegeId)) {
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
        collectedBy: receipt.ledgerEntry?.createdByAdmin?.name || null,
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
