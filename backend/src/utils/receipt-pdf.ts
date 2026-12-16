import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { saveStoredFile } from './storage.js';

const LOGO_CANDIDATES = [
  path.resolve(__dirname, '../../assets/logo.png'),
  path.resolve(process.cwd(), 'assets/logo.png'),
  path.resolve(process.cwd(), 'backend/assets/logo.png'),
];
const RECEIPT_LOGO_PATH = LOGO_CANDIDATES.find((p) => fs.existsSync(p));

export interface GenerateReceiptPdfParams {
  receiptNo: string;
  collegeCode: string;
  collegeName: string;
  collegeCity: string;
  studentName: string;
  registrationNo: string;
  courseName: string;
  sessionName: string;
  amount: number;
  paymentMode: string;
  gatewayPaymentId?: string | null;
  collectedBy?: string | null;
  issuedAt: Date;
}

export async function renderReceiptPdfBuffer(params: GenerateReceiptPdfParams): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header banner
    doc.rect(50, 45, 495, 70).fill('#1e3a8a');
    if (RECEIPT_LOGO_PATH) {
      doc.circle(86, 80, 24).fill('#ffffff');
      doc.image(RECEIPT_LOGO_PATH, 64, 58, { fit: [44, 44], align: 'center', valign: 'center' });
      doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold').text(params.collegeName, 120, 58, { width: 415 });
      doc.fontSize(10).font('Helvetica').text(`${params.collegeCity} | Official Fee Payment Receipt`, 120, 84, { width: 415 });
    } else {
      doc.fillColor('#ffffff').fontSize(17).font('Helvetica-Bold').text(params.collegeName, 65, 60);
      doc.fontSize(10).font('Helvetica').text(`${params.collegeCity} | Official Fee Payment Receipt`, 65, 84);
    }

    doc.fillColor('#0f172a').moveDown(3);
    const topY = 135;

    doc.fontSize(11).font('Helvetica-Bold').text(`Receipt No: ${params.receiptNo}`, 50, topY);
    doc.font('Helvetica').text(`Date: ${params.issuedAt.toLocaleDateString('en-IN')}`, 380, topY);

    doc.moveTo(50, topY + 22).lineTo(545, topY + 22).stroke('#cbd5e1');

    const rows: Array<[string, string]> = [
      ['Student Name', params.studentName],
      ['Registration No', params.registrationNo],
      ['Course / Trade', params.courseName],
      ['Academic Session', params.sessionName],
      ['Payment Mode', params.paymentMode],
      ['Transaction Reference', params.gatewayPaymentId || 'College Office Counter'],
      ...(params.collectedBy ? [['Collected By', params.collectedBy] as [string, string]] : []),
      ['Amount Paid', `INR ${params.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
    ];

    let y = topY + 40;
    for (const [label, value] of rows) {
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#475569').text(label, 55, y, { width: 160 });
      doc.fontSize(11).font('Helvetica').fillColor('#0f172a').text(value, 225, y, { width: 310 });
      y += 26;
      doc.moveTo(50, y - 8).lineTo(545, y - 8).stroke('#f1f5f9');
    }

    doc.moveTo(50, y + 12).lineTo(545, y + 12).stroke('#cbd5e1');
    doc.fontSize(9).fillColor('#64748b').text(
      'This is a system-generated official fee receipt. Non-receipted internal charges are excluded.',
      50,
      y + 26,
      { align: 'center', width: 495 },
    );

    doc.end();
  });
}

export async function generateReceiptPdf(params: GenerateReceiptPdfParams): Promise<string> {
  const fileKey = `receipts/${params.collegeCode}/${params.receiptNo}.pdf`;
  const pdfBuffer = await renderReceiptPdfBuffer(params);
  await saveStoredFile(fileKey, pdfBuffer, 'application/pdf');
  return fileKey;
}
