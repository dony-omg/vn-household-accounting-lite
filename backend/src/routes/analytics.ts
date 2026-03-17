/**
 * Analytics routes — Epic C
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

const router = Router();

router.get('/cash-flow', getCashFlowForecast);
router.get('/revenue-expense', getRevenueExpense);
router.get('/health-score', getHealthScore);
router.get('/tax-liability', getTaxLiability);
router.post('/export', exportAnalytics);

export default router;
