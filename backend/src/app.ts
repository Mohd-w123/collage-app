import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import { ensureLocalUploadDir } from './utils/storage.js';
import { adminAuthRouter, studentAuthRouter } from './modules/auth/auth.routes.js';
import { adminMastersRouter, studentMastersRouter } from './modules/masters/masters.routes.js';
import { enquiriesRouter } from './modules/enquiries/enquiries.routes.js';
import { adminStudentsRouter } from './modules/students/students.routes.js';
import { adminReferralsRouter, studentReferralsRouter } from './modules/referrals/referrals.routes.js';
import { excelRouter } from './modules/excel/excel.routes.js';
import {
  adminDocumentsRouter,
  sharedDocumentFileRouter,
  studentDocumentsRouter,
} from './modules/documents/documents.routes.js';
import { adminFeesRouter, studentFeesRouter } from './modules/fees/fees.routes.js';
import {
  paymentsWebhookRouter,
  sharedReceiptsRouter,
  studentPaymentsRouter,
} from './modules/payments/payments.routes.js';
import { adminReportsRouter, studentDashboardRouter } from './modules/reports/reports.routes.js';
import { publicRouter } from './modules/public/public.routes.js';

ensureLocalUploadDir();

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.ADMIN_WEB_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'collage-app-backend', gatewayMode: env.PAYMENT_GATEWAY_MODE });
  });

  // Public Informative Website APIs
  app.use('/api/public', publicRouter);

  // Admin Panel APIs
  app.use('/api/admin/auth', adminAuthRouter);
  app.use('/api/admin/masters', adminMastersRouter);
  app.use('/api/admin/enquiries', enquiriesRouter);
  app.use('/api/admin/students', adminStudentsRouter);
  app.use('/api/admin/referrals', adminReferralsRouter);
  app.use('/api/admin/excel', excelRouter);
  app.use('/api/admin/documents', adminDocumentsRouter);
  app.use('/api/admin/fees', adminFeesRouter);
  app.use('/api/admin/reports', adminReportsRouter);

  // Student Mobile App APIs (No self-registration)
  app.use('/api/student/auth', studentAuthRouter);
  app.use('/api/student/dashboard', studentDashboardRouter);
  app.use('/api/student/masters', studentMastersRouter);
  app.use('/api/student/documents', studentDocumentsRouter);
  app.use('/api/student/fees', studentFeesRouter);
  app.use('/api/student/referrals', studentReferralsRouter);
  app.use('/api/student/payments', studentPaymentsRouter);

  // Shared Authenticated Files, Receipts & Gateway Webhooks
  app.use('/api/documents', sharedDocumentFileRouter);
  app.use('/api/receipts', sharedReceiptsRouter);
  app.use('/api/payments', paymentsWebhookRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({ error: err.message, details: err.details });
      return;
    }
    if (err instanceof ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.flatten().fieldErrors });
      return;
    }
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'P2002') {
      res.status(409).json({ error: 'Duplicate unique record already exists' });
      return;
    }
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
