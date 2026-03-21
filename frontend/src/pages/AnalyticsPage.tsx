import { useMemo, useState } from 'react'
import {
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Dropdown,
  Modal,
  Progress,
  Row,
  Segmented,
  Select,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons'
import type { MenuProps } from 'antd'
import dayjs from 'dayjs'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTransactionStore } from '../store/transactionStore'
import { useBusinessStore } from '../store/businessStore'
import { useInventoryStore } from '../store/inventoryStore'
import { formatVND } from '../utils/currency'
import type { Transaction } from '../types'
import { SECTOR_RATES } from '../types'

const { Title, Text } = Typography
const { RangePicker } = DatePicker

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

const COLORS = ['#1677ff', '#52c41a', '#faad14', '#ff4d4f', '#722ed1', '#13c2c2', '#eb2f96']
const HEATMAP_COLORS = [
  '#fff1b8', '#ffe58f', '#ffd666', '#ffc53d', '#faad14',
  '#d48806', '#ad6800', '#874d00', '#613400',
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------


function getMonthLabel(ym: string) {
  const [y, m] = ym.split('-')
  return `T${m}/${y}`
}

function addDays(date: dayjs.Dayjs, n: number) {
  return date.add(n, 'day')
}

function formatAxisVND(v: number) {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}tỷ`
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(0)}tr`
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`
  return String(v)
}

function CustomTooltipVND({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: '#fff', border: '1px solid #f0f0f0', padding: '8px 12px', borderRadius: 6 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
      {payload.map((p: any, i: number) => (
        <div key={i} style={{ color: p.color, fontSize: 13 }}>
          {p.name}: {formatVND(p.value)}
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Cash flow forecast helpers
// ---------------------------------------------------------------------------

type ForecastDays = 30 | 60 | 90

function buildForecastData(transactions: Transaction[], days: ForecastDays) {
  const today = dayjs()
  const startLookback = today.subtract(90, 'day')
  const recent = transactions.filter((t) => dayjs(t.date).isAfter(startLookback))

  // Daily averages from last 90 days
  const revenueTotal = recent.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const expenseTotal = recent.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const lookbackDays = 90
  const avgDailyRevenue = revenueTotal / lookbackDays
  const avgDailyExpense = expenseTotal / lookbackDays

  // Running cash balance from actual transactions (last 30 days actuals + forecast)
  const result: { date: string; thu: number; chi: number; soDu: number; loai: 'actual' | 'forecast' }[] = []

  let runningBalance = 0
  // Actuals for last 30 days
  for (let i = 29; i >= 0; i--) {
    const d = today.subtract(i, 'day')
    const ds = d.format('YYYY-MM-DD')
    const dayTxns = transactions.filter((t) => t.date === ds)
    const thu = dayTxns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
    const chi = dayTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
    runningBalance += thu - chi
    result.push({ date: d.format('DD/MM'), thu, chi, soDu: runningBalance, loai: 'actual' })
  }

  // Forecast
  for (let i = 1; i <= days; i++) {
    const d = addDays(today, i)
    // Simple linear trend with small random variation
    const thu = Math.round(avgDailyRevenue * (0.9 + Math.random() * 0.2))
    const chi = Math.round(avgDailyExpense * (0.9 + Math.random() * 0.2))
    runningBalance += thu - chi
    result.push({ date: d.format('DD/MM'), thu, chi, soDu: runningBalance, loai: 'forecast' })
  }

  return result
}

// ---------------------------------------------------------------------------
// Revenue vs Expense trend
// ---------------------------------------------------------------------------

type TrendPeriod = 'monthly' | 'quarterly' | 'ytd'

function buildTrendData(transactions: Transaction[], period: TrendPeriod) {
  if (period === 'ytd') {
    // Month by month for current year
    const year = dayjs().year()
    const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
    return months.map((ym) => {
      const txns = transactions.filter((t) => t.date.startsWith(ym))
      const thu = txns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
      const chi = txns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
      return { period: getMonthLabel(ym), thu, chi, loi_nhuan: thu - chi }
    })
  }

  if (period === 'monthly') {
    // Last 12 months
    const months: string[] = []
    for (let i = 11; i >= 0; i--) months.push(dayjs().subtract(i, 'month').format('YYYY-MM'))
    return months.map((ym) => {
      const txns = transactions.filter((t) => t.date.startsWith(ym))
      const thu = txns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
      const chi = txns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
      return { period: getMonthLabel(ym), thu, chi, loi_nhuan: thu - chi }
    })
  }

  // quarterly - last 8 quarters
  const quarters: string[] = []
  for (let i = 7; i >= 0; i--) {
    const d = dayjs().subtract(i * 3, 'month')
    quarters.push(`${d.year()}-Q${Math.ceil((d.month() + 1) / 3)}`)
  }
  const qMap = new Map<string, { thu: number; chi: number }>()
  transactions.forEach((t) => {
    const d = dayjs(t.date)
    const q = `${d.year()}-Q${Math.ceil((d.month() + 1) / 3)}`
    if (!quarters.includes(q)) return
    const cur = qMap.get(q) ?? { thu: 0, chi: 0 }
    if (t.type === 'revenue') cur.thu += t.amount
    else cur.chi += t.amount
    qMap.set(q, cur)
  })
  return quarters.map((q) => {
    const cur = qMap.get(q) ?? { thu: 0, chi: 0 }
    return { period: q, thu: cur.thu, chi: cur.chi, loi_nhuan: cur.thu - cur.chi }
  })
}

// ---------------------------------------------------------------------------
// Profitability heatmap by category
// ---------------------------------------------------------------------------

function buildCategoryData(transactions: Transaction[]) {
  const map = new Map<string, { thu: number; chi: number; count: number }>()
  transactions.forEach((t) => {
    const key = t.category
    const cur = map.get(key) ?? { thu: 0, chi: 0, count: 0 }
    if (t.type === 'revenue') cur.thu += t.amount
    else cur.chi += t.amount
    cur.count++
    map.set(key, cur)
  })
  return Array.from(map.entries())
    .map(([category, { thu, chi, count }]) => ({
      category,
      thu,
      chi,
      loi_nhuan: thu - chi,
      count,
    }))
    .sort((a, b) => b.loi_nhuan - a.loi_nhuan)
}

// ---------------------------------------------------------------------------
// Top products by revenue potential (inventory-based)
// ---------------------------------------------------------------------------

function buildTopProductsData(items: import('../types').InventoryItem[]) {
  return items
    .filter((item) => item.sellPrice > 0)
    .map((item) => ({
      name: item.name.length > 20 ? item.name.slice(0, 18) + '…' : item.name,
      fullName: item.name,
      sku: item.sku,
      margin: item.sellPrice - item.costPrice,
      sellPrice: item.sellPrice,
      quantity: item.quantity,
      revenue: item.sellPrice * item.quantity,
      profit: (item.sellPrice - item.costPrice) * item.quantity,
    }))
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 8)
}

// ---------------------------------------------------------------------------
// Tax liability
// ---------------------------------------------------------------------------

function buildTaxData(transactions: Transaction[], sector: string | undefined) {
  const rates = SECTOR_RATES[sector as keyof typeof SECTOR_RATES] ?? { vat: 1, pit: 0.5 }
  const months: string[] = []
  for (let i = 5; i >= 0; i--) months.push(dayjs().subtract(i, 'month').format('YYYY-MM'))

  return months.map((ym) => {
    const txns = transactions.filter((t) => t.date.startsWith(ym) && t.type === 'revenue')
    const revenue = txns.reduce((s, t) => s + t.amount, 0)
    const vat = Math.round((revenue * rates.vat) / 100)
    const pit = Math.round((revenue * rates.pit) / 100)
    return { period: getMonthLabel(ym), revenue, vat, pit, total: vat + pit }
  })
}

// ---------------------------------------------------------------------------
// Business health score
// ---------------------------------------------------------------------------

interface HealthScore {
  score: number
  grade: 'A' | 'B' | 'C' | 'D' | 'F'
  color: string
  metrics: { name: string; value: number; max: number; detail: string }[]
}

function computeHealthScore(transactions: Transaction[]): HealthScore {
  const now = dayjs()
  const thisMonth = now.format('YYYY-MM')
  const lastMonth = now.subtract(1, 'month').format('YYYY-MM')

  const txThis = transactions.filter((t) => t.date.startsWith(thisMonth))
  const txLast = transactions.filter((t) => t.date.startsWith(lastMonth))

  const revThis = txThis.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const revLast = txLast.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const expThis = txThis.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  // Revenue growth (0-25)
  const revGrowth = revLast > 0 ? ((revThis - revLast) / revLast) * 100 : 0
  const revGrowthScore = Math.min(25, Math.max(0, 12.5 + revGrowth * 0.5))

  // Profit margin (0-25)
  const margin = revThis > 0 ? ((revThis - expThis) / revThis) * 100 : 0
  const marginScore = Math.min(25, Math.max(0, margin * 0.5))

  // Expense ratio (0-25)
  const expRatio = revThis > 0 ? (expThis / revThis) * 100 : 100
  const expScore = Math.min(25, Math.max(0, 25 - (expRatio - 40) * 0.5))

  // Transaction frequency (0-25)
  const txCount = txThis.length
  const freqScore = Math.min(25, txCount * 2.5)

  const total = Math.round(revGrowthScore + marginScore + expScore + freqScore)
  const grade: HealthScore['grade'] =
    total >= 85 ? 'A' : total >= 70 ? 'B' : total >= 55 ? 'C' : total >= 40 ? 'D' : 'F'
  const color =
    grade === 'A' ? '#52c41a' : grade === 'B' ? '#1677ff' : grade === 'C' ? '#faad14' : grade === 'D' ? '#ff7a00' : '#ff4d4f'

  return {
    score: total,
    grade,
    color,
    metrics: [
      {
        name: 'Tăng trưởng doanh thu',
        value: Math.round(revGrowthScore),
        max: 25,
        detail: `${revGrowth >= 0 ? '+' : ''}${revGrowth.toFixed(1)}% so với tháng trước`,
      },
      {
        name: 'Biên lợi nhuận',
        value: Math.round(marginScore),
        max: 25,
        detail: `${margin.toFixed(1)}% biên lợi nhuận tháng này`,
      },
      {
        name: 'Kiểm soát chi phí',
        value: Math.round(expScore),
        max: 25,
        detail: `Chi phí chiếm ${expRatio.toFixed(1)}% doanh thu`,
      },
      {
        name: 'Hoạt động kinh doanh',
        value: Math.round(freqScore),
        max: 25,
        detail: `${txCount} giao dịch tháng này`,
      },
    ],
  }
}

// ---------------------------------------------------------------------------
// Export helpers
// ---------------------------------------------------------------------------

function exportToXLSX(
  trendData: ReturnType<typeof buildTrendData>,
  taxData: ReturnType<typeof buildTaxData>,
  catData: ReturnType<typeof buildCategoryData>,
  dateRange: [dayjs.Dayjs, dayjs.Dayjs],
) {
  const wb = XLSX.utils.book_new()

  const trendSheet = XLSX.utils.json_to_sheet(
    trendData.map((r) => ({
      'Kỳ': r.period,
      'Doanh thu (VND)': r.thu,
      'Chi phí (VND)': r.chi,
      'Lợi nhuận (VND)': r.loi_nhuan,
    })),
  )
  XLSX.utils.book_append_sheet(wb, trendSheet, 'Xu hướng')

  const taxSheet = XLSX.utils.json_to_sheet(
    taxData.map((r) => ({
      'Tháng': r.period,
      'Doanh thu (VND)': r.revenue,
      'VAT (VND)': r.vat,
      'Thuế TNCN (VND)': r.pit,
      'Tổng thuế (VND)': r.total,
    })),
  )
  XLSX.utils.book_append_sheet(wb, taxSheet, 'Thuế')

  const catSheet = XLSX.utils.json_to_sheet(
    catData.map((r) => ({
      'Danh mục': r.category,
      'Doanh thu (VND)': r.thu,
      'Chi phí (VND)': r.chi,
      'Lợi nhuận (VND)': r.loi_nhuan,
    })),
  )
  XLSX.utils.book_append_sheet(wb, catSheet, 'Danh mục')

  XLSX.writeFile(wb, `bao-cao-phan-tich-${dateRange[0].format('YYYYMMDD')}-${dateRange[1].format('YYYYMMDD')}.xlsx`)
}

function exportToPDF(
  trendData: ReturnType<typeof buildTrendData>,
  taxData: ReturnType<typeof buildTaxData>,
  health: HealthScore,
  dateRange: [dayjs.Dayjs, dayjs.Dayjs],
) {
  const doc = new jsPDF()
  doc.setFont('helvetica')
  doc.setFontSize(16)
  doc.text('Bao Cao Phan Tich Tai Chinh', 14, 20)
  doc.setFontSize(11)
  doc.text(
    `Tu: ${dateRange[0].format('DD/MM/YYYY')} - Den: ${dateRange[1].format('DD/MM/YYYY')}`,
    14,
    30,
  )

  doc.setFontSize(13)
  doc.text(`Diem Suc Khoe Kinh Doanh: ${health.score}/100 (${health.grade})`, 14, 42)

  autoTable(doc, {
    startY: 50,
    head: [['Ky', 'Doanh thu', 'Chi phi', 'Loi nhuan']],
    body: trendData.map((r) => [r.period, formatVND(r.thu), formatVND(r.chi), formatVND(r.loi_nhuan)]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [22, 119, 255] },
  })

  const y2 = (doc as any).lastAutoTable.finalY + 10
  doc.setFontSize(13)
  doc.text('Thue Hang Thang', 14, y2)

  autoTable(doc, {
    startY: y2 + 6,
    head: [['Thang', 'Doanh thu', 'VAT', 'Thue TNCN', 'Tong']],
    body: taxData.map((r) => [r.period, formatVND(r.revenue), formatVND(r.vat), formatVND(r.pit), formatVND(r.total)]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [82, 196, 26] },
  })

  doc.save(`bao-cao-phan-tich-${dateRange[0].format('YYYYMMDD')}-${dateRange[1].format('YYYYMMDD')}.pdf`)
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function AnalyticsPage() {
  const transactions = useTransactionStore((s) => s.transactions)
  const profile = useBusinessStore((s) => s.profile)
  const inventoryItems = useInventoryStore((s) => s.items)

  const [forecastDays, setForecastDays] = useState<ForecastDays>(30)
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>('monthly')
  const [loading] = useState(false)
  const [healthModalOpen, setHealthModalOpen] = useState(false)
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs]>([
    dayjs().subtract(6, 'month'),
    dayjs(),
  ])

  const filteredTxns = useMemo(() => {
    return transactions.filter((t) => {
      const d = dayjs(t.date)
      return d.isAfter(dateRange[0].subtract(1, 'day')) && d.isBefore(dateRange[1].add(1, 'day'))
    })
  }, [transactions, dateRange])

  const forecastData = useMemo(() => buildForecastData(transactions, forecastDays), [transactions, forecastDays])
  const trendData = useMemo(() => buildTrendData(filteredTxns, trendPeriod), [filteredTxns, trendPeriod])
  const categoryData = useMemo(() => buildCategoryData(filteredTxns), [filteredTxns])
  const taxData = useMemo(() => buildTaxData(filteredTxns, profile?.sector), [filteredTxns, profile?.sector])
  const health = useMemo(() => computeHealthScore(transactions), [transactions])
  const topProductsData = useMemo(() => buildTopProductsData(inventoryItems), [inventoryItems])

  // Summary stats
  const totalRevenue = filteredTxns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const totalExpense = filteredTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const totalProfit = totalRevenue - totalExpense

  const exportMenuItems: MenuProps['items'] = [
    {
      key: 'xlsx',
      icon: <FileExcelOutlined />,
      label: 'Xuất Excel (.xlsx)',
      onClick: () => exportToXLSX(trendData, taxData, categoryData, dateRange),
    },
    {
      key: 'pdf',
      icon: <FilePdfOutlined />,
      label: 'Xuất PDF (.pdf)',
      onClick: () => exportToPDF(trendData, taxData, health, dateRange),
    },
  ]

  return (
    <div>
      {/* Header */}
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>Phân tích & Dự báo</Title>
          <Text type="secondary">Thông tin chi tiết về sức khoẻ tài chính doanh nghiệp</Text>
        </Col>
        <Col>
          <Space wrap>
            <RangePicker
              value={dateRange}
              onChange={(vals) => vals && setDateRange([vals[0]!, vals[1]!])}
              format="DD/MM/YYYY"
              allowClear={false}
            />
            <Dropdown menu={{ items: exportMenuItems }} placement="bottomRight">
              <Button icon={<DownloadOutlined />} type="primary">
                Xuất báo cáo
              </Button>
            </Dropdown>
          </Space>
        </Col>
      </Row>

      {/* Summary cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            {loading ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title="Tổng doanh thu"
                value={totalRevenue}
                formatter={(v) => formatVND(Number(v))}
                valueStyle={{ color: '#52c41a' }}
                prefix={<ArrowUpOutlined />}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            {loading ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title="Tổng chi phí"
                value={totalExpense}
                formatter={(v) => formatVND(Number(v))}
                valueStyle={{ color: '#ff4d4f' }}
                prefix={<ArrowDownOutlined />}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            {loading ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title="Lợi nhuận"
                value={totalProfit}
                formatter={(v) => formatVND(Number(v))}
                valueStyle={{ color: totalProfit >= 0 ? '#1677ff' : '#ff4d4f' }}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card
            hoverable
            onClick={() => setHealthModalOpen(true)}
            style={{ cursor: 'pointer', borderColor: health.color }}
          >
            {loading ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title={
                  <Space>
                    Sức khoẻ kinh doanh
                    <Tooltip title="Nhấn để xem chi tiết">
                      <InfoCircleOutlined />
                    </Tooltip>
                  </Space>
                }
                value={health.score}
                suffix={`/ 100 (${health.grade})`}
                valueStyle={{ color: health.color }}
              />
            )}
          </Card>
        </Col>
      </Row>

      {/* Cash flow forecast */}
      <Card
        title="Dự báo dòng tiền"
        extra={
          <Segmented
            value={forecastDays}
            onChange={(v) => setForecastDays(v as ForecastDays)}
            options={[
              { label: '30 ngày', value: 30 },
              { label: '60 ngày', value: 60 },
              { label: '90 ngày', value: 90 },
            ]}
          />
        }
        style={{ marginBottom: 24 }}
      >
        {loading ? (
          <Skeleton active paragraph={{ rows: 4 }} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: 600 }}>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={forecastData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11 }}
                    interval={Math.floor(forecastData.length / 10)}
                  />
                  <YAxis tickFormatter={formatAxisVND} tick={{ fontSize: 11 }} />
                  <RechartsTooltip content={<CustomTooltipVND />} />
                  <Legend formatter={(v) => v === 'soDu' ? 'Số dư' : v === 'thu' ? 'Thu' : 'Chi'} />
                  <Area
                    type="monotone"
                    dataKey="thu"
                    name="thu"
                    stroke="#52c41a"
                    fill="#f6ffed"
                    strokeWidth={1.5}
                  />
                  <Area
                    type="monotone"
                    dataKey="chi"
                    name="chi"
                    stroke="#ff4d4f"
                    fill="#fff1f0"
                    strokeWidth={1.5}
                  />
                  <Line
                    type="monotone"
                    dataKey="soDu"
                    name="soDu"
                    stroke="#1677ff"
                    strokeWidth={2}
                    dot={false}
                    strokeDasharray="0"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
        <Text type="secondary" style={{ fontSize: 12 }}>
          Đường nét liền = thực tế · Nét đứt = dự báo dựa trên xu hướng 90 ngày qua
        </Text>
      </Card>

      {/* Revenue vs Expense trend */}
      <Card
        title="Xu hướng doanh thu & chi phí"
        extra={
          <Select
            value={trendPeriod}
            onChange={(v) => setTrendPeriod(v)}
            style={{ width: 160 }}
            options={[
              { value: 'monthly', label: '12 tháng gần nhất' },
              { value: 'quarterly', label: '8 quý gần nhất' },
              { value: 'ytd', label: 'Năm hiện tại' },
            ]}
          />
        }
        style={{ marginBottom: 24 }}
      >
        {loading ? (
          <Skeleton active paragraph={{ rows: 4 }} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: 500 }}>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={trendData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={formatAxisVND} tick={{ fontSize: 11 }} />
                  <RechartsTooltip content={<CustomTooltipVND />} />
                  <Legend
                    formatter={(v) =>
                      v === 'thu' ? 'Doanh thu' : v === 'chi' ? 'Chi phí' : 'Lợi nhuận'
                    }
                  />
                  <Bar dataKey="thu" name="thu" fill="#52c41a" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="chi" name="chi" fill="#ff4d4f" radius={[2, 2, 0, 0]} />
                  <Line
                    type="monotone"
                    dataKey="loi_nhuan"
                    name="loi_nhuan"
                    stroke="#1677ff"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </Card>

      {/* Top-selling products */}
      <Card title="Sản phẩm bán chạy nhất (theo lợi nhuận tiềm năng)" style={{ marginBottom: 24 }}>
        {loading ? (
          <Skeleton active paragraph={{ rows: 4 }} />
        ) : topProductsData.length === 0 ? (
          <Text type="secondary">Chưa có dữ liệu sản phẩm trong kho</Text>
        ) : (
          <Row gutter={[16, 16]}>
            <Col xs={24} lg={14}>
              <div style={{ overflowX: 'auto' }}>
                <div style={{ minWidth: 400 }}>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                      data={topProductsData}
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis type="number" tickFormatter={formatAxisVND} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        tick={{ fontSize: 11 }}
                        width={130}
                      />
                      <RechartsTooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null
                          const d = payload[0].payload
                          return (
                            <div style={{ background: '#fff', border: '1px solid #f0f0f0', padding: '8px 12px', borderRadius: 6 }}>
                              <div style={{ fontWeight: 600, marginBottom: 4 }}>{d.fullName}</div>
                              <div style={{ fontSize: 13 }}>SKU: {d.sku}</div>
                              <div style={{ fontSize: 13 }}>Giá bán: {formatVND(d.sellPrice)}</div>
                              <div style={{ fontSize: 13 }}>Lợi nhuận/đơn vị: {formatVND(d.margin)}</div>
                              <div style={{ fontSize: 13 }}>Tồn kho: {d.quantity}</div>
                              <div style={{ fontSize: 13, color: '#52c41a' }}>Lợi nhuận tiềm năng: {formatVND(d.profit)}</div>
                            </div>
                          )
                        }}
                      />
                      <Bar dataKey="profit" name="Lợi nhuận tiềm năng" radius={[0, 2, 2, 0]}>
                        {topProductsData.map((_, index) => (
                          <Cell key={index} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Col>
            <Col xs={24} lg={10}>
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={topProductsData}
                    dataKey="revenue"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={(props) =>
                      `${(props as { name?: string }).name ?? ''} ${((props.percent ?? 0) * 100).toFixed(0)}%`
                    }
                    labelLine={false}
                  >
                    {topProductsData.map((_, index) => (
                      <Cell key={index} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip formatter={(v) => formatVND(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
            </Col>
          </Row>
        )}
        <Text type="secondary" style={{ fontSize: 12 }}>
          Xếp hạng theo lợi nhuận tiềm năng (biên lợi nhuận × tồn kho). Cập nhật theo dữ liệu kho hàng.
        </Text>
      </Card>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {/* Profitability heatmap / chart by category */}
        <Col xs={24} lg={14}>
          <Card title="Lợi nhuận theo danh mục">
            {loading ? (
              <Skeleton active paragraph={{ rows: 4 }} />
            ) : categoryData.length === 0 ? (
              <Text type="secondary">Chưa có dữ liệu danh mục</Text>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <div style={{ minWidth: 400 }}>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                      data={categoryData.slice(0, 8)}
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis type="number" tickFormatter={formatAxisVND} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="category"
                        tick={{ fontSize: 11 }}
                        width={120}
                      />
                      <RechartsTooltip content={<CustomTooltipVND />} />
                      <Bar dataKey="loi_nhuan" name="Lợi nhuận" radius={[0, 2, 2, 0]}>
                        {categoryData.slice(0, 8).map((entry, index) => (
                          <Cell
                            key={index}
                            fill={
                              entry.loi_nhuan >= 0
                                ? HEATMAP_COLORS[
                                    Math.min(
                                      Math.floor(
                                        (entry.loi_nhuan /
                                          Math.max(1, ...categoryData.map((c) => c.loi_nhuan))) *
                                          (HEATMAP_COLORS.length - 1),
                                      ),
                                      HEATMAP_COLORS.length - 1,
                                    )
                                  ]
                                : '#ff4d4f'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </Card>
        </Col>

        {/* Category pie */}
        <Col xs={24} lg={10}>
          <Card title="Phân bổ doanh thu theo danh mục">
            {loading ? (
              <Skeleton active paragraph={{ rows: 4 }} />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={categoryData.filter((c) => c.thu > 0)}
                    dataKey="thu"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={(props) =>
                      `${(props as {category?: string}).category ?? ''} ${((props.percent ?? 0) * 100).toFixed(0)}%`
                    }
                    labelLine={false}
                  >
                    {categoryData
                      .filter((c) => c.thu > 0)
                      .map((_, index) => (
                        <Cell key={index} fill={COLORS[index % COLORS.length]} />
                      ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(v) => formatVND(Number(v))}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
      </Row>

      {/* Tax liability tracker */}
      <Card title="Theo dõi nghĩa vụ thuế (6 tháng gần nhất)" style={{ marginBottom: 24 }}>
        {loading ? (
          <Skeleton active paragraph={{ rows: 4 }} />
        ) : (
          <>
            <Table
              dataSource={taxData}
              rowKey="period"
              pagination={false}
              size="small"
              scroll={{ x: true }}
              columns={[
                { title: 'Tháng', dataIndex: 'period', width: 100 },
                {
                  title: 'Doanh thu',
                  dataIndex: 'revenue',
                  render: (v: number) => formatVND(v),
                  align: 'right',
                },
                {
                  title: 'VAT',
                  dataIndex: 'vat',
                  render: (v: number) => (
                    <Tag color="blue">{formatVND(v)}</Tag>
                  ),
                  align: 'right',
                },
                {
                  title: 'Thuế TNCN',
                  dataIndex: 'pit',
                  render: (v: number) => (
                    <Tag color="orange">{formatVND(v)}</Tag>
                  ),
                  align: 'right',
                },
                {
                  title: 'Tổng thuế',
                  dataIndex: 'total',
                  render: (v: number) => (
                    <Text strong style={{ color: '#ff4d4f' }}>
                      {formatVND(v)}
                    </Text>
                  ),
                  align: 'right',
                },
              ]}
            />
            <div style={{ marginTop: 12 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Tỷ lệ thuế khoán theo Thông tư 88/2021/TT-BTC —{' '}
                {profile?.sector ? `ngành ${profile.sector}` : 'ngành thương mại (mặc định)'}
              </Text>
            </div>
          </>
        )}
      </Card>

      {/* Business health drill-down modal */}
      <Modal
        title={
          <Space>
            <span>Sức khoẻ kinh doanh</span>
            <Tag color={health.color}>{health.grade} — {health.score}/100</Tag>
          </Space>
        }
        open={healthModalOpen}
        onCancel={() => setHealthModalOpen(false)}
        footer={<Button onClick={() => setHealthModalOpen(false)}>Đóng</Button>}
        width={520}
      >
        <Row gutter={[0, 16]} style={{ marginTop: 8 }}>
          {health.metrics.map((m) => (
            <Col key={m.name} span={24}>
              <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 4 }}>
                <Text strong>{m.name}</Text>
                <Text type="secondary">{m.value}/{m.max}</Text>
              </Space>
              <Progress
                percent={Math.round((m.value / m.max) * 100)}
                size="small"
                strokeColor={
                  m.value / m.max >= 0.7
                    ? '#52c41a'
                    : m.value / m.max >= 0.4
                    ? '#faad14'
                    : '#ff4d4f'
                }
                showInfo={false}
              />
              <Text type="secondary" style={{ fontSize: 12 }}>{m.detail}</Text>
              <Divider style={{ margin: '12px 0 0' }} />
            </Col>
          ))}
        </Row>
        <div style={{ marginTop: 8 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Điểm được tính dựa trên: tăng trưởng doanh thu, biên lợi nhuận, kiểm soát chi phí,
            và tần suất hoạt động trong tháng hiện tại.
          </Text>
        </div>
      </Modal>
    </div>
  )
}
