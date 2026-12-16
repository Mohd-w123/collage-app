import crypto from 'node:crypto';
import { NextFunction, Request, Response, Router } from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { z } from 'zod';
import { AdminRole, DocumentStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../app.js';
import {
  extractAdminCollegeIds,
  requireAdmin,
  requireStudent,
  resolveScopedCollegeFilter,
  resolveScopedCollegeId,
} from '../../middleware/auth.js';
import { deleteStoredFile, readStoredFile, saveStoredFile } from '../../utils/storage.js';

export const adminDocumentsRouter = Router();
export const studentDocumentsRouter = Router();
export const sharedDocumentFileRouter = Router();

const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB

const uploadDoc = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES },
});

function handleSingleFileUpload(req: Request, res: Response, next: NextFunction) {
  uploadDoc.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(400, 'File exceeds maximum 3 MB upload limit'));
      }
      return next(new AppError(400, err.message));
    }
    if (err) return next(err);
    next();
  });
}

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

async function buildStudentDocumentChecklist(student: { id: string; collegeId: string; courseId: string }) {
  const [rules, uploads] = await Promise.all([
    prisma.courseDocumentRule.findMany({
      where: { collegeId: student.collegeId, courseId: student.courseId, isEnabled: true },
      include: { documentType: true },
      orderBy: [{ isMandatory: 'desc' }, { documentType: { name: 'asc' } }],
    }),
    prisma.studentDocument.findMany({
      where: { studentId: student.id },
      include: { documentType: true },
    }),
  ]);

  const uploadMap = new Map(uploads.map((u) => [u.documentTypeId, u]));
  const checklist = rules.map((r) => {
    const up = uploadMap.get(r.documentTypeId);
    if (up) uploadMap.delete(r.documentTypeId);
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
            fileSizeBytes: up.fileSizeBytes,
            adminRemarks: up.adminRemarks,
            uploadedAt: up.uploadedAt,
            reviewedAt: up.reviewedAt,
            hasFile: Boolean(up.fileKey),
          }
        : null,
    };
  });

  // Include any previously uploaded docs whose rule was later disabled so admins can still inspect/delete them
  for (const extra of uploadMap.values()) {
    checklist.push({
      documentTypeId: extra.documentTypeId,
      code: extra.documentType.code,
      name: extra.documentType.name,
      description: extra.documentType.description,
      isMandatory: false,
      submission: {
        id: extra.id,
        status: extra.status,
        originalName: extra.originalName,
        mimeType: extra.mimeType,
        fileSizeBytes: extra.fileSizeBytes,
        adminRemarks: extra.adminRemarks,
        uploadedAt: extra.uploadedAt,
        reviewedAt: extra.reviewedAt,
        hasFile: Boolean(extra.fileKey),
      },
    });
  }

  return checklist;
}

async function saveStudentDocumentUpload(params: {
  student: { id: string; collegeId: string; courseId: string; college: { code: string } };
  documentTypeId: string;
  file: Express.Multer.File;
  status: DocumentStatus;
  adminRemarks: string | null;
  reviewedByAdminId: string | null;
  reviewedAt: Date | null;
  existing: { id: string; fileKey: string | null } | null;
}) {
  const detected = detectMimeFromMagicBytes(params.file.buffer);
  if (!detected) {
    throw new AppError(400, 'Unsupported file format. Only valid PDF, JPG, and PNG files are allowed.');
  }

  const fileName = `${crypto.randomUUID()}.${detected.ext}`;
  const fileKey = `documents/${params.student.college.code}/${params.student.id}/${fileName}`;
  await saveStoredFile(fileKey, params.file.buffer, detected.mime);

  if (params.existing?.fileKey) {
    await deleteStoredFile(params.existing.fileKey);
  }

  return prisma.studentDocument.upsert({
    where: {
      studentId_documentTypeId: {
        studentId: params.student.id,
        documentTypeId: params.documentTypeId,
      },
    },
    update: {
      fileKey,
      originalName: params.file.originalname,
      mimeType: detected.mime,
      fileSizeBytes: params.file.size,
      status: params.status,
      adminRemarks: params.adminRemarks,
      reviewedByAdminId: params.reviewedByAdminId,
      reviewedAt: params.reviewedAt,
      uploadedAt: new Date(),
    },
    create: {
      studentId: params.student.id,
      documentTypeId: params.documentTypeId,
      fileKey,
      originalName: params.file.originalname,
      mimeType: detected.mime,
      fileSizeBytes: params.file.size,
      status: params.status,
      adminRemarks: params.adminRemarks,
      reviewedByAdminId: params.reviewedByAdminId,
      reviewedAt: params.reviewedAt,
    },
    include: { documentType: true },
  });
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

    const checklist = await buildStudentDocumentChecklist(student);
    res.json({ checklist });
  } catch (err) {
    next(err);
  }
});

studentDocumentsRouter.post('/:documentTypeId/upload', requireStudent, handleSingleFileUpload, async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, 'Please select a PDF, JPG, or PNG file');

    const student = await prisma.student.findUnique({
      where: { id: req.student!.id },
      include: { college: { select: { code: true } } },
    });
    if (!student) throw new AppError(404, 'Student not found');

    const documentTypeId = String(req.params.documentTypeId);
    const rule = await prisma.courseDocumentRule.findUnique({
      where: {
        collegeId_courseId_documentTypeId: {
          collegeId: student.collegeId,
          courseId: student.courseId,
          documentTypeId,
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
          documentTypeId,
        },
      },
    });
    if (existing && existing.status === DocumentStatus.APPROVED) {
      throw new AppError(409, 'Approved documents cannot be overwritten');
    }

    const saved = await saveStudentDocumentUpload({
      student,
      documentTypeId,
      file: req.file,
      status: DocumentStatus.PENDING,
      adminRemarks: null,
      reviewedByAdminId: null,
      reviewedAt: null,
      existing,
    });

    res.status(201).json({ document: saved });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// ADMIN PANEL: VERIFICATION QUEUE, STUDENT CHECKLIST UPLOAD / EDIT / DELETE
// ============================================================================

adminDocumentsRouter.get('/queue', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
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

adminDocumentsRouter.get('/student/:studentId', requireAdmin, async (req, res, next) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: String(req.params.studentId) },
      select: { id: true, collegeId: true, courseId: true },
    });
    if (!student) throw new AppError(404, 'Student not found');
    resolveScopedCollegeId(req, student.collegeId);

    const checklist = await buildStudentDocumentChecklist(student);
    res.json({ checklist });
  } catch (err) {
    next(err);
  }
});

adminDocumentsRouter.post(
  '/student/:studentId/:documentTypeId/upload',
  requireAdmin,
  handleSingleFileUpload,
  async (req, res, next) => {
    try {
      if (!req.file) throw new AppError(400, 'Please select a PDF, JPG, or PNG file');

      const studentId = String(req.params.studentId);
      const documentTypeId = String(req.params.documentTypeId);
      const student = await prisma.student.findUnique({
        where: { id: studentId },
        include: { college: { select: { code: true } } },
      });
      if (!student) throw new AppError(404, 'Student not found');
      resolveScopedCollegeId(req, student.collegeId);

      const docType = await prisma.documentType.findUnique({ where: { id: documentTypeId } });
      if (!docType) throw new AppError(404, 'Document type not found');

      const body = z
        .object({
          status: z.enum(['APPROVED', 'PENDING']).default('APPROVED'),
          adminRemarks: z.string().optional(),
        })
        .parse(req.body ?? {});

      const existing = await prisma.studentDocument.findUnique({
        where: { studentId_documentTypeId: { studentId, documentTypeId } },
      });

      const targetStatus = body.status === 'PENDING' ? DocumentStatus.PENDING : DocumentStatus.APPROVED;
      const saved = await saveStudentDocumentUpload({
        student,
        documentTypeId,
        file: req.file,
        status: targetStatus,
        adminRemarks: body.adminRemarks?.trim() || null,
        reviewedByAdminId: targetStatus === DocumentStatus.APPROVED ? req.admin!.id : null,
        reviewedAt: targetStatus === DocumentStatus.APPROVED ? new Date() : null,
        existing,
      });

      res.status(201).json({ document: saved });
    } catch (err) {
      next(err);
    }
  },
);

const verifyDocSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'PENDING']),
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
        reviewedByAdminId: body.status === 'PENDING' ? null : req.admin!.id,
        reviewedAt: body.status === 'PENDING' ? null : new Date(),
      },
      include: { documentType: true },
    });

    res.json({ document: updated });
  } catch (err) {
    next(err);
  }
});

adminDocumentsRouter.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const doc = await prisma.studentDocument.findUnique({
      where: { id: String(req.params.id) },
      include: { student: { select: { collegeId: true } } },
    });
    if (!doc) throw new AppError(404, 'Student document not found');
    resolveScopedCollegeId(req, doc.student.collegeId);

    if (doc.fileKey) {
      await deleteStoredFile(doc.fileKey);
    }
    await prisma.studentDocument.delete({ where: { id: doc.id } });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// AUTHENTICATED PRIVATE FILE STREAM (STUDENT OWN DOC OR SCOPED ADMIN)
// ============================================================================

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
      const admin = await prisma.adminUser.findUnique({
        where: { id: decoded.sub },
        include: { colleges: { select: { collegeId: true } } },
      });
      if (!admin || !admin.isActive) throw new AppError(401, 'Invalid admin');
      const allowedIds = extractAdminCollegeIds(admin);
      if (admin.role === AdminRole.COLLEGE_STAFF && !allowedIds.includes(doc.student.collegeId)) {
        throw new AppError(403, 'Access denied for this college document');
      }
    } else {
      throw new AppError(403, 'Unauthorized actor');
    }

    const fileBuffer = await readStoredFile(doc.fileKey);
    if (!fileBuffer) {
      throw new AppError(404, 'Stored file not found');
    }

    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${doc.originalName || 'document'}"`);
    res.send(fileBuffer);
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, 'Invalid token'));
  }
});
