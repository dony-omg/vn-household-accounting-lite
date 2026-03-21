/**
 * Invoice Routes
 *
 * POST   /invoices                                 — Create + submit e-invoice (manual payload)
 * POST   /invoices/from-transaction/:transactionId — Create e-invoice from a REVENUE transaction
 * GET    /invoices                                 — List invoices (paginated, filterable)
 * GET    /invoices/:id                             — Get invoice details + audit log
 * POST   /invoices/:id/status                      — Sync status from provider (GDT lookup)
 * DELETE /invoices/:id                             — Cancel invoice
 */

import { Router } from 'express'
import {
  createInvoiceHandler,
  createInvoiceFromTransactionHandler,
  listInvoicesHandler,
  getInvoiceHandler,
  syncInvoiceStatusHandler,
  cancelInvoiceHandler,
} from '../controllers/invoice.controller'

const router = Router()

// Static routes first to avoid conflicts with /:id
router.post('/from-transaction/:transactionId', createInvoiceFromTransactionHandler)
router.post('/', createInvoiceHandler)
router.get('/', listInvoicesHandler)
router.get('/:id', getInvoiceHandler)
router.post('/:id/status', syncInvoiceStatusHandler)
router.delete('/:id', cancelInvoiceHandler)

export default router
