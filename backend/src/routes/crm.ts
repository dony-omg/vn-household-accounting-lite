import { Router } from 'express';
import {
  listCustomers, createCustomer, getCustomer, updateCustomer, deleteCustomer,
  getCustomerAging, getCustomerReminder, importCustomers,
  listSuppliers, createSupplier, getSupplier, updateSupplier, deleteSupplier,
  getArAging, getApAging,
} from '../controllers/crm.controller';

const router = Router();

// Customers
router.get('/customers', listCustomers);
router.post('/customers', createCustomer);
router.post('/customers/import', importCustomers);
router.get('/customers/:id', getCustomer);
router.patch('/customers/:id', updateCustomer);
router.delete('/customers/:id', deleteCustomer);
router.get('/customers/:id/aging', getCustomerAging);
router.get('/customers/:id/reminder', getCustomerReminder);

// Suppliers
router.get('/suppliers', listSuppliers);
router.post('/suppliers', createSupplier);
router.get('/suppliers/:id', getSupplier);
router.patch('/suppliers/:id', updateSupplier);
router.delete('/suppliers/:id', deleteSupplier);

// Aggregate aging reports
router.get('/aging/ar', getArAging);
router.get('/aging/ap', getApAging);

export default router;
