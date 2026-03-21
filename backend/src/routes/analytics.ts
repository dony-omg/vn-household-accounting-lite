/**
 * Analytics routes — Epic C
 *
 * Access control:
 *   - All analytics and export routes require ACCOUNTANT or OWNER role.
 *   - STAFF cannot view financial summaries or export reports.
 *
 * GET  /analytics/cash-flow?businessProfileId=&horizon=30|60|90
 * GET  /analytics/revenue-expense?businessProfileId=&period=monthly|quarterly|ytd
 * GET  /analytics/health-score?businessProfileId=
 * GET  /analytics/tax-liability?businessProfileId=
 * POST /analytics/export?businessProfileId=&format=pdf|csv
 */

import { Router } from 'express';
import {
  getCashFlowForecast,
  getRevenueExpense,
  getHealthScore,
  getTaxLiability,
  exportAnalytics,
} from '../controllers/analytics.controller';
import { authenticate, requireAccountant } from '../middleware/authenticate';

const router = Router();

// All analytics routes require at least ACCOUNTANT role
router.use(authenticate, requireAccountant);

router.get('/cash-flow', getCashFlowForecast);
router.get('/revenue-expense', getRevenueExpense);
router.get('/health-score', getHealthScore);
router.get('/tax-liability', getTaxLiability);
router.post('/export', exportAnalytics);

export default router;
