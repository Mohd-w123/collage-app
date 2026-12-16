import { Router } from 'express';
import { z } from 'zod';
import { EnquiryStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../app.js';
import { requireAdmin, resolveScopedCollegeFilter, resolveScopedCollegeId } from '../../middleware/auth.js';

export const enquiriesRouter = Router();

enquiriesRouter.get('/', requireAdmin, async (req, res, next) => {
  try {
    const scopedCollegeId = resolveScopedCollegeFilter(req, req.query.collegeId as string | undefined);
    const status = req.query.status as EnquiryStatus | undefined;
    const search = (req.query.search as string | undefined)?.trim();

    const enquiries = await prisma.enquiry.findMany({
      where: {
        ...(scopedCollegeId ? { collegeId: scopedCollegeId } : {}),
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { studentName: { contains: search, mode: 'insensitive' } },
                { mobile: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        college: { select: { id: true, code: true, name: true } },
        course: { select: { id: true, name: true, admissionType: true } },
        session: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ enquiries });
  } catch (err) {
    next(err);
  }
});

const createEnquirySchema = z.object({
  collegeId: z.string().min(1),
  courseId: z.string().min(1),
  sessionId: z.string().optional(),
  studentName: z.string().min(2),
  mobile: z.string().min(10).max(15),
  email: z.string().email().optional().or(z.literal('')),
  source: z.string().optional(),
  notes: z.string().optional(),
});

enquiriesRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = createEnquirySchema.parse(req.body);
    resolveScopedCollegeId(req, body.collegeId);
    const course = await prisma.course.findUnique({ where: { id: body.courseId } });
    if (!course || course.collegeId !== body.collegeId) {
      throw new AppError(400, 'Selected course does not belong to the selected college');
    }

    const enquiry = await prisma.enquiry.create({
      data: {
        collegeId: body.collegeId,
        courseId: body.courseId,
        sessionId: body.sessionId || null,
        studentName: body.studentName.trim(),
        mobile: body.mobile.trim(),
        email: body.email ? body.email.toLowerCase().trim() : null,
        source: body.source?.trim() || 'Walk-in',
        notes: body.notes?.trim() || null,
      },
      include: {
        college: { select: { id: true, code: true, name: true } },
        course: { select: { id: true, name: true, admissionType: true } },
      },
    });
    res.status(201).json({ enquiry });
  } catch (err) {
    next(err);
  }
});

enquiriesRouter.patch('/:id', requireAdmin, async (req, res, next) => {
  try {
    const existing = await prisma.enquiry.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new AppError(404, 'Enquiry not found');
    resolveScopedCollegeId(req, existing.collegeId);

    const body = z
      .object({
        status: z.nativeEnum(EnquiryStatus).optional(),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const updated = await prisma.enquiry.update({
      where: { id: existing.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
    });
    res.json({ enquiry: updated });
  } catch (err) {
    next(err);
  }
});
