import { useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Layout as AntLayout, Menu } from 'antd'
import {
  HomeOutlined,
  SwapOutlined,
  InboxOutlined,
  BarChartOutlined,
  BankOutlined,
  LineChartOutlined,
  TeamOutlined,
  SettingOutlined,
  FileTextOutlined,
} from '@ant-design/icons'
import { NotificationBell } from './NotificationBell'

const { Header, Content, Footer } = AntLayout

const NAV_ITEMS = [
  { key: '/', label: <Link to="/">Tổng quan</Link>, icon: <HomeOutlined /> },
  {
    key: '/transactions',
    label: <Link to="/transactions">Giao dịch</Link>,
    icon: <SwapOutlined />,
  },
  {
    key: '/inventory',
    label: <Link to="/inventory">Hàng tồn kho</Link>,
    icon: <InboxOutlined />,
  },
  {
    key: '/reports',
    label: <Link to="/reports">Báo cáo & Thuế</Link>,
    icon: <BarChartOutlined />,
  },
  {
    key: '/analytics',
    label: <Link to="/analytics">Phân tích</Link>,
    icon: <LineChartOutlined />,
  },
  {
    key: '/banking',
    label: <Link to="/banking">Ngân hàng</Link>,
    icon: <BankOutlined />,
  },
  {
    key: '/crm',
    label: <Link to="/crm">Khách hàng</Link>,
    icon: <TeamOutlined />,
  },
  {
    key: '/einvoice',
    label: <Link to="/einvoice">Hóa đơn điện tử</Link>,
    icon: <FileTextOutlined />,
  },
  {
    key: '/settings',
    label: <Link to="/settings">Cài đặt</Link>,
    icon: <SettingOutlined />,
  },
]

export function Layout() {
  const location = useLocation()
  const [notifOpen, setNotifOpen] = useState(false)

  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <Header style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '0 24px' }}>
        <Link
          to="/"
          style={{
            color: '#fff',
            textDecoration: 'none',
            fontWeight: 'bold',
            fontSize: '1.1rem',
            whiteSpace: 'nowrap',
          }}
        >
          VN Accounting
        </Link>
        <Menu
          theme="dark"
          mode="horizontal"
          selectedKeys={[location.pathname]}
          items={NAV_ITEMS}
          style={{ flex: 1, minWidth: 0 }}
        />
        <NotificationBell
          open={notifOpen}
          onOpen={() => setNotifOpen(true)}
          onClose={() => setNotifOpen(false)}
        />
      </Header>

      <Content style={{ padding: '24px 48px' }}>
        <Outlet />
      </Content>

      <Footer style={{ textAlign: 'center', color: '#666', fontSize: '0.875rem' }}>
        &copy; {new Date().getFullYear()} VN Household Accounting Lite
      </Footer>
    </AntLayout>
  )
}
