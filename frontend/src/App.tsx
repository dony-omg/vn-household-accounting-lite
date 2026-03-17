import { ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { SetupWizard } from './components/SetupWizard'
import { HomePage } from './pages/HomePage'
import { TransactionsPage } from './pages/TransactionsPage'
import { InventoryPage } from './pages/InventoryPage'
import { ReportingPage } from './pages/ReportingPage'
import { SettingsPage } from './pages/SettingsPage'
import { EInvoicePage } from './pages/EInvoicePage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { BankingPage } from './pages/BankingPage'
import { CrmPage } from './pages/CrmPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { PayrollPage } from './pages/PayrollPage'
import { ReceiptCapturePage } from './pages/ReceiptCapturePage'
import { LocationsPage } from './pages/LocationsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { useBusinessStore } from './store/businessStore'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
})

function AppRoutes() {
  const profile = useBusinessStore((s) => s.profile)
  const showWizard = !profile?.setupCompleted

  return (
    <>
      <SetupWizard open={showWizard} onComplete={() => {}} />
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="reports" element={<ReportingPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="banking" element={<BankingPage />} />
          <Route path="crm" element={<CrmPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="payroll" element={<PayrollPage />} />
          <Route path="receipts" element={<ReceiptCapturePage />} />
          <Route path="locations" element={<LocationsPage />} />
          <Route path="einvoice" element={<EInvoicePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider locale={viVN}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ConfigProvider>
    </QueryClientProvider>
  )
}

export default App
