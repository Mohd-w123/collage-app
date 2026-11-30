import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER
        ? {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          }
        : undefined,
    })
  : null;

export async function sendPasswordResetEmail(params: {
  to: string;
  studentName: string;
  registrationNo: string;
  resetUrl: string;
}): Promise<void> {
  const subject = 'Reset Your College Student Portal Password';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <h2 style="color: #1e3a8a; margin-top: 0;">Student Portal Password Reset</h2>
      <p>Hello <strong>${params.studentName}</strong> (${params.registrationNo}),</p>
      <p>Click the button below to set or reset your Student Mobile App password. This link expires in <strong>30 minutes</strong>.</p>
      <p style="margin: 24px 0;">
        <a href="${params.resetUrl}" style="background: #1e3a8a; color: #ffffff; padding: 12px 22px; text-decoration: none; border-radius: 8px; font-weight: bold;">
          Set / Reset Password
        </a>
      </p>
      <p style="color: #64748b; font-size: 12px;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `;

  if (!transporter) {
    if (env.NODE_ENV !== 'test') {
      console.log(`[DEV MAILER] Password reset email to ${params.to} (${params.registrationNo}): ${params.resetUrl}`);
    }
    return;
  }

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: params.to,
    subject,
    html,
  });
}
