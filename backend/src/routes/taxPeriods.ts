import { Router } from 'express';
import {
  listTaxPeriods,
  createTaxPeriod,
  getTaxPeriod,
  updateTaxPeriod,
  calculateTaxDeclaration,
  getTaxSummary,
  exportTaxSummaryPdf,
} from '../controllers/taxPeriod.controller';

const router = Router({ mergeParams: true });

router.get('/', listTaxPeriods);
router.post('/', createTaxPeriod);
router.get('/:periodId', getTaxPeriod);
router.patch('/:periodId', updateTaxPeriod);
router.post('/:periodId/calculate', calculateTaxDeclaration);
router.get('/:periodId/summary', getTaxSummary);
router.get('/:periodId/summary/pdf', exportTaxSummaryPdf);

export default router;
