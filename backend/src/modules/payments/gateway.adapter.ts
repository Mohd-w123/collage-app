import crypto from 'node:crypto';
import { env } from '../../config/env.js';

export interface CollegeGatewayConfig {
  collegeId: string;
  collegeCode: string;
  collegeName: string;
  iciciMerchantId: string | null;
  iciciBankAccountLabel: string | null;
  iciciConfigJson: unknown;
}

export interface CreateGatewayOrderInput {
  orderId: string;
  amount: number;
  studentRegistrationNo: string;
  studentEmail: string;
  studentMobile: string;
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

export interface PaymentGatewayAdapter {
  createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined, collegeSecret?: string): boolean;
}

class MockSandboxAdapter implements PaymentGatewayAdapter {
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
    return signatureHeader === expected;
  }
}

/**
 * Config-driven ICICI Payment Gateway Adapter.
 * Ready to plug in live ICICI Eazypay / Merchant API credentials per College (6 bank accounts).
 */
class IciciGatewayAdapter implements PaymentGatewayAdapter {
  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    const merchantId = input.college.iciciMerchantId;
    if (!merchantId) {
      throw new Error(`ICICI Merchant ID not configured for college ${input.college.collegeCode}`);
    }
    const gatewayOrderId = `ICICI_${input.college.collegeCode}_${Date.now()}_${crypto.randomInt(1000, 9999)}`;
    // When ICICI API credentials & endpoint spec are supplied, encrypt/sign request payload here
    return {
      provider: 'ICICI',
      gatewayOrderId,
      settlementTarget: input.college.iciciBankAccountLabel || merchantId,
      checkoutUrl: `https://eazypay.icicibank.com/EazyPG?merchantid=${encodeURIComponent(
        merchantId,
      )}&reference=${encodeURIComponent(gatewayOrderId)}&amount=${input.amount.toFixed(2)}`,
      upiIntentUri: null,
      payload: {
        merchantId,
        referenceNo: gatewayOrderId,
        amount: input.amount.toFixed(2),
        subMerchantAccount: input.college.iciciBankAccountLabel,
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

export function getPaymentGatewayAdapter(): PaymentGatewayAdapter {
  return env.PAYMENT_GATEWAY_MODE === 'icici' ? new IciciGatewayAdapter() : new MockSandboxAdapter();
}
