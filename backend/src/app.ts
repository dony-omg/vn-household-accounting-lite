import cors from 'cors';
import express, { Request, Response, NextFunction } from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import logger from './middleware/logger';
import router from './routes';

const app = express();

// Security headers (production hardening)
app.use((_req: Request, res: Response, next: NextFunction) => {
  // Enforce HTTPS for 1 year (HSTS)
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  // Prevent clickjacking
  res.setHeader('X-Frame-Options', 'DENY');
  // Prevent MIME-type sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Minimal CSP for API-only server
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  // Remove Express fingerprint
  res.removeHeader('X-Powered-By');
  next();
});

// Core middleware
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(logger);

// API routes
app.use('/api', router);

// 404 + error handling (must be last)
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
