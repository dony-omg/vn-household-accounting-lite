import { Router } from 'express';
import { createBusiness, getBusiness, listBusinesses, updateBusiness } from '../controllers/business.controller';
import transactionsRouter from './transactions';
import categoriesRouter from './categories';
import taxPeriodsRouter from './taxPeriods';
import inventoryRouter from './inventory';
import vatInvoicesRouter from './vatInvoices';
import usersRouter from './users';

const router = Router();

router.get('/', listBusinesses);
router.post('/', createBusiness);
router.get('/:businessId', getBusiness);
router.patch('/:businessId', updateBusiness);

// Nested resources
router.use('/:businessId/transactions', transactionsRouter);
router.use('/:businessId/categories', categoriesRouter);
router.use('/:businessId/tax-periods', taxPeriodsRouter);
router.use('/:businessId/inventory', inventoryRouter);
router.use('/:businessId/vat-invoices', vatInvoicesRouter);
router.use('/:businessId/users', usersRouter);

export default router;
