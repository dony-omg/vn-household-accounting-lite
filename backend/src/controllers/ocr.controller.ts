/**
 * OCR / Document Vault Controller — Epic F (DEE-56)
 *
 * POST   /ocr/scan                      — Upload image, run OCR, return extracted fields
 * GET    /documents?businessProfileId=  — List documents
 * GET    /documents/:id                 — Get single document
 * PATCH  /documents/:id/link            — Link document to transaction
 * DELETE /documents/:id                 — Delete document
 */

import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { extractOcrData } from '../services/ocr/ocr.service';
import type { AppError } from '../middleware/errorHandler';
import crypto from 'crypto';
import path from 'path';

// ---------------------------------------------------------------------------
// POST /ocr/scan
// ---------------------------------------------------------------------------

export async function scanDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId } = req.body as { businessProfileId?: string };
    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId is required');
      err.statusCode = 400;
      return next(err);
    }

    // In production, the image comes via multipart/form-data.
    // For testing purposes we accept a base64-encoded `imageData` field.
    const imageData: string | undefined = (req as any).file?.buffer
      ? undefined
      : (req.body as { imageData?: string }).imageData;

    let imageBuffer: Buffer;
    if ((req as any).file?.buffer) {
      imageBuffer = (req as any).file.buffer;
    } else if (imageData) {
      imageBuffer = Buffer.from(imageData, 'base64');
    } else {
      const err: AppError = new Error('image file or imageData (base64) is required');
      err.statusCode = 400;
      return next(err);
    }

    const filename: string =
      (req as any).file?.originalname ??
      (req.body as { filename?: string }).filename ??
      `upload-${Date.now()}.jpg`;

    const mimeType: string =
      (req as any).file?.mimetype ??
      (req.body as { mimeType?: string }).mimeType ??
      'image/jpeg';

    const uuid = crypto.randomUUID();
    const storagePath = `${businessProfileId}/${uuid}/${filename}`;

    // Run OCR
    const ocr = await extractOcrData(imageBuffer);

    const doc = await (prisma as any).document.create({
      data: {
        businessProfileId,
        filename: path.basename(filename),
        mimeType,
        storagePath,
        fileSize: imageBuffer.length,
        ocrStatus: 'DONE',
        ocrVendor: ocr.vendor,
        ocrDate: ocr.date,
        ocrAmount: ocr.amount,
        ocrTaxCode: ocr.taxCode,
        ocrConfidence: ocr.confidence,
        ocrRawText: ocr.rawText,
        needsManualReview: ocr.needsManualReview,
      },
    });

    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /documents
// ---------------------------------------------------------------------------

export async function listDocuments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { businessProfileId, needsReview, page = '1', limit = '50' } = req.query as {
      businessProfileId?: string;
      needsReview?: string;
      page?: string;
      limit?: string;
    };

    if (!businessProfileId) {
      const err: AppError = new Error('businessProfileId is required');
      err.statusCode = 400;
      return next(err);
    }

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10)));

    const where: Record<string, unknown> = { businessProfileId };
    if (needsReview === 'true') where.needsManualReview = true;

    const [data, total] = await Promise.all([
      (prisma as any).document.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
        select: {
          id: true,
          filename: true,
          mimeType: true,
          storagePath: true,
          fileSize: true,
          ocrStatus: true,
          ocrVendor: true,
          ocrDate: true,
          ocrAmount: true,
          ocrTaxCode: true,
          ocrConfidence: true,
          needsManualReview: true,
          transactionId: true,
          createdAt: true,
        },
      }),
      (prisma as any).document.count({ where }),
    ]);

    res.json({
      data,
      pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /documents/:id
// ---------------------------------------------------------------------------

export async function getDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const doc = await (prisma as any).document.findUnique({ where: { id } });
    if (!doc) {
      const err: AppError = new Error('Document not found');
      err.statusCode = 404;
      return next(err);
    }
    res.json(doc);
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// PATCH /documents/:id/link  — Link to transaction
// ---------------------------------------------------------------------------

export async function linkDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const { transactionId } = req.body as { transactionId?: string };

    if (!transactionId) {
      const err: AppError = new Error('transactionId is required');
      err.statusCode = 400;
      return next(err);
    }

    const existing = await (prisma as any).document.findUnique({ where: { id } });
    if (!existing) {
      const err: AppError = new Error('Document not found');
      err.statusCode = 404;
      return next(err);
    }

    const updated = await (prisma as any).document.update({
      where: { id },
      data: { transactionId },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// DELETE /documents/:id
// ---------------------------------------------------------------------------

export async function deleteDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params as { id: string };
    const existing = await (prisma as any).document.findUnique({ where: { id } });
    if (!existing) {
      const err: AppError = new Error('Document not found');
      err.statusCode = 404;
      return next(err);
    }
    await (prisma as any).document.delete({ where: { id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
