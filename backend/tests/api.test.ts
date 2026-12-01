import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getPaymentGatewayAdapter } from '../src/modules/payments/gateway.adapter.js';
import { formatInactiveStudentMessage } from '../src/middleware/auth.js';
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
  });

  it('rejects ICICI webhook calls without a valid signature', async () => {
    const res = await request(app)
      .post('/api/payments/icici/webhook')
      .send({ gatewayOrderId: 'ORD_1', gatewayPaymentId: 'PAY_1', status: 'SUCCESS' });
    expect(res.status).toBe(401);
  });

  it('creates college-routed gateway order and verifies HMAC signature', async () => {
    const adapter = getPaymentGatewayAdapter();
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

  it('requires orderId for dummy ICICI sandbox checkout page', async () => {
    const res = await request(app).get('/api/payments/dummy-icici/checkout');
    expect(res.status).toBe(400);
  });

  it('formats dropout and inactive messages with reason for student notification', () => {
    expect(formatInactiveStudentMessage('DROPOUT', 'Moved to another city')).toContain('Dropout');
    expect(formatInactiveStudentMessage('DROPOUT', 'Moved to another city')).toContain('Moved to another city');
    expect(formatInactiveStudentMessage('INACTIVE', 'Pending verification')).toContain('deactivated');
    expect(formatInactiveStudentMessage('INACTIVE', 'Pending verification')).toContain('Pending verification');
  });
});
