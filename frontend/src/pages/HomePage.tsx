import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Alert,
  Button,
  Card,
  Col,
  Progress,
  Row,
  Space,
  Statistic,
  Table,
  Typography,
} from 'antd'
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  BarChartOutlined,
  ExclamationCircleOutlined,
  SwapOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTransactionStore } from '../store/transactionStore'
import { useInventoryStore } from '../store/inventoryStore'
import { useBusinessStore } from '../store/businessStore'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatVND } from '../utils/currency'
import { SECTOR_RATES } from '../types'

const { Title, Text } = Typography

function formatAxisVND(v: number) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(0)}tr`
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`
  return String(v)
}

export function HomePage() {
  useDocumentTitle('Tổng quan')

  const transactions = useTransactionStore((s) => s.transactions)
  const inventory = useInventoryStore((s) => s.items)
  const profile = useBusinessStore((s) => s.profile)

  const today = dayjs()
  const thisMonth = today.format('YYYY-MM')
  const lastMonth = today.subtract(1, 'month').format('YYYY-MM')
  const thisYear = today.year()

  const txThisMonth = transactions.filter((t) => t.date.startsWith(thisMonth))
  const txLastMonth = transactions.filter((t) => t.date.startsWith(lastMonth))

  const revenueThisMonth = txThisMonth.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const expenseThisMonth = txThisMonth.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const profitThisMonth = revenueThisMonth - expenseThisMonth

  const revenueLastMonth = txLastMonth.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const expenseLastMonth = txLastMonth.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  const revenueChange = revenueLastMonth > 0 ? ((revenueThisMonth - revenueLastMonth) / revenueLastMonth) * 100 : 0
  const expenseChange = expenseLastMonth > 0 ? ((expenseThisMonth - expenseLastMonth) / expenseLastMonth) * 100 : 0

  const rates = SECTOR_RATES[profile?.sector as keyof typeof SECTOR_RATES] ?? { vat: 1, pit: 0.5 }
  const estimatedTax = Math.round((revenueThisMonth * (rates.vat + rates.pit)) / 100)

  const dailyTrend = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = today.subtract(6 - i, 'day')
      const ds = d.format('YYYY-MM-DD')
      const dayTxns = transactions.filter((t) => t.date === ds)
      return {
        date: d.format('DD/MM'),
        thu: dayTxns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0),
        chi: dayTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
      }
    })
  }, [transactions, today])

  const topExpenseCategories = useMemo(() => {
    const map = new Map<string, number>()
    txThisMonth
      .filter((t) => t.type === 'expense')
      .forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount))
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [txThisMonth])

  const totalExpenseForCategories = topExpenseCategories.reduce((s, [, v]) => s + v, 0)

  const lowStockItems = inventory.filter((item) => item.quantity <= 5)

  const recentTxns = [...transactions]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)

  const monthlyPL = useMemo(() => {
    return Array.from({ length: today.month() + 1 }, (_, i) => {
      const ym = `${thisYear}-${String(i + 1).padStart(2, '0')}`
      const txns = transactions.filter((t) => t.date.startsWith(ym))
      const thu = txns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
      const chi = txns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
      return { period: `T${i + 1}`, thu, chi, loi_nhuan: thu - chi }
    })
  }, [transactions, thisYear, today])

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>
            {profile?.businessName ?? 'Tổng quan'}
          </Title>
          <Text type="secondary">
            {today.format('dddd, DD/MM/YYYY')} — Tháng {today.format('MM/YYYY')}
          </Text>
        </Col>
        <Col>
          <Space>
            <Link to="/transactions">
              <Button icon={<SwapOutlined />}>Thêm giao dịch</Button>
            </Link>
            <Link to="/reports">
              <Button icon={<BarChartOutlined />} type="primary">
                Xem báo cáo
              </Button>
            </Link>
          </Space>
        </Col>
      </Row>

      {lowStockItems.length > 0 && (
        <Alert
          message={`Cảnh báo tồn kho thấp: ${lowStockItems.length} mặt hàng sắp hết`}
          description={
            lowStockItems.slice(0, 3).map((i) => i.name).join(', ') +
            (lowStockItems.length > 3 ? ` và ${lowStockItems.length - 3} mặt hàng khác` : '')
          }
          type="warning"
          showIcon
          icon={<WarningOutlined />}
          style={{ marginBottom: 24 }}
          action={
            <Link to="/inventory">
              <Button size="small">Xem kho</Button>
            </Link>
          }
        />
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Doanh thu tháng này"
              value={revenueThisMonth}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#52c41a' }}
              prefix={<ArrowUpOutlined />}
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              {revenueChange >= 0 ? '+' : ''}{revenueChange.toFixed(0)}% so với tháng trước
            </Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Chi phí tháng này"
              value={expenseThisMonth}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<ArrowDownOutlined />}
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              {expenseChange >= 0 ? '+' : ''}{expenseChange.toFixed(0)}% so với tháng trước
            </Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Lợi nhuận tháng này"
              value={profitThisMonth}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: profitThisMonth >= 0 ? '#1677ff' : '#ff4d4f' }}
            />
            {revenueThisMonth > 0 && (
              <Progress
                percent={Math.min(100, Math.max(0, Math.round((profitThisMonth / revenueThisMonth) * 100)))}
                size="small"
                strokeColor={profitThisMonth >= 0 ? '#1677ff' : '#ff4d4f'}
                showInfo={false}
                style={{ marginTop: 8 }}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Thuế ước tính"
              value={estimatedTax}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#faad14' }}
              prefix={<ExclamationCircleOutlined />}
            />
            <Text type="secondary" style={{ fontSize: 11 }}>
              VAT {rates.vat}% + TNCN {rates.pit}%
            </Text>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} lg={14}>
          <Card title="Doanh thu & chi phí 7 ngày qua">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={dailyTrend} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={formatAxisVND} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatVND(Number(v))} labelFormatter={(l) => `Ngày ${l}`} />
                <Legend formatter={(v) => (v === 'thu' ? 'Doanh thu' : 'Chi phí')} />
                <Area type="monotone" dataKey="thu" name="thu" stroke="#52c41a" fill="#f6ffed" strokeWidth={2} />
                <Area type="monotone" dataKey="chi" name="chi" stroke="#ff4d4f" fill="#fff1f0" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="Top chi phí tháng này" style={{ height: '100%' }}>
            {topExpenseCategories.length === 0 ? (
              <Text type="secondary">Chưa có chi phí tháng này</Text>
            ) : (
              topExpenseCategories.map(([cat, amt]) => (
                <div key={cat} style={{ marginBottom: 10 }}>
                  <Row justify="space-between" style={{ marginBottom: 2 }}>
                    <Col><Text style={{ fontSize: 13 }}>{cat}</Text></Col>
                    <Col><Text strong style={{ fontSize: 13 }}>{formatVND(amt)}</Text></Col>
                  </Row>
                  <Progress
                    percent={
                      totalExpenseForCategories > 0
                        ? Math.round((amt / totalExpenseForCategories) * 100)
                        : 0
                    }
                    size="small"
                    showInfo={false}
                  />
                </div>
              ))
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card title={`Lãi/lỗ hàng tháng ${thisYear}`}>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={monthlyPL} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={formatAxisVND} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatVND(Number(v))} />
                <Legend
                  formatter={(v) =>
                    v === 'thu' ? 'Doanh thu' : v === 'chi' ? 'Chi phí' : 'Lợi nhuận'
                  }
                />
                <Area type="monotone" dataKey="thu" name="thu" stroke="#52c41a" fill="#f6ffed" strokeWidth={1.5} />
                <Area type="monotone" dataKey="chi" name="chi" stroke="#ff4d4f" fill="#fff1f0" strokeWidth={1.5} />
                <Area type="monotone" dataKey="loi_nhuan" name="loi_nhuan" stroke="#1677ff" fill="#e6f4ff" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card
            title="Giao dịch gần đây"
            extra={
              <Link to="/transactions">
                <Button type="link" size="small">Xem tất cả</Button>
              </Link>
            }
          >
            <Table
              dataSource={recentTxns}
              rowKey="id"
              size="small"
              pagination={false}
              columns={[
                { title: 'Mô tả', dataIndex: 'description', ellipsis: true },
                {
                  title: 'Số tiền',
                  dataIndex: 'amount',
                  align: 'right' as const,
                  render: (v: number, row: { type: string }) => (
                    <Text style={{ color: row.type === 'revenue' ? '#52c41a' : '#ff4d4f', fontWeight: 600, fontSize: 13 }}>
                      {row.type === 'revenue' ? '+' : '-'}{formatVND(v)}
                    </Text>
                  ),
                },
                {
                  title: 'Ngày',
                  dataIndex: 'date',
                  render: (v: string) => dayjs(v).format('DD/MM'),
                  width: 60,
                },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}
