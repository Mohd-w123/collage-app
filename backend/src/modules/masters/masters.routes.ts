import { Router } from 'express';
import { z } from 'zod';
import { AdmissionType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../app.js';
import {
  requireAdmin,
  requireStudent,
  requireSuperAdmin,
  resolveScopedCollegeFilter,
  resolveScopedCollegeId,
} from '../../middleware/auth.js';
import { toNum } from '../../utils/decimal.js';

export const adminMastersRouter = Router();
export const studentMastersRouter = Router();

// ============================================================================
// COLLEGES & 6 BANK SETTLEMENT CONFIGS
// ============================================================================

adminMastersRouter.get('/colleges', requireAdmin, async (req, res, next) => {
  try {
    const scopedId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const colleges = await prisma.college.findMany({
      where: scopedId ? { id: scopedId } : undefined,
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { students: true, courses: true } },
      },
    });
    res.json({ colleges });
  } catch (err) {
    next(err);
  }
});

const updateCollegeBankSchema = z.object({
  iciciMerchantId: z.string().min(2).optional(),
  iciciBankAccountLabel: z.string().min(2).optional(),
  receiptPrefix: z.string().min(2).max(10).optional(),
  iciciConfigJson: z.record(z.unknown()).optional(),
});

adminMastersRouter.patch('/colleges/:id', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const body = updateCollegeBankSchema.parse(req.body);
    const updated = await prisma.college.update({
      where: { id: String(req.params.id) },
      data: {
        iciciMerchantId: body.iciciMerchantId,
        iciciBankAccountLabel: body.iciciBankAccountLabel,
        receiptPrefix: body.receiptPrefix,
        iciciConfigJson: body.iciciConfigJson as any,
      },
    });
    res.json({ college: updated });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// ACADEMIC SESSIONS
// ============================================================================

adminMastersRouter.get('/sessions', requireAdmin, async (_req, res, next) => {
  try {
    const sessions = await prisma.academicSession.findMany({ orderBy: { name: 'desc' } });
    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

adminMastersRouter.post('/sessions', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const { name } = z.object({ name: z.string().min(4) }).parse(req.body);
    const session = await prisma.academicSession.create({ data: { name: name.trim() } });
    res.status(201).json({ session });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// COURSES & BATCHES
// ============================================================================

adminMastersRouter.get('/courses', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const courses = await prisma.course.findMany({
      where: scopedCollegeId ? { collegeId: scopedCollegeId } : undefined,
      orderBy: [{ college: { name: 'asc' } }, { name: 'asc' }],
      include: {
        college: { select: { id: true, code: true, name: true } },
        feeStructures: {
          include: {
            session: { select: { id: true, name: true } },
            feeHeads: true,
          },
        },
      },
    });
    res.json({
      courses: courses.map((c) => ({
        ...c,
        feeStructures: c.feeStructures.map((fs) => ({
          ...fs,
          feeHeads: fs.feeHeads.map((fh) => ({ ...fh, amount: toNum(fh.amount) })),
        })),
      })),
    });
  } catch (err) {
    next(err);
  }
});

const createCourseSchema = z.object({
  collegeId: z.string().min(1),
  name: z.string().min(2),
  code: z.string().min(2),
  admissionType: z.nativeEnum(AdmissionType),
  durationYears: z.coerce.number().int().min(1).max(6),
});

adminMastersRouter.post('/courses', requireAdmin, async (req, res, next) => {
  try {
    const body = createCourseSchema.parse(req.body);
    resolveScopedCollegeId(req, body.collegeId);
    const course = await prisma.course.create({
      data: {
        collegeId: body.collegeId,
        name: body.name.trim(),
        code: body.code.trim().toUpperCase(),
        admissionType: body.admissionType,
        durationYears: body.durationYears,
      },
    });
    res.status(201).json({ course });
  } catch (err) {
    next(err);
  }
});

const updateCourseSchema = z.object({
  name: z.string().min(2).optional(),
  code: z.string().min(2).optional(),
  admissionType: z.nativeEnum(AdmissionType).optional(),
  durationYears: z.coerce.number().int().min(1).max(6).optional(),
  isActive: z.boolean().optional(),
});

adminMastersRouter.patch('/courses/:id', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = updateCourseSchema.parse(req.body);
    const existing = await prisma.course.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Course not found');

    const updated = await prisma.course.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.code !== undefined ? { code: body.code.trim().toUpperCase() } : {}),
        ...(body.admissionType !== undefined ? { admissionType: body.admissionType } : {}),
        ...(body.durationYears !== undefined ? { durationYears: body.durationYears } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
    });
    res.json({ course: updated });
  } catch (err) {
    next(err);
  }
});

adminMastersRouter.delete('/courses/:id', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.course.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Course not found');

    const [studentCount, enquiryCount] = await Promise.all([
      prisma.student.count({ where: { courseId: id } }),
      prisma.enquiry.count({ where: { courseId: id } }),
    ]);
    if (studentCount > 0 || enquiryCount > 0) {
      throw new AppError(
        409,
        `Cannot delete course "${existing.name}" because it has ${studentCount} student(s) and ${enquiryCount} enquiry(ies). You can mark it inactive via Edit instead.`,
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.courseDocumentRule.deleteMany({ where: { courseId: id } });
      await tx.feeStructure.deleteMany({ where: { courseId: id } });
      await tx.course.delete({ where: { id } });
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// FEE STRUCTURES & CUSTOM FEE HEADS (RECEIPTED vs ADMIN-ONLY)
// ============================================================================

adminMastersRouter.get('/fee-structures', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const courseId = req.query.courseId as string | undefined;
    const sessionId = req.query.sessionId as string | undefined;

    const structures = await prisma.feeStructure.findMany({
      where: {
        ...(scopedCollegeId ? { collegeId: scopedCollegeId } : {}),
        ...(courseId ? { courseId } : {}),
        ...(sessionId ? { sessionId } : {}),
      },
      include: {
        college: { select: { id: true, code: true, name: true } },
        course: { select: { id: true, name: true, admissionType: true, durationYears: true } },
        session: { select: { id: true, name: true } },
        feeHeads: { orderBy: { createdAt: 'asc' } },
      },
    });

    res.json({
      feeStructures: structures.map((s) => ({
        ...s,
        feeHeads: s.feeHeads.map((h) => ({ ...h, amount: toNum(h.amount) })),
      })),
    });
  } catch (err) {
    next(err);
  }
});

const feeHeadInputSchema = z.object({
  name: z.string().min(2),
  amount: z.coerce.number().min(0),
  isReceipted: z.boolean().default(true),
  isStudentVisible: z.boolean().default(true),
  isDefaultOnAdmission: z.boolean().default(true),
});

const upsertFeeStructureSchema = z.object({
  collegeId: z.string().min(1),
  courseId: z.string().min(1),
  sessionId: z.string().min(1),
  feeHeads: z.array(feeHeadInputSchema).min(1),
});

adminMastersRouter.post('/fee-structures', requireAdmin, async (req, res, next) => {
  try {
    const body = upsertFeeStructureSchema.parse(req.body);
    resolveScopedCollegeId(req, body.collegeId);

    const structure = await prisma.$transaction(async (tx) => {
      const existing = await tx.feeStructure.findUnique({
        where: {
          collegeId_courseId_sessionId: {
            collegeId: body.collegeId,
            courseId: body.courseId,
            sessionId: body.sessionId,
          },
        },
      });
      if (existing) {
        await tx.feeHead.deleteMany({ where: { feeStructureId: existing.id } });
        return tx.feeStructure.update({
          where: { id: existing.id },
          data: {
            feeHeads: {
              create: body.feeHeads.map((h) => ({
                name: h.name.trim(),
                amount: h.amount,
                isReceipted: h.isReceipted,
                isStudentVisible: h.isReceipted ? h.isStudentVisible : false,
                isDefaultOnAdmission: h.isDefaultOnAdmission,
              })),
            },
          },
          include: { feeHeads: true },
        });
      }
      return tx.feeStructure.create({
        data: {
          collegeId: body.collegeId,
          courseId: body.courseId,
          sessionId: body.sessionId,
          feeHeads: {
            create: body.feeHeads.map((h) => ({
              name: h.name.trim(),
              amount: h.amount,
              isReceipted: h.isReceipted,
              isStudentVisible: h.isReceipted ? h.isStudentVisible : false,
              isDefaultOnAdmission: h.isDefaultOnAdmission,
            })),
          },
        },
        include: { feeHeads: true },
      });
    });

    res.status(201).json({
      feeStructure: {
        ...structure,
        feeHeads: structure.feeHeads.map((h) => ({ ...h, amount: toNum(h.amount) })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// DOCUMENT TYPES & COURSE DOCUMENT RULES
// ============================================================================

adminMastersRouter.get('/document-types', requireAdmin, async (_req, res, next) => {
  try {
    const documentTypes = await prisma.documentType.findMany({ orderBy: { name: 'asc' } });
    res.json({ documentTypes });
  } catch (err) {
    next(err);
  }
});

adminMastersRouter.post('/document-types', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const body = z
      .object({
        code: z.string().min(2),
        name: z.string().min(2),
        description: z.string().optional(),
      })
      .parse(req.body);
    const created = await prisma.documentType.create({
      data: {
        code: body.code.trim().toUpperCase().replace(/\s+/g, '_'),
        name: body.name.trim(),
        description: body.description?.trim(),
      },
    });
    res.status(201).json({ documentType: created });
  } catch (err) {
    next(err);
  }
});

adminMastersRouter.get('/document-rules', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const courseId = req.query.courseId as string | undefined;
    const rules = await prisma.courseDocumentRule.findMany({
      where: {
        ...(scopedCollegeId ? { collegeId: scopedCollegeId } : {}),
        ...(courseId ? { courseId } : {}),
      },
      include: {
        college: { select: { id: true, code: true, name: true } },
        course: { select: { id: true, name: true, admissionType: true } },
        documentType: true,
      },
      orderBy: [{ course: { name: 'asc' } }, { documentType: { name: 'asc' } }],
    });
    res.json({ rules });
  } catch (err) {
    next(err);
  }
});

const upsertDocRuleSchema = z.object({
  collegeId: z.string().min(1),
  courseId: z.string().min(1),
  documentTypeId: z.string().min(1),
  isMandatory: z.boolean(),
  isEnabled: z.boolean(),
});

adminMastersRouter.put('/document-rules', requireAdmin, async (req, res, next) => {
  try {
    const body = upsertDocRuleSchema.parse(req.body);
    resolveScopedCollegeId(req, body.collegeId);
    const course = await prisma.course.findUnique({ where: { id: body.courseId } });
    if (!course || course.collegeId !== body.collegeId) {
      throw new AppError(400, 'Course does not belong to the specified college');
    }
    const rule = await prisma.courseDocumentRule.upsert({
      where: {
        collegeId_courseId_documentTypeId: {
          collegeId: body.collegeId,
          courseId: body.courseId,
          documentTypeId: body.documentTypeId,
        },
      },
      update: { isMandatory: body.isMandatory, isEnabled: body.isEnabled },
      create: {
        collegeId: body.collegeId,
        courseId: body.courseId,
        documentTypeId: body.documentTypeId,
        isMandatory: body.isMandatory,
        isEnabled: body.isEnabled,
      },
      include: { documentType: true },
    });
    res.json({ rule });
  } catch (err) {
    next(err);
  }
});

adminMastersRouter.delete('/document-rules/:id', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.courseDocumentRule.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Document rule not found');
    await prisma.courseDocumentRule.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

adminMastersRouter.delete('/document-types/:id', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const submissionsCount = await prisma.studentDocument.count({ where: { documentTypeId: id } });
    if (submissionsCount > 0) {
      throw new AppError(409, 'Cannot delete a document type that students have already submitted');
    }
    await prisma.courseDocumentRule.deleteMany({ where: { documentTypeId: id } });
    await prisma.documentType.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// SYSTEM SETTINGS (REFERRAL PROGRAM TOGGLE)
// ============================================================================

adminMastersRouter.get('/settings', requireAdmin, async (_req, res, next) => {
  try {
    const settings = await prisma.systemSetting.findMany();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

adminMastersRouter.put('/settings/:key', requireAdmin, requireSuperAdmin, async (req, res, next) => {
  try {
    const { valueJson } = z.object({ valueJson: z.record(z.unknown()) }).parse(req.body);
    const setting = await prisma.systemSetting.upsert({
      where: { key: String(req.params.key) },
      update: { valueJson: valueJson as any },
      create: { key: String(req.params.key), valueJson: valueJson as any },
    });
    res.json({ setting });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// STUDENT VIEW: COURSES IN MY COLLEGE
// ============================================================================

studentMastersRouter.get('/courses', requireStudent, async (req, res, next) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: req.student!.id },
      include: {
        college: { select: { id: true, code: true, name: true, city: true } },
        course: true,
        session: true,
      },
    });
    if (!student) throw new AppError(404, 'Student not found');

    const collegeCourses = await prisma.course.findMany({
      where: { collegeId: student.collegeId, isActive: true },
      orderBy: [{ name: 'asc' }, { admissionType: 'asc' }],
    });

    res.json({
      enrolled: {
        college: student.college,
        course: student.course,
        session: student.session,
        studyYear: student.studyYear,
      },
      collegeCourses,
    });
  } catch (err) {
    next(err);
  }
});
