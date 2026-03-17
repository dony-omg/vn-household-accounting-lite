import { Router } from 'express';
import {
  listEmployees, createEmployee, getEmployee, updateEmployee, deleteEmployee,
  createPayrollRun, listPayrollRuns, getPayrollRun, confirmPayrollRun,
  getPayslip, getSocialInsuranceSummary,
} from '../controllers/payroll.controller';

const router = Router();

router.get('/employees', listEmployees);
router.post('/employees', createEmployee);
router.get('/employees/:id', getEmployee);
router.patch('/employees/:id', updateEmployee);
router.delete('/employees/:id', deleteEmployee);

router.get('/runs', listPayrollRuns);
router.post('/runs', createPayrollRun);
router.get('/runs/:runId', getPayrollRun);
router.patch('/runs/:runId/confirm', confirmPayrollRun);
router.get('/runs/:runId/payslip/:employeeId', getPayslip);
router.get('/runs/:runId/social-insurance', getSocialInsuranceSummary);

export default router;
