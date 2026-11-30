import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AdminRole, DocumentStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../app.js';
import { requireAdmin, requireStudent, resolveScopedCollegeId } from '../../middleware/auth.js';

export const adminDocumentsRouter = Router();
export const studentDocumentsRouter = Router();
export const sharedDocumentFileRouter = Router();

const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB

const uploadDoc = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES },
});

function detectMimeFromMagicBytes(buf: Buffer): { mime: 'application/pdf' | 'image/jpeg' | 'image/png'; ext: string } | null {
  if (buf.length < 4) return null;
  // PDF: %PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return { mime: 'application/pdf', ext: 'pdf' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  return null;
}

// ============================================================================
// STUDENT APP: CHECKLIST + UPLOAD / RE-UPLOAD
// ============================================================================

studentDocumentsRouter.get('/', requireStudent, async (req, res, next) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: req.student!.id },
      select: { id: true, collegeId: true, courseId: true },
    });
    if (!student) throw new AppError(404, 'Student not found');

    const [rules, uploads] = await Promise.all([
      prisma.courseDocumentRule.findMany({
        where: { collegeId: student.collegeId, courseId: student.courseId, isEnabled: true },
        include: { documentType: true },
        orderBy: [{ isMandatory: 'desc' }, { documentType: { name: 'asc' } }],
      }),
      prisma.studentDocument.findMany({
        where: { studentId: student.id },
      }),
    ]);

    const uploadMap = new Map(uploads.map((u) => [u.documentTypeId, u]));
    const checklist = rules.map((r) => {
      const up = uploadMap.get(r.documentTypeId);
      return {
        documentTypeId: r.documentTypeId,
        code: r.documentType.code,
        name: r.documentType.name,
        description: r.documentType.description,
        isMandatory: r.isMandatory,
        submission: up
          ? {
              id: up.id,
              status: up.status,
              originalName: up.originalName,
              mimeType: up.mimeType,
              adminRemarks: up.adminRemarks,
              uploadedAt: up.uploadedAt,
              reviewedAt: up.reviewedAt,
              hasFile: Boolean(up.fileKey),
            }
          : null,
      };
    });

    res.json({ checklist });
  } catch (err) {
    next(err);
  }
});

studentDocumentsRouter.post('/:documentTypeId/upload', requireStudent, uploadDoc.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, 'Please select a PDF, JPG, or PNG file');
    const detected = detectMimeFromMagicBytes(req.file.buffer);
    if (!detected) {
      throw new AppError(400, 'Unsupported file format. Only valid PDF, JPG, and PNG files are allowed.');
    }

    const student = await prisma.student.findUnique({
      where: { id: req.student!.id },
      include: { college: { select: { code: true } } },
    });
    if (!student) throw new AppError(404, 'Student not found');

    const rule = await prisma.courseDocumentRule.findUnique({
      where: {
        collegeId_courseId_documentTypeId: {
          collegeId: student.collegeId,
          courseId: student.courseId,
          documentTypeId: String(req.params.documentTypeId),
        },
      },
    });
    if (!rule || !rule.isEnabled) {
      throw new AppError(400, 'This document is not enabled for your course');
    }

    const existing = await prisma.studentDocument.findUnique({
      where: {
        studentId_documentTypeId: {
          studentId: student.id,
          documentTypeId: String(req.params.documentTypeId),
        },
      },
    });
    if (existing && existing.status === DocumentStatus.APPROVED) {
      throw new AppError(409, 'Approved documents cannot be overwritten');
    }

    const relDir = path.join('documents', student.college.code, student.id);
    const absDir = path.join(env.UPLOAD_DIR_ABS, relDir);
    fs.mkdirSync(absDir, { recursive: true });

    const fileName = `${crypto.randomUUID()}.${detected.ext}`;
    const fileKey = path.join(relDir, fileName);
    fs.writeFileSync(path.join(env.UPLOAD_DIR_ABS, fileKey), req.file.buffer);

    // Delete old file if re-uploading
    if (existing?.fileKey) {
      const oldPath = path.resolve(env.UPLOAD_DIR_ABS, existing.fileKey);
      if (oldPath.startsWith(env.UPLOAD_DIR_ABS) && fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }

    const saved = await prisma.studentDocument.upsert({
      where: {
        studentId_documentTypeId: {
          studentId: student.id,
          documentTypeId: String(req.params.documentTypeId),
        },
      },
      update: {
        fileKey,
        originalName: req.file.originalname,
        mimeType: detected.mime,
        fileSizeBytes: req.file.size,
        status: DocumentStatus.PENDING,
        adminRemarks: null,
        reviewedByAdminId: null,
        reviewedAt: null,
        uploadedAt: new Date(),
      },
      create: {
        studentId: student.id,
        documentTypeId: String(req.params.documentTypeId),
        fileKey,
        originalName: req.file.originalname,
        mimeType: detected.mime,
        fileSizeBytes: req.file.size,
        status: DocumentStatus.PENDING,
      },
      include: { documentType: true },
    });

    res.status(201).json({ document: saved });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// ADMIN PANEL: VERIFICATION QUEUE & APPROVE / REJECT
// ============================================================================

adminDocumentsRouter.get('/queue', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeId(req, req.query.collegeId as string | undefined);
    const status = req.query.status as DocumentStatus | undefined;
    const courseId = req.query.courseId as string | undefined;

    const documents = await prisma.studentDocument.findMany({
      where: {
        ...(status ? { status } : {}),
        student: {
          ...(scopedCollegeId ? { collegeId: scopedCollegeId } : {}),
          ...(courseId ? { courseId } : {}),
        },
      },
      include: {
        documentType: true,
        student: {
          select: {
            id: true,
            registrationNo: true,
            studentName: true,
            college: { select: { id: true, code: true, name: true } },
            course: { select: { id: true, name: true, admissionType: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

const verifyDocSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  adminRemarks: z.string().optional(),
});

adminDocumentsRouter.patch('/:id/verify', requireAdmin, async (req, res, next) => {
  try {
    const body = verifyDocSchema.parse(req.body);
    if (body.status === 'REJECTED' && !body.adminRemarks?.trim()) {
      throw new AppError(400, 'Rejection remarks are required when rejecting a document');
    }

    const doc = await prisma.studentDocument.findUnique({
      where: { id: String(req.params.id) },
      include: { student: { select: { collegeId: true } } },
    });
    if (!doc) throw new AppError(404, 'Student document not found');
    resolveScopedCollegeId(req, doc.student.collegeId);

    const updated = await prisma.studentDocument.update({
      where: { id: doc.id },
      data: {
        status: body.status,
        adminRemarks: body.adminRemarks?.trim() || null,
        reviewedByAdminId: req.admin!.id,
        reviewedAt: new Date(),
      },
      include: { documentType: true },
    });

    res.json({ document: updated });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// AUTHENTICATED PRIVATE FILE STREAM (STUDENT OWN DOC OR SCOPED ADMIN)
// ============================================================================
import jwt from 'jsonwebtoken';

sharedDocumentFileRouter.get('/:id/file', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const queryToken = req.query.token as string | undefined;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : queryToken;
    if (!token) throw new AppError(401, 'Authentication token required');

    const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string; actor: string; role?: AdminRole; collegeId?: string | null };

    const doc = await prisma.studentDocument.findUnique({
      where: { id: String(req.params.id) },
      include: { student: { select: { id: true, collegeId: true } } },
    });
    if (!doc || !doc.fileKey) throw new AppError(404, 'Document file not found');

    if (decoded.actor === 'STUDENT') {
      if (doc.studentId !== decoded.sub) {
        throw new AppError(403, 'Access denied to another student document');
      }
    } else if (decoded.actor === 'ADMIN') {
      const admin = await prisma.adminUser.findUnique({ where: { id: decoded.sub } });
      if (!admin || !admin.isActive) throw new AppError(401, 'Invalid admin');
      if (admin.role === AdminRole.COLLEGE_STAFF && admin.collegeId !== doc.student.collegeId) {
        throw new AppError(403, 'Access denied for this college document');
      }
    } else {
      throw new AppError(403, 'Unauthorized actor');
    }

    const absPath = path.resolve(env.UPLOAD_DIR_ABS, doc.fileKey);
    if (!absPath.startsWith(env.UPLOAD_DIR_ABS) || !fs.existsSync(absPath)) {
      throw new AppError(404, 'Stored file missing on disk');
    }

    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${doc.originalName || 'document'}"`);
    fs.createReadStream(absPath).pipe(res);
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, 'Invalid file access token'));
  }
});
