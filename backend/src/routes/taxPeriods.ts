/**
 * Tax Period routes
 *
 * Access control:
 *   - GET list/detail: ACCOUNTANT or OWNER only
 *   - Create, update, calculate, export (PDF): ACCOUNTANT or OWNER only
 *   - STAFF cannot access any tax period routes
 */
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
import { requireAccountant } from '../middleware/authenticate';

const router = Router({ mergeParams: true });

// All tax period routes require at least ACCOUNTANT role
router.use(requireAccountant);

router.get('/', listTaxPeriods);
router.post('/', createTaxPeriod);
router.get('/:periodId', getTaxPeriod);
router.patch('/:periodId', updateTaxPeriod);
router.post('/:periodId/calculate', calculateTaxDeclaration);
router.get('/:periodId/summary', getTaxSummary);
router.get('/:periodId/summary/pdf', exportTaxSummaryPdf);

export default router;
