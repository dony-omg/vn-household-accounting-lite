/**
 * User Management Controller — HKD Accounting Lite
 *
 * Implements US-6.1 through US-6.5:
 *   6.1 — Create staff account (username + password)
 *   6.2 — Role-based access enforced via authenticate middleware
 *   6.3 — Deactivate staff account
 *   6.4 — Activity log (see activityLog.controller.ts)
 *   6.5 — Change own password
 *
 * Acceptance criteria:
 *   - Max 10 STAFF accounts per business (Lite tier)
 *   - Owner role: full access; Staff role: transaction entry only
 *   - Session timeout: 30 min JWT expiry (configured in env.ts)
 */

import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import prisma from '../config/database';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import type { AuthPayload } from '../middleware/authenticate';

const BCRYPT_ROUNDS = 10;
const MAX_STAFF_PER_BUSINESS = 10;

// ---------------------------------------------------------------------------
// Auth — Login
// ---------------------------------------------------------------------------

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { username, password } = req.body as { username?: string; password?: string };

    if (!username || !password) {
      const err: AppError = new Error('username and password are required');
      err.statusCode = 400;
      return next(err);
    }

    const user = await prisma.user.findFirst({
      where: { businessProfileId: businessId, username },
    });

    if (!user || !user.isActive) {
      const err: AppError = new Error('Invalid credentials');
      err.statusCode = 401;
      return next(err);
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      const err: AppError = new Error('Invalid credentials');
      err.statusCode = 401;
      return next(err);
    }

    // Update last activity timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastActivityAt: new Date() },
    });

    const payload: AuthPayload = {
      userId: user.id,
      businessProfileId: user.businessProfileId,
      role: user.role,
      username: user.username,
    };

    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] });

    res.json({
      data: {
        token,
        expiresIn: env.JWT_EXPIRES_IN,
        user: { id: user.id, username: user.username, role: user.role },
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// User CRUD (Owner only — enforced by router-level middleware)
// ---------------------------------------------------------------------------

export async function listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };

    const users = await prisma.user.findMany({
      where: { businessProfileId: businessId },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        lastActivityAt: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ data: users });
  } catch (err) {
    next(err);
  }
}

export async function createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { username, password, role = 'STAFF' } = req.body as {
      username?: string;
      password?: string;
      role?: UserRole;
    };

    if (!username || !password) {
      const err: AppError = new Error('username and password are required');
      err.statusCode = 400;
      return next(err);
    }

    if (password.length < 8) {
      const err: AppError = new Error('password must be at least 8 characters');
      err.statusCode = 400;
      return next(err);
    }

    if (!['OWNER', 'STAFF'].includes(role)) {
      const err: AppError = new Error('role must be OWNER or STAFF');
      err.statusCode = 400;
      return next(err);
    }

    // Enforce max 10 staff per business (Lite tier)
    if (role === 'STAFF') {
      const staffCount = await prisma.user.count({
        where: { businessProfileId: businessId, role: 'STAFF', isActive: true },
      });
      if (staffCount >= MAX_STAFF_PER_BUSINESS) {
        const err: AppError = new Error(`Maximum ${MAX_STAFF_PER_BUSINESS} staff accounts allowed per business (Lite tier)`);
        err.statusCode = 422;
        return next(err);
      }
    }

    // Check username uniqueness within the business
    const existing = await prisma.user.findFirst({
      where: { businessProfileId: businessId, username },
    });
    if (existing) {
      const err: AppError = new Error(`Username '${username}' is already taken`);
      err.statusCode = 409;
      return next(err);
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const user = await prisma.user.create({
      data: { businessProfileId: businessId, username, passwordHash, role },
      select: { id: true, username: true, role: true, isActive: true, createdAt: true },
    });

    // Log the creation
    await prisma.activityLog.create({
      data: {
        businessProfileId: businessId,
        userId: req.auth?.userId ?? null,
        action: 'CREATE',
        entityType: 'USER',
        entityId: user.id,
        details: { username, role },
      },
    });

    res.status(201).json({ data: user });
  } catch (err) {
    next(err);
  }
}

export async function getUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, userId } = req.params as { businessId: string; userId: string };

    const user = await prisma.user.findFirst({
      where: { id: userId, businessProfileId: businessId },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        lastActivityAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      const err: AppError = new Error('User not found');
      err.statusCode = 404;
      return next(err);
    }

    res.json({ data: user });
  } catch (err) {
    next(err);
  }
}

/** US-6.3: Deactivate a staff account */
export async function deactivateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId, userId } = req.params as { businessId: string; userId: string };

    const existing = await prisma.user.findFirst({
      where: { id: userId, businessProfileId: businessId },
    });
    if (!existing) {
      const err: AppError = new Error('User not found');
      err.statusCode = 404;
      return next(err);
    }

    // Prevent deactivating own account
    if (req.auth?.userId === userId) {
      const err: AppError = new Error('Cannot deactivate your own account');
      err.statusCode = 422;
      return next(err);
    }

    const { isActive } = req.body as { isActive?: boolean };
    const updatedIsActive = isActive !== undefined ? isActive : false;

    const user = await prisma.user.update({
      where: { id: userId },
      data: { isActive: updatedIsActive },
      select: { id: true, username: true, role: true, isActive: true, updatedAt: true },
    });

    await prisma.activityLog.create({
      data: {
        businessProfileId: businessId,
        userId: req.auth?.userId ?? null,
        action: 'UPDATE',
        entityType: 'USER',
        entityId: userId,
        details: { isActive: updatedIsActive },
      },
    });

    res.json({ data: user });
  } catch (err) {
    next(err);
  }
}

/** US-6.5: Change own password */
export async function changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessId } = req.params as { businessId: string };
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!currentPassword || !newPassword) {
      const err: AppError = new Error('currentPassword and newPassword are required');
      err.statusCode = 400;
      return next(err);
    }

    if (newPassword.length < 8) {
      const err: AppError = new Error('newPassword must be at least 8 characters');
      err.statusCode = 400;
      return next(err);
    }

    const userId = req.auth!.userId;
    const user = await prisma.user.findFirst({
      where: { id: userId, businessProfileId: businessId },
    });
    if (!user) {
      const err: AppError = new Error('User not found');
      err.statusCode = 404;
      return next(err);
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      const err: AppError = new Error('Current password is incorrect');
      err.statusCode = 401;
      return next(err);
    }

    const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    res.json({ data: { message: 'Password changed successfully' } });
  } catch (err) {
    next(err);
  }
}
