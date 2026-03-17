import { Router } from 'express';
import healthRouter from './health';
import businessesRouter from './businesses';
import invoicesRouter from './invoices';
import banksRouter, { reconciliationRouter } from './banks';
import analyticsRouter from './analytics';
import crmRouter from './crm';
import notificationsRouter from './notifications';
import payrollRouter from './payroll';
import ocrRouter from './ocr';
import locationsRouter from './locations';

const router = Router();

router.use('/health', healthRouter);
router.use('/businesses', businessesRouter);
router.use('/invoices', invoicesRouter);
router.use('/banks', banksRouter);
router.use('/reconciliation', reconciliationRouter);
router.use('/analytics', analyticsRouter);
router.use('/crm', crmRouter);
router.use('/notifications', notificationsRouter);
router.use('/payroll', payrollRouter);
router.use('/ocr', ocrRouter);
router.use('/documents', ocrRouter);
router.use('/locations', locationsRouter);

export default router;
