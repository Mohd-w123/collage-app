import { NextFunction, Request, Response } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { AccountStatus, AdminRole } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../app.js';

export interface AdminPrincipal {
  id: string;
  actor: 'ADMIN';
  role: AdminRole;
  collegeId: string | null;
  collegeIds: string[];
  name: string;
  email: string;
}

export function extractAdminCollegeIds(admin: {
  collegeId: string | null;
  colleges?: Array<{ collegeId: string }>;
}): string[] {
  const seen = new Set<string>();
  if (admin.collegeId) seen.add(admin.collegeId);
  for (const item of admin.colleges || []) {
    if (item.collegeId) seen.add(item.collegeId);
  }
  return Array.from(seen);
}

export interface StudentPrincipal {
  id: string;
  actor: 'STUDENT';
  collegeId: string;
  registrationNo: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AdminPrincipal;
      student?: StudentPrincipal;
    }
  }
}

export function signToken(payload: object): string {
  const options: SignOptions = { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

function extractBearer(req: Request, allowQueryToken = false): string {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  if (allowQueryToken && typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  throw new AppError(401, 'Authentication token required');
}

async function authenticateAdminRequest(req: Request, next: NextFunction, allowQueryToken = false) {
  try {
    const token = extractBearer(req, allowQueryToken);
    const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string; actor: string };
    if (decoded.actor !== 'ADMIN') {
      throw new AppError(403, 'Admin access required');
    }
    const admin = await prisma.adminUser.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        role: true,
        collegeId: true,
        name: true,
        email: true,
        isActive: true,
        colleges: { select: { collegeId: true }, orderBy: { assignedAt: 'asc' } },
      },
    });
    if (!admin || !admin.isActive) {
      throw new AppError(401, 'Admin account is inactive or missing');
    }
    const collegeIds = extractAdminCollegeIds(admin);
    req.admin = {
      id: admin.id,
      actor: 'ADMIN',
      role: admin.role,
      collegeId: admin.collegeId ?? collegeIds[0] ?? null,
      collegeIds,
      name: admin.name,
      email: admin.email,
    };
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, 'Invalid or expired authentication token'));
  }
}

export async function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  return authenticateAdminRequest(req, next, false);
}

export async function requireAdminOrQueryToken(req: Request, _res: Response, next: NextFunction) {
  return authenticateAdminRequest(req, next, true);
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.admin || req.admin.role !== AdminRole.SUPER_ADMIN) {
    return next(new AppError(403, 'Super Admin permission required'));
  }
  next();
}

/**
 * Enforces college-level RBAC scoping for single-college validation & targets:
 * - COLLEGE_STAFF can access any of their assigned colleges (403 on unassigned college requests).
 * - SUPER_ADMIN can access any requested collegeId or all colleges when omitted.
 */
export function resolveScopedCollegeId(req: Request, requestedCollegeId?: string | null): string | undefined {
  if (!req.admin) {
    throw new AppError(401, 'Admin context missing');
  }
  if (req.admin.role === AdminRole.COLLEGE_STAFF) {
    const allowedIds = req.admin.collegeIds.length > 0 ? req.admin.collegeIds : req.admin.collegeId ? [req.admin.collegeId] : [];
    if (allowedIds.length === 0) {
      throw new AppError(403, 'Staff account has no college assigned');
    }
    if (requestedCollegeId && requestedCollegeId !== 'ALL') {
      if (!allowedIds.includes(requestedCollegeId)) {
        throw new AppError(403, 'Access denied for the requested college');
      }
      return requestedCollegeId;
    }
    return allowedIds[0];
  }
  if (!requestedCollegeId || requestedCollegeId === 'ALL') {
    return undefined;
  }
  return requestedCollegeId;
}

/**
 * Returns a Prisma-compatible collegeId filter (`string | { in: string[] } | undefined`)
 * so COLLEGE_STAFF assigned to multiple colleges can query across all their assigned colleges.
 */
export function resolveScopedCollegeFilter(
  req: Request,
  requestedCollegeId?: string | null,
): string | { in: string[] } | undefined {
  if (!req.admin) {
    throw new AppError(401, 'Admin context missing');
  }
  if (req.admin.role === AdminRole.COLLEGE_STAFF) {
    const allowedIds = req.admin.collegeIds.length > 0 ? req.admin.collegeIds : req.admin.collegeId ? [req.admin.collegeId] : [];
    if (allowedIds.length === 0) {
      throw new AppError(403, 'Staff account has no college assigned');
    }
    if (requestedCollegeId && requestedCollegeId !== 'ALL') {
      if (!allowedIds.includes(requestedCollegeId)) {
        throw new AppError(403, 'Access denied for the requested college');
      }
      return requestedCollegeId;
    }
    return allowedIds.length === 1 ? allowedIds[0] : { in: allowedIds };
  }
  if (!requestedCollegeId || requestedCollegeId === 'ALL') {
    return undefined;
  }
  return requestedCollegeId;
}

export function formatInactiveStudentMessage(accountStatus: AccountStatus, dropoutReason?: string | null): string {
  const reasonSuffix = dropoutReason?.trim() ? ` Reason: ${dropoutReason.trim()}.` : '';
  if (accountStatus === AccountStatus.DROPOUT) {
    return `Your student account has been marked as Dropout.${reasonSuffix} Please contact your college office.`;
  }
  return `Your student account is deactivated.${reasonSuffix} Please contact your college office.`;
}

export async function requireStudent(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractBearer(req);
    const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string; actor: string };
    if (decoded.actor !== 'STUDENT') {
      throw new AppError(403, 'Student access required');
    }
    const student = await prisma.student.findUnique({
      where: { id: decoded.sub },
      select: { id: true, collegeId: true, registrationNo: true, email: true, accountStatus: true, dropoutReason: true },
    });
    if (!student) {
      throw new AppError(401, 'Student account not found');
    }
    if (student.accountStatus !== AccountStatus.ACTIVE) {
      throw new AppError(403, formatInactiveStudentMessage(student.accountStatus, student.dropoutReason));
    }
    req.student = {
      id: student.id,
      actor: 'STUDENT',
      collegeId: student.collegeId,
      registrationNo: student.registrationNo,
      email: student.email ?? '',
    };
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError(401, 'Invalid or expired student token'));
  }
}
