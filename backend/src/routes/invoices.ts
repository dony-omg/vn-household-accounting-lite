/**
 * Invoice Routes
 *
 * POST   /invoices              — Create + submit e-invoice
 * GET    /invoices              — List invoices (paginated, filterable)
 * GET    /invoices/:id          — Get invoice details + audit log
 * POST   /invoices/:id/status   — Sync status from provider (GDT lookup)
 * DELETE /invoices/:id          — Cancel invoice
 */

import { Router } from 'express'
import {
  createInvoiceHandler,
  listInvoicesHandler,
  getInvoiceHandler,
  syncInvoiceStatusHandler,
  cancelInvoiceHandler,
} from '../controllers/invoice.controller'

const router = Router()

router.post('/', createInvoiceHandler)
router.get('/', listInvoicesHandler)
router.get('/:id', getInvoiceHandler)
router.post('/:id/status', syncInvoiceStatusHandler)
router.delete('/:id', cancelInvoiceHandler)

export default router
