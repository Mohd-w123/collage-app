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
  const subject = `Student Portal Access Link (${params.registrationNo}) - New Indian Campus`;
  const text = [
    'New Indian Group of Institutions - Official Student Portal',
    '',
    `Hello ${params.studentName} (${params.registrationNo}),`,
    '',
    'Your college office has generated your Student Portal password setup link (valid for 30 minutes):',
    params.resetUrl,
    '',
    'For assistance, contact the college office:',
    'Email: nipsnawalgarh@gmail.com | Helpline: +91 9982632828',
    '',
    'If you did not expect this email, you can ignore it.',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px; color: #0f172a; line-height: 1.55;">
      <p style="margin: 0 0 12px; font-weight: bold; color: #1e3a8a; font-size: 16px;">New Indian Group of Institutions · Student Portal</p>
      <p>Hello <strong>${escapeHtml(params.studentName)}</strong> (${escapeHtml(params.registrationNo)}),</p>
      <p>Your college office has generated a link to set or update your Student Mobile App login password. This link is valid for <strong>30 minutes</strong>:</p>
      <p style="margin: 18px 0; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; word-break: break-all;">
        <a href="${escapeHtml(params.resetUrl)}" style="color: #1e3a8a; font-weight: bold;">Set Student Portal Password</a><br />
        <span style="font-size: 12px; color: #475569;">${escapeHtml(params.resetUrl)}</span>
      </p>
      <p style="color: #64748b; font-size: 12px; margin: 16px 0 0;">
        New Indian Group of Institutions · Dundlod / Nawalgarh, Rajasthan<br />
        Support: nipsnawalgarh@gmail.com · +91 9982632828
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

export async function sendAdminPasswordResetEmail(params: {
  to: string;
  name: string;
  role: string;
  resetUrl: string;
}): Promise<void> {
  const subject = `Admin Portal Access Link (${params.to}) - New Indian Group of Institutions`;
  const text = [
    'New Indian Group of Institutions - Admin Control Panel',
    '',
    `Hello ${params.name} (${params.role}),`,
    '',
    'Use the link below to set or reset your Admin Portal password (valid for 30 minutes):',
    params.resetUrl,
    '',
    'If you did not request this, you can safely ignore this email.',
    'Support: nipsnawalgarh@gmail.com | +91 9982632828',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px; color: #0f172a; line-height: 1.55;">
      <p style="margin: 0 0 12px; font-weight: bold; color: #1e3a8a; font-size: 16px;">New Indian Group of Institutions · Admin Portal</p>
      <p>Hello <strong>${escapeHtml(params.name)}</strong> (${escapeHtml(params.role)}),</p>
      <p>Use the link below to set or update your Admin Portal login password. This link is valid for <strong>30 minutes</strong>:</p>
      <p style="margin: 18px 0; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; word-break: break-all;">
        <a href="${escapeHtml(params.resetUrl)}" style="color: #1e3a8a; font-weight: bold;">Set Admin / Staff Password</a><br />
        <span style="font-size: 12px; color: #475569;">${escapeHtml(params.resetUrl)}</span>
      </p>
      <p style="color: #64748b; font-size: 12px; margin: 16px 0 0;">
        New Indian Group of Institutions · Dundlod / Nawalgarh, Rajasthan<br />
        Support: nipsnawalgarh@gmail.com · +91 9982632828
      </p>
    </div>
  `;

  await deliverEmail({
    to: params.to,
    subject,
    text,
    html,
    devLog: `[DEV MAILER] Admin reset email to ${params.to}: ${params.resetUrl}`,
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
