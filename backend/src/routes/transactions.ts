import { Router } from 'express';
import {
  listTransactions,
  getTransaction,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getBalance,
  getDailySummary,
} from '../controllers/transaction.controller';

const router = Router({ mergeParams: true });

router.get('/balance', getBalance);
router.get('/daily-summary', getDailySummary);
router.get('/', listTransactions);
router.post('/', createTransaction);
router.get('/:transactionId', getTransaction);
router.patch('/:transactionId', updateTransaction);
router.delete('/:transactionId', deleteTransaction);

export default router;
