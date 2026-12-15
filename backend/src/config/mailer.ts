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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function deliverEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  devLog: string;
}): Promise<boolean> {
  if (!transporter) {
    if (env.NODE_ENV !== 'test') {
      console.log(params.devLog);
    }
    return false;
  }

  await transporter.sendMail({
    from: env.SMTP_FROM,
    ...(env.SMTP_USER ? { replyTo: env.SMTP_USER } : {}),
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  });
  return true;
}

export async function sendPasswordResetEmail(params: {
  to: string;
  studentName: string;
  registrationNo: string;
  resetUrl: string;
}): Promise<void> {
  const subject = 'New Indian Campus - Set or Reset Student Password';
  const text = [
    'New Indian Group of Institutions - Student Portal',
    '',
    `Hello ${params.studentName} (${params.registrationNo}),`,
    '',
    'Use the link below to set or reset your Student Mobile App password (valid for 30 minutes):',
    params.resetUrl,
    '',
    'If you did not request this, please ignore this email or contact your college office.',
    'Support: nipsnawalgarh@gmail.com | +91 9982632828',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; color: #0f172a;">
      <h2 style="color: #1e3a8a; margin-top: 0;">Student Portal Password Reset</h2>
      <p>Hello <strong>${escapeHtml(params.studentName)}</strong> (${escapeHtml(params.registrationNo)}),</p>
      <p>Click the button below to set or reset your Student Mobile App password. This link expires in <strong>30 minutes</strong>.</p>
      <p style="margin: 24px 0;">
        <a href="${escapeHtml(params.resetUrl)}" style="background: #1e3a8a; color: #ffffff; padding: 12px 22px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
          Set / Reset Password
        </a>
      </p>
      <p style="color: #475569; font-size: 12px; word-break: break-all;">
        If the button does not work, open this link in your browser:<br />
        <a href="${escapeHtml(params.resetUrl)}" style="color: #1e3a8a;">${escapeHtml(params.resetUrl)}</a>
      </p>
      <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 18px 0;" />
      <p style="color: #64748b; font-size: 12px; margin: 0;">
        New Indian Group of Institutions · Rajasthan<br />
        If you did not request this password reset, you can safely ignore this email.
      </p>
    </div>
  `;

  await deliverEmail({
    to: params.to,
    subject,
    text,
    html,
    devLog: `[DEV MAILER] Password reset email to ${params.to} (${params.registrationNo}): ${params.resetUrl}`,
  });
}

export async function sendStudentStatusNotificationEmail(params: {
  to: string;
  studentName: string;
  registrationNo: string;
  collegeName: string;
  status: 'DROPOUT' | 'INACTIVE' | 'ACTIVE';
  reason?: string | null;
}): Promise<boolean> {
  const statusLabel =
    params.status === 'DROPOUT'
      ? 'Marked as Dropout'
      : params.status === 'INACTIVE'
        ? 'Account Deactivated'
        : 'Account Reactivated';

  const subject = `Student Portal Notice: ${statusLabel} (${params.registrationNo})`;
  const safeReason = params.reason?.trim() ? escapeHtml(params.reason.trim()) : null;
  const headingColor = params.status === 'ACTIVE' ? '#047857' : '#be123c';

  const bodyCopy =
    params.status === 'ACTIVE'
      ? `<p>Your student portal account for <strong>${escapeHtml(params.collegeName)}</strong> has been reactivated. You can now sign in to the Student Mobile App.</p>`
      : `<p>Your student portal account at <strong>${escapeHtml(params.collegeName)}</strong> has been updated to <strong>${params.status === 'DROPOUT' ? 'Dropout' : 'Inactive'}</strong>, and portal access is now disabled.</p>`;

  const reasonBlock = safeReason
    ? `<div style="margin: 16px 0; padding: 12px 14px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px;">
         <div style="font-size: 12px; color: #9f1239; font-weight: bold; margin-bottom: 4px;">Reason</div>
         <div style="color: #1e293b;">${safeReason}</div>
       </div>`
    : '';

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <h2 style="color: ${headingColor}; margin-top: 0;">${statusLabel}</h2>
      <p>Hello <strong>${escapeHtml(params.studentName)}</strong> (${escapeHtml(params.registrationNo)}),</p>
      ${bodyCopy}
      ${reasonBlock}
      <p style="color: #64748b; font-size: 12px;">If you believe this was recorded in error or need assistance, please contact your college administration office.</p>
    </div>
  `;

  const text = [
    `New Indian Group of Institutions - ${statusLabel}`,
    '',
    `Hello ${params.studentName} (${params.registrationNo}),`,
    '',
    params.status === 'ACTIVE'
      ? `Your student portal account for ${params.collegeName} has been reactivated. You can now sign in to the Student Mobile App.`
      : `Your student portal account at ${params.collegeName} has been updated to ${params.status === 'DROPOUT' ? 'Dropout' : 'Inactive'}, and portal access is now disabled.`,
    ...(params.reason?.trim() ? ['', `Reason: ${params.reason.trim()}`] : []),
    '',
    'If you believe this was recorded in error or need assistance, please contact your college administration office.',
  ].join('\n');

  return deliverEmail({
    to: params.to,
    subject,
    text,
    html,
    devLog: `[DEV MAILER] Status notification (${params.status}) to ${params.to} (${params.registrationNo}) | Reason: ${params.reason || 'N/A'}`,
  });
}
