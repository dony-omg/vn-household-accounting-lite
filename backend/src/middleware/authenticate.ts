/**
 * Authentication middleware for HKD Accounting Lite.
 *
 * Validates a Bearer JWT on every request.  The token carries:
 *   { userId, businessProfileId, role, username }
 *
 * Session timeout is enforced via JWT expiry (default 30 min, configured
 * via JWT_EXPIRES_IN env var).  Tokens must be refreshed by re-logging in.
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { env } from '../config/env';
import { AppError } from './errorHandler';

export interface AuthPayload {
  userId: string;
  businessProfileId: string;
  role: UserRole;
  username: string;
}

// Augment Express Request
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers['authorization'];
  if (!header || !header.startsWith('Bearer ')) {
    const err: AppError = new Error('Missing or invalid Authorization header');
    err.statusCode = 401;
    return next(err);
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
    req.auth = payload;
    next();
  } catch {
    const err: AppError = new Error('Token invalid or expired. Please log in again.');
    err.statusCode = 401;
    next(err);
  }
}

// Role hierarchy: OWNER > ACCOUNTANT > STAFF
const ROLE_RANK: Record<UserRole, number> = {
  OWNER: 3,
  ACCOUNTANT: 2,
  STAFF: 1,
}

/** Require minimum role level. Returns an Express middleware. */
export function requireRole(minRole: UserRole) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth || ROLE_RANK[req.auth.role] < ROLE_RANK[minRole]) {
      const err: AppError = new Error(`Forbidden: ${minRole.toLowerCase()} access required`)
      err.statusCode = 403
      return next(err)
    }
    next()
  }
}

/** Require OWNER role (user management, invites). */
export const requireOwner = requireRole('OWNER')

/** Require ACCOUNTANT or above (reports, analytics, tax periods, exports). */
export const requireAccountant = requireRole('ACCOUNTANT')

/** Require that the request's businessId param matches the token's businessProfileId. */
export function requireSameBusiness(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.businessProfileId !== req.params['businessId']) {
    const err: AppError = new Error('Forbidden: cannot access another business');
    err.statusCode = 403;
    return next(err);
  }
  next();
}
