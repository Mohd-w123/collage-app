import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('7d'),
  RESET_WEB_URL: z.string().url().default('http://localhost:5173/reset-password'),
  ADMIN_WEB_ORIGIN: z.string().default('http://localhost:5173'),
  UPLOAD_DIR: z.string().default('./storage/private-uploads'),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_SECRET_KEY: z.string().optional().default(''),
  SUPABASE_BUCKET: z.string().default('student-uploads'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('no-reply@newindiancolleges.edu.in'),
  PAYMENT_GATEWAY_MODE: z.enum(['mock', 'icici']).default('mock'),
  ICICI_ENV: z.enum(['uat', 'live']).default('uat'),
  ICICI_WEBHOOK_SECRET: z.string().default('dev-icici-webhook-secret'),
  ICICI_MERCHANT_ID: z.string().optional().default(''),
  ICICI_AGGREGATOR_ID: z.string().optional().default(''),
  ICICI_SECRET_KEY: z.string().optional().default(''),
  ICICI_APP_ID: z.string().optional().default(''),
  ICICI_PUBLIC_BASE_URL: z.string().optional().default(''),
  ICICI_MOBILE_DEEP_LINK: z.string().default('newindiancampus://payment-result'),
  ICICI_UAT_INITIATE_SALE_URL: z
    .string()
    .url()
    .default('https://pgpayuat.icici.bank.in/tsp/pg/api/v2/initiateSale'),
  ICICI_UAT_COMMAND_URL: z
    .string()
    .url()
    .default('https://pgpayuat.icici.bank.in/tsp/pg/api/command'),
  ICICI_LIVE_INITIATE_SALE_URL: z
    .string()
    .url()
    .default('https://pgpay.icicibank.com/pg/api/v2/initiateSale'),
  ICICI_LIVE_COMMAND_URL: z
    .string()
    .url()
    .default('https://pgpay.icicibank.com/pg/api/command'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  UPLOAD_DIR_ABS: path.resolve(process.cwd(), parsed.data.UPLOAD_DIR),
  USE_SUPABASE_STORAGE: Boolean(parsed.data.SUPABASE_URL.trim() && parsed.data.SUPABASE_SECRET_KEY.trim()),
};
