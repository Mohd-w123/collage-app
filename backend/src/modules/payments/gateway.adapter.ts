import crypto from 'node:crypto';
import { env } from '../../config/env.js';

export const ICICI_UAT_DEFAULT_MERCHANT_ID = '100000000010247';
export const ICICI_UAT_DEFAULT_AGGREGATOR_ID = '100000000010246';
export const ICICI_UAT_DEFAULT_SECRET_KEY = '317fe3b5-5915-480b-88df-09b962665512';
export const ICICI_UAT_DEFAULT_APP_ID = '80bc18249511f868';

export interface CollegeGatewayConfig {
  collegeId: string;
  collegeCode: string;
  collegeName: string;
  iciciMerchantId: string | null;
  iciciBankAccountLabel: string | null;
  iciciConfigJson: unknown;
}

export interface ResolvedIciciCredentials {
  iciciEnv: 'uat' | 'live';
  merchantId: string;
  aggregatorId: string;
  secretKey: string;
  appId: string;
  initiateSaleUrl: string;
  commandUrl: string;
  udfFields?: Record<string, string>;
}

export interface CreateGatewayOrderInput {
  orderId: string;
  amount: number;
  studentName?: string;
  studentRegistrationNo: string;
  studentEmail: string;
  studentMobile: string;
  returnUrl?: string;
  college: CollegeGatewayConfig;
}

export interface CreateGatewayOrderResult {
  provider: 'MOCK' | 'ICICI';
  gatewayOrderId: string;
  settlementTarget: string;
  checkoutUrl: string | null;
  upiIntentUri: string | null;
  payload: Record<string, unknown>;
}

export interface IciciStatusResult {
  normalizedStatus: 'SUCCESS' | 'PENDING' | 'FAILED';
  responseCode: string;
  txnStatus: string;
  txnResponseCode: string;
  respDescription: string;
  gatewayPaymentId: string | null;
  rawResponse: Record<string, unknown>;
}

export interface PaymentGatewayAdapter {
  createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined, collegeSecret?: string): boolean;
}

function isPlaceholderCredential(val: unknown): boolean {
  if (typeof val !== 'string') return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  return (
    trimmed.toUpperCase().includes('PLACEHOLDER') ||
    trimmed.startsWith('Your') ||
    /^ICICI_[A-Z0-9]+_PLACEHOLDER$/i.test(trimmed)
  );
}

function pickNonPlaceholder(...candidates: Array<unknown>): string {
  for (const item of candidates) {
    if (typeof item === 'string' && !isPlaceholderCredential(item)) {
      return item.trim();
    }
  }
  return '';
}

/**
 * Resolves ICICI PG v2 credentials for a given college and environment (UAT vs LIVE).
 * Safely ignores seeded placeholder values and falls back to UAT sandbox defaults when ICICI_ENV=uat.
 */
export function resolveCollegeIciciCredentials(college: CollegeGatewayConfig): ResolvedIciciCredentials {
  const iciciEnv = env.ICICI_ENV;
  const cfg =
    college.iciciConfigJson && typeof college.iciciConfigJson === 'object'
      ? (college.iciciConfigJson as Record<string, unknown>)
      : {};
  const envCfg =
    cfg[iciciEnv] && typeof cfg[iciciEnv] === 'object'
      ? (cfg[iciciEnv] as Record<string, unknown>)
      : {};

  const merchantId =
    pickNonPlaceholder(envCfg.merchantId, cfg.merchantId, college.iciciMerchantId, env.ICICI_MERCHANT_ID) ||
    (iciciEnv === 'uat' ? ICICI_UAT_DEFAULT_MERCHANT_ID : '');

  const aggregatorId =
    pickNonPlaceholder(
      envCfg.aggregatorID,
      envCfg.aggregatorId,
      cfg.aggregatorID,
      cfg.aggregatorId,
      env.ICICI_AGGREGATOR_ID,
    ) || (iciciEnv === 'uat' ? ICICI_UAT_DEFAULT_AGGREGATOR_ID : '');

  const secretKey =
    pickNonPlaceholder(envCfg.secretKey, cfg.secretKey, env.ICICI_SECRET_KEY) ||
    (iciciEnv === 'uat' ? ICICI_UAT_DEFAULT_SECRET_KEY : '');

  const appId =
    pickNonPlaceholder(envCfg.appId, cfg.appId, env.ICICI_APP_ID) ||
    (iciciEnv === 'uat' ? ICICI_UAT_DEFAULT_APP_ID : '');

  const rawUdf = envCfg.udfFields || cfg.udfFields;
  const udfFields =
    rawUdf && typeof rawUdf === 'object' && !Array.isArray(rawUdf) && Object.keys(rawUdf).length > 0
      ? (rawUdf as Record<string, string>)
      : undefined;

  if (!merchantId || !secretKey) {
    throw new Error(
      `ICICI ${iciciEnv.toUpperCase()} credentials missing for college ${college.collegeCode}. Configure merchantId and secretKey.`,
    );
  }

  return {
    iciciEnv,
    merchantId,
    aggregatorId,
    secretKey,
    appId,
    initiateSaleUrl: iciciEnv === 'live' ? env.ICICI_LIVE_INITIATE_SALE_URL : env.ICICI_UAT_INITIATE_SALE_URL,
    commandUrl: iciciEnv === 'live' ? env.ICICI_LIVE_COMMAND_URL : env.ICICI_UAT_COMMAND_URL,
    udfFields,
  };
}

/**
 * Generates an alphanumeric-only merchantTxnNo of at most 20 characters per ICICI PG spec.
 */
export function generateIciciTxnNo(prefix = 'TXN'): string {
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'TXN';
  const timePart = String(Date.now()).slice(-10);
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${cleanPrefix}${timePart}${randPart}`.slice(0, 20);
}

/**
 * Formats transaction timestamp in IST (Asia/Kolkata) as YYYYMMDDHHmmss.
 */
export function formatIciciTxnDateIst(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}${map.month}${map.day}${hour}${map.minute}${map.second}`;
}

/**
 * Concatenates top-level fields sorted alphabetically (excluding secureHash and null/empty scalars)
 * per ICICI PG v2 Secure Hash specification.
 */
export function buildIciciHashText(payload: Record<string, unknown>): string {
  const sortedKeys = Object.keys(payload).sort();
  let hashText = '';
  for (const key of sortedKeys) {
    if (key === 'secureHash') continue;
    const value = payload[key];
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'object') {
      hashText += JSON.stringify(value);
    } else {
      hashText += String(value);
    }
  }
  return hashText;
}

export function generateIciciSecureHash(payload: Record<string, unknown>, secretKey: string): string {
  const dataToHash = buildIciciHashText(payload);
  return crypto.createHmac('sha256', secretKey).update(dataToHash, 'utf8').digest('hex').toLowerCase();
}

export function verifyIciciSecureHash(payload: Record<string, unknown>, secretKey: string): boolean {
  const receivedHash = typeof payload.secureHash === 'string' ? payload.secureHash.trim().toLowerCase() : '';
  if (!/^[0-9a-f]{64}$/.test(receivedHash)) return false;
  const actualBuf = Buffer.from(receivedHash, 'utf8');

  const matches = (candidate: Record<string, unknown>) => {
    const expected = generateIciciSecureHash(candidate, secretKey);
    const expectedBuf = Buffer.from(expected, 'utf8');
    return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
  };

  if (matches(payload)) return true;

  // ICICI PG STATUS responses include `"oth_charge": false` in JSON while omitting it from secureHash computation
  if (payload.oth_charge === false) {
    const { oth_charge: _ignored, ...withoutFalseOthCharge } = payload;
    if (matches(withoutFalseOthCharge)) return true;
  }

  return false;
}

/**
 * Maps ICICI PG response / status codes to normalized backend states without marking P0030 pending txns failed.
 */
export function interpretIciciResponseStatus(payload: Record<string, unknown>): 'SUCCESS' | 'PENDING' | 'FAILED' {
  const txnStatus = String(payload.txnStatus || '').trim().toUpperCase();
  const txnResponseCode = String(payload.txnResponseCode || '').trim().toUpperCase();
  const responseCode = String(payload.responseCode || '').trim().toUpperCase();
  const successCodes = new Set(['0', '00', '000', '0000']);
  const failCodes = new Set(['039', 'P0031', 'P9505', 'P8002']);

  if (txnStatus === 'SUC' && (successCodes.has(txnResponseCode) || (!txnResponseCode && successCodes.has(responseCode)))) {
    return 'SUCCESS';
  }
  if (!txnStatus && successCodes.has(responseCode)) {
    return 'SUCCESS';
  }
  if (
    txnResponseCode === 'P0030' ||
    responseCode === 'P0030' ||
    responseCode === 'U1000' ||
    responseCode === 'R1000' ||
    txnStatus === 'REQ' ||
    txnStatus === 'PENDING'
  ) {
    return 'PENDING';
  }
  if (
    txnStatus === 'REJ' ||
    txnStatus === 'ERR' ||
    txnStatus === 'FAIL' ||
    txnStatus === 'FAILED' ||
    failCodes.has(txnResponseCode) ||
    failCodes.has(responseCode)
  ) {
    return 'FAILED';
  }
  if (responseCode === 'P0039' || responseCode === '10008') {
    return 'PENDING';
  }
  return 'FAILED';
}

export class MockSandboxAdapter implements PaymentGatewayAdapter {
  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    const gatewayOrderId = `MOCK_ORD_${input.college.collegeCode}_${Date.now()}_${crypto.randomInt(100, 999)}`;
    return {
      provider: 'MOCK',
      gatewayOrderId,
      settlementTarget: input.college.iciciBankAccountLabel || `${input.college.collegeCode} Bank Account`,
      checkoutUrl: null,
      upiIntentUri: `upi://pay?pa=mock.${input.college.collegeCode.toLowerCase()}@icici&pn=${encodeURIComponent(
        input.college.collegeName,
      )}&am=${input.amount.toFixed(2)}&cu=INR&tr=${gatewayOrderId}`,
      payload: {
        mode: 'MOCK_SANDBOX',
        merchantId: input.college.iciciMerchantId || `MOCK_${input.college.collegeCode}`,
        settlementAccount: input.college.iciciBankAccountLabel,
      },
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined, collegeSecret?: string): boolean {
    if (!signatureHeader) return false;
    const secret = collegeSecret || env.ICICI_WEBHOOK_SECRET;
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(signatureHeader, 'utf8');
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }
}

/**
 * Config-driven ICICI PG v2 Adapter (supports UAT Sandbox and LIVE Production endpoints).
 */
export class IciciGatewayAdapter implements PaymentGatewayAdapter {
  private async postCommandForm(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const formBody = new URLSearchParams();
    for (const [k, v] of Object.entries(body)) {
      if (v !== undefined && v !== null && v !== '') {
        formBody.set(k, String(v));
      }
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
      signal: AbortSignal.timeout(30000),
    });

    const text = await res.text();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(`ICICI gateway returned non-JSON response (${res.status}): ${text.slice(0, 200)}`);
    }
    if (!res.ok) {
      throw new Error(`ICICI gateway HTTP ${res.status}: ${String(parsed.respDescription || text.slice(0, 200))}`);
    }
    return parsed;
  }

  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    const creds = resolveCollegeIciciCredentials(input.college);
    if (!input.returnUrl) {
      throw new Error('returnUrl is required for ICICI PG v2 initiateSale');
    }

    const merchantTxnNo = generateIciciTxnNo(input.college.collegeCode);
    const cleanName = (input.studentName || 'Student').replace(/[^A-Za-z0-9 ]/g, ' ').trim().slice(0, 45) || 'Student';
    const cleanMobile = input.studentMobile.replace(/\D/g, '').slice(-10) || '9999999999';
    const cleanEmail = (input.studentEmail || 'student@newindianpolytechniccollege.io').trim().slice(0, 48);
    const cleanReg = input.studentRegistrationNo.replace(/[^A-Za-z0-9-]/g, '').slice(0, 64);

    const requestFields: Record<string, unknown> = {
      addlParam1: input.college.collegeCode,
      addlParam2: cleanReg || merchantTxnNo,
      ...(creds.aggregatorId ? { aggregatorID: creds.aggregatorId } : {}),
      amount: input.amount.toFixed(2),
      currencyCode: '356',
      customerEmailID: cleanEmail,
      customerMobileNo: cleanMobile,
      customerName: cleanName,
      merchantId: creds.merchantId,
      merchantTxnNo,
      payType: '0',
      returnURL: input.returnUrl,
      transactionType: 'SALE',
      txnDate: formatIciciTxnDateIst(),
      ...(creds.udfFields ? { udfFields: creds.udfFields } : {}),
    };

    const secureHash = generateIciciSecureHash(requestFields, creds.secretKey);
    const payload = { ...requestFields, secureHash };

    const res = await fetch(creds.initiateSaleUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });

    const rawText = await res.text();
    let rawResponse: Record<string, unknown>;
    try {
      rawResponse = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      throw new Error(`ICICI initiateSale returned non-JSON response (${res.status}): ${rawText.slice(0, 200)}`);
    }

    const responseCode = String(rawResponse.responseCode || '');
    const redirectURI = typeof rawResponse.redirectURI === 'string' ? rawResponse.redirectURI : '';
    const tranCtx = typeof rawResponse.tranCtx === 'string' ? rawResponse.tranCtx : '';

    if (!res.ok || responseCode !== 'R1000' || !redirectURI || !tranCtx) {
      const desc = String(rawResponse.respDescription || rawResponse.responseDescription || 'Initiate Sale rejected');
      throw new Error(`ICICI initiateSale failed (${responseCode || res.status}): ${desc}`);
    }

    if (typeof rawResponse.secureHash === 'string' && rawResponse.secureHash) {
      const hashOk = verifyIciciSecureHash(rawResponse, creds.secretKey);
      if (!hashOk) {
        throw new Error('ICICI initiateSale response signature verification failed');
      }
    }

    const separator = redirectURI.includes('?') ? '&' : '?';
    const checkoutUrl = `${redirectURI}${separator}tranCtx=${encodeURIComponent(tranCtx)}`;

    return {
      provider: 'ICICI',
      gatewayOrderId: merchantTxnNo,
      settlementTarget:
        input.college.iciciBankAccountLabel ||
        `ICICI ${creds.iciciEnv.toUpperCase()} (${creds.merchantId})`,
      checkoutUrl,
      upiIntentUri: null,
      payload: {
        environment: creds.iciciEnv,
        merchantId: creds.merchantId,
        aggregatorID: creds.aggregatorId,
        tranCtx,
        initiateSaleResponse: rawResponse,
      },
    };
  }

  async checkTransactionStatus(params: {
    originalTxnNo: string;
    college: CollegeGatewayConfig;
  }): Promise<IciciStatusResult> {
    const creds = resolveCollegeIciciCredentials(params.college);
    const statusReqTxnNo = generateIciciTxnNo('ST');

    const requestFields: Record<string, unknown> = {
      ...(creds.aggregatorId ? { aggregatorID: creds.aggregatorId } : {}),
      merchantId: creds.merchantId,
      merchantTxnNo: statusReqTxnNo,
      originalTxnNo: params.originalTxnNo,
      transactionType: 'STATUS',
    };

    const payload = {
      ...requestFields,
      secureHash: generateIciciSecureHash(requestFields, creds.secretKey),
    };

    const rawResponse = await this.postCommandForm(creds.commandUrl, payload);
    if (typeof rawResponse.secureHash === 'string' && rawResponse.secureHash) {
      if (!verifyIciciSecureHash(rawResponse, creds.secretKey)) {
        throw new Error('ICICI status response signature verification failed');
      }
    }

    const normalizedStatus = interpretIciciResponseStatus(rawResponse);
    const gatewayPaymentIdRaw = rawResponse.txnID || rawResponse.paymentID || rawResponse.txnAuthID;

    return {
      normalizedStatus,
      responseCode: String(rawResponse.responseCode || ''),
      txnStatus: String(rawResponse.txnStatus || ''),
      txnResponseCode: String(rawResponse.txnResponseCode || ''),
      respDescription: String(rawResponse.txnRespDescription || rawResponse.respDescription || ''),
      gatewayPaymentId: gatewayPaymentIdRaw ? String(gatewayPaymentIdRaw) : null,
      rawResponse,
    };
  }

  async initiateRefund(params: {
    originalTxnNo: string;
    amount: number;
    college: CollegeGatewayConfig;
    refundTxnNo?: string;
  }): Promise<Record<string, unknown>> {
    const creds = resolveCollegeIciciCredentials(params.college);
    const merchantTxnNo = params.refundTxnNo || generateIciciTxnNo('RF');

    const requestFields: Record<string, unknown> = {
      ...(creds.aggregatorId ? { aggregatorID: creds.aggregatorId } : {}),
      amount: params.amount.toFixed(2),
      merchantId: creds.merchantId,
      merchantTxnNo,
      originalTxnNo: params.originalTxnNo,
      transactionType: 'REFUND',
    };

    const payload = {
      ...requestFields,
      secureHash: generateIciciSecureHash(requestFields, creds.secretKey),
    };

    return this.postCommandForm(creds.commandUrl, payload);
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined, collegeSecret?: string): boolean {
    if (signatureHeader) {
      const secret = collegeSecret || env.ICICI_WEBHOOK_SECRET;
      const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      const expectedBuf = Buffer.from(expected, 'utf8');
      const actualBuf = Buffer.from(signatureHeader, 'utf8');
      if (expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        return true;
      }
    }

    try {
      const parsed = JSON.parse(rawBody) as Record<string, unknown>;
      const secret = collegeSecret || env.ICICI_SECRET_KEY || (env.ICICI_ENV === 'uat' ? ICICI_UAT_DEFAULT_SECRET_KEY : '');
      if (!secret) return false;
      return verifyIciciSecureHash(parsed, secret);
    } catch {
      return false;
    }
  }
}

export function getPaymentGatewayAdapter(modeOverride?: 'mock' | 'icici'): PaymentGatewayAdapter {
  const mode = modeOverride || env.PAYMENT_GATEWAY_MODE;
  return mode === 'icici' ? new IciciGatewayAdapter() : new MockSandboxAdapter();
}
