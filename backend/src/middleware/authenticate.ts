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

/** Require that the authenticated user is an OWNER of the business. */
export function requireOwner(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== 'OWNER') {
    const err: AppError = new Error('Forbidden: owner access required');
    err.statusCode = 403;
    return next(err);
  }
  next();
}

/** Require that the request's businessId param matches the token's businessProfileId. */
export function requireSameBusiness(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.businessProfileId !== req.params['businessId']) {
    const err: AppError = new Error('Forbidden: cannot access another business');
    err.statusCode = 403;
    return next(err);
  }
  next();
}
