import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type EmployeeStatus = 'active' | 'inactive'
export type EmployeeRole = 'manager' | 'staff' | 'part_time' | 'intern'

export interface Employee {
  id: string
  name: string
  role: EmployeeRole
  department: string
  phone: string
  email: string
  nationalId: string
  taxCode: string
  bankAccount: string
  bankName: string
  grossSalary: number // monthly VND
  dependents: number // for PIT calculation
  socialInsurance: boolean // enrolled?
  status: EmployeeStatus
  startDate: string
  createdAt: string
  updatedAt: string
}

export type EmployeeFormData = Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>

export interface PayrollEntry {
  employeeId: string
  grossSalary: number
  allowances: number
  socialInsuranceEmployee: number // 10.5% BHXH employee
  socialInsuranceEmployer: number // 21.5% BHXH employer
  taxableIncome: number
  pitAmount: number
  netSalary: number
  isApproved: boolean
}

export interface PayrollRun {
  id: string
  month: string // YYYY-MM
  entries: PayrollEntry[]
  totalGross: number
  totalNet: number
  totalPit: number
  totalSi: number // total social insurance (employee + employer)
  status: 'draft' | 'approved'
  createdAt: string
}

// Vietnamese PIT brackets (2024)
function calculatePIT(taxableIncome: number): number {
  const monthly = taxableIncome
  if (monthly <= 5_000_000) return Math.round(monthly * 0.05)
  if (monthly <= 10_000_000) return Math.round(250_000 + (monthly - 5_000_000) * 0.1)
  if (monthly <= 18_000_000) return Math.round(750_000 + (monthly - 10_000_000) * 0.15)
  if (monthly <= 32_000_000) return Math.round(1_950_000 + (monthly - 18_000_000) * 0.2)
  if (monthly <= 52_000_000) return Math.round(4_750_000 + (monthly - 32_000_000) * 0.25)
  if (monthly <= 80_000_000) return Math.round(9_750_000 + (monthly - 52_000_000) * 0.3)
  return Math.round(18_150_000 + (monthly - 80_000_000) * 0.35)
}

export function computePayrollEntry(emp: Employee, allowances = 0): PayrollEntry {
  const siEmployee = emp.socialInsurance ? Math.round(emp.grossSalary * 0.105) : 0
  const siEmployer = emp.socialInsurance ? Math.round(emp.grossSalary * 0.215) : 0

  // Taxable income = gross - SI employee - personal deduction (11M) - dependent deduction (4.4M each)
  const personalDeduction = 11_000_000
  const dependentDeduction = emp.dependents * 4_400_000
  const taxableIncome = Math.max(0, emp.grossSalary + allowances - siEmployee - personalDeduction - dependentDeduction)
  const pitAmount = calculatePIT(taxableIncome)
  const netSalary = emp.grossSalary + allowances - siEmployee - pitAmount

  return {
    employeeId: emp.id,
    grossSalary: emp.grossSalary,
    allowances,
    socialInsuranceEmployee: siEmployee,
    socialInsuranceEmployer: siEmployer,
    taxableIncome,
    pitAmount,
    netSalary,
    isApproved: false,
  }
}

const SEED_EMPLOYEES: Employee[] = [
  {
    id: 'emp_1',
    name: 'Nguyễn Thị Lan',
    role: 'manager',
    department: 'Kinh doanh',
    phone: '0901111222',
    email: 'lan.nt@company.vn',
    nationalId: '001234567890',
    taxCode: 'MST001',
    bankAccount: '1234567890',
    bankName: 'Vietcombank',
    grossSalary: 15_000_000,
    dependents: 1,
    socialInsurance: true,
    status: 'active',
    startDate: '2022-03-01',
    createdAt: '2022-03-01T00:00:00Z',
    updatedAt: '2022-03-01T00:00:00Z',
  },
  {
    id: 'emp_2',
    name: 'Trần Văn Hùng',
    role: 'staff',
    department: 'Kho vận',
    phone: '0912333444',
    email: 'hung.tv@company.vn',
    nationalId: '001234567891',
    taxCode: 'MST002',
    bankAccount: '9876543210',
    bankName: 'Techcombank',
    grossSalary: 8_000_000,
    dependents: 0,
    socialInsurance: true,
    status: 'active',
    startDate: '2023-06-01',
    createdAt: '2023-06-01T00:00:00Z',
    updatedAt: '2023-06-01T00:00:00Z',
  },
  {
    id: 'emp_3',
    name: 'Lê Thị Mai',
    role: 'part_time',
    department: 'Bán hàng',
    phone: '0933555666',
    email: 'mai.lt@company.vn',
    nationalId: '001234567892',
    taxCode: '',
    bankAccount: '5555555555',
    bankName: 'MB Bank',
    grossSalary: 4_500_000,
    dependents: 0,
    socialInsurance: false,
    status: 'active',
    startDate: '2024-01-15',
    createdAt: '2024-01-15T00:00:00Z',
    updatedAt: '2024-01-15T00:00:00Z',
  },
]

function generateId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
}

interface PayrollState {
  employees: Employee[]
  payrollRuns: PayrollRun[]
  addEmployee: (data: EmployeeFormData) => void
  updateEmployee: (id: string, data: Partial<EmployeeFormData>) => void
  deactivateEmployee: (id: string) => void
  createPayrollRun: (month: string) => void
  approveEntry: (runId: string, employeeId: string) => void
  approveAllEntries: (runId: string) => void
}

export const usePayrollStore = create<PayrollState>()(
  persist(
    (set, get) => ({
      employees: SEED_EMPLOYEES,
      payrollRuns: [],

      addEmployee: (data) => {
        const now = new Date().toISOString()
        set((s) => ({
          employees: [{ ...data, id: generateId('emp'), createdAt: now, updatedAt: now }, ...s.employees],
        }))
      },

      updateEmployee: (id, data) => {
        set((s) => ({
          employees: s.employees.map((e) =>
            e.id === id ? { ...e, ...data, updatedAt: new Date().toISOString() } : e,
          ),
        }))
      },

      deactivateEmployee: (id) => {
        set((s) => ({
          employees: s.employees.map((e) =>
            e.id === id ? { ...e, status: 'inactive', updatedAt: new Date().toISOString() } : e,
          ),
        }))
      },

      createPayrollRun: (month) => {
        const { employees } = get()
        const active = employees.filter((e) => e.status === 'active')
        const entries = active.map((e) => computePayrollEntry(e))
        const run: PayrollRun = {
          id: generateId('run'),
          month,
          entries,
          totalGross: entries.reduce((s, e) => s + e.grossSalary + e.allowances, 0),
          totalNet: entries.reduce((s, e) => s + e.netSalary, 0),
          totalPit: entries.reduce((s, e) => s + e.pitAmount, 0),
          totalSi: entries.reduce((s, e) => s + e.socialInsuranceEmployee + e.socialInsuranceEmployer, 0),
          status: 'draft',
          createdAt: new Date().toISOString(),
        }
        set((s) => ({ payrollRuns: [run, ...s.payrollRuns] }))
      },

      approveEntry: (runId, employeeId) => {
        set((s) => ({
          payrollRuns: s.payrollRuns.map((r) =>
            r.id !== runId
              ? r
              : {
                  ...r,
                  entries: r.entries.map((e) =>
                    e.employeeId === employeeId ? { ...e, isApproved: true } : e,
                  ),
                },
          ),
        }))
      },

      approveAllEntries: (runId) => {
        set((s) => ({
          payrollRuns: s.payrollRuns.map((r) =>
            r.id !== runId
              ? r
              : {
                  ...r,
                  status: 'approved' as const,
                  entries: r.entries.map((e) => ({ ...e, isApproved: true })),
                },
          ),
        }))
      },
    }),
    { name: 'vn-accounting-payroll' },
  ),
)
