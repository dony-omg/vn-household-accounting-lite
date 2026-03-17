import { Router } from 'express';
import {
  listVatInvoices,
  getVatInvoice,
  createVatInvoice,
  updateVatInvoice,
  deleteVatInvoice,
  getTaxCalendar,
} from '../controllers/vatInvoice.controller';

const router = Router({ mergeParams: true });

// Tax deadline calendar (no invoice CRUD dependency)
router.get('/tax-calendar', getTaxCalendar);

// VAT invoice CRUD
router.get('/', listVatInvoices);
router.post('/', createVatInvoice);
router.get('/:invoiceId', getVatInvoice);
router.patch('/:invoiceId', updateVatInvoice);
router.delete('/:invoiceId', deleteVatInvoice);

export default router;
