import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { toNum } from '../../utils/decimal.js';
import { AppError } from '../../app.js';

export const publicRouter = Router();

const publicEnquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many enquiry requests. Please try again in a few minutes.' },
});

/**
 * Public unauthenticated endpoint exposing active colleges, courses, visible fee heads,
 * and enabled admission document checklists for the public informative website.
 */
publicRouter.get('/institutions', async (_req, res, next) => {
  try {
    const [colleges, sessions] = await Promise.all([
      prisma.college.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          city: true,
          receiptPrefix: true,
          courses: {
            where: { isActive: true },
            orderBy: [{ name: 'asc' }, { admissionType: 'asc' }],
            select: {
              id: true,
              code: true,
              name: true,
              admissionType: true,
              durationYears: true,
              feeStructures: {
                where: { isActive: true },
                orderBy: { session: { name: 'desc' } },
                select: {
                  id: true,
                  sessionId: true,
                  session: { select: { id: true, name: true } },
                  feeHeads: {
                    where: { isStudentVisible: true },
                    orderBy: { name: 'asc' },
                    select: {
                      id: true,
                      name: true,
                      amount: true,
                      isDefaultOnAdmission: true,
                    },
                  },
                },
              },
              documentRules: {
                where: { isEnabled: true },
                orderBy: { documentType: { name: 'asc' } },
                select: {
                  id: true,
                  isMandatory: true,
                  documentType: {
                    select: { code: true, name: true },
                  },
                },
              },
            },
          },
        },
      }),
      prisma.academicSession.findMany({
        where: { isActive: true },
        orderBy: { name: 'desc' },
        select: { id: true, name: true },
      }),
    ]);

    res.json({
      sessions,
      institutions: colleges.map((col) => ({
        ...col,
        courses: col.courses.map((c) => ({
          ...c,
          feeStructures: c.feeStructures.map((fs) => ({
            ...fs,
            feeHeads: fs.feeHeads.map((fh) => ({
              ...fh,
              amount: toNum(fh.amount),
            })),
          })),
        })),
      })),
    });
  } catch (err) {
    next(err);
  }
});

const publicEnquirySchema = z.object({
  collegeId: z.string().min(1),
  courseId: z.string().min(1),
  studentName: z.string().trim().min(2).max(120),
  mobile: z.string().trim().min(8).max(20),
  email: z.string().trim().email().optional().or(z.literal('')),
  notes: z.string().trim().max(1000).optional().or(z.literal('')),
});

/**
 * Public website contact/admission enquiry intake stored into Admin Enquiries queue.
 */
publicRouter.post('/enquiries', publicEnquiryLimiter, async (req, res, next) => {
  try {
    const body = publicEnquirySchema.parse(req.body);

    const course = await prisma.course.findFirst({
      where: {
        id: body.courseId,
        collegeId: body.collegeId,
        isActive: true,
      },
      select: { id: true, collegeId: true },
    });
    if (!course) {
      throw new AppError(400, 'Selected course does not belong to the chosen institution.');
    }

    const enquiry = await prisma.enquiry.create({
      data: {
        collegeId: course.collegeId,
        courseId: course.id,
        studentName: body.studentName,
        mobile: body.mobile,
        email: body.email || null,
        source: 'WEBSITE',
        notes: body.notes || null,
      },
      select: { id: true },
    });

    res.status(201).json({
      ok: true,
      id: enquiry.id,
      message: 'Your admission enquiry has been submitted. Our campus office will contact you shortly.',
    });
  } catch (err) {
    next(err);
  }
});
