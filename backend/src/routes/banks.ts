/**
 * Bank import & reconciliation routes
 *
 * POST   /banks/:bankId/import              — Import CSV or OFX file
 * GET    /banks                             — List supported banks
 * GET    /reconciliation/unmatched          — List unmatched transactions
 * PATCH  /reconciliation/:rawTxnId         — Manually resolve a transaction
 */

import { Router } from 'express';
import {
  importBankStatements,
  listUnmatched,
  updateReconciliation,
  listSupportedBanks,
} from '../controllers/bank.controller';

const router = Router();

router.get('/', listSupportedBanks);
router.post('/:bankId/import', importBankStatements);

export default router;

export const reconciliationRouter = Router();
reconciliationRouter.get('/unmatched', listUnmatched);
reconciliationRouter.patch('/:rawTxnId', updateReconciliation);
