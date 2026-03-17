import { useMemo, useState } from 'react'
import {
  Button,
  Card,
  Col,
  DatePicker,
  Row,
  Select,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  Space,
  Divider,
  Alert,
  Dropdown,
} from 'antd'
import {
  DownloadOutlined,
  PrinterOutlined,
  BarChartOutlined,
  FileTextOutlined,
  InboxOutlined,
  CalculatorOutlined,
  FilePdfOutlined,
  FileExcelOutlined,
} from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import type { MenuProps } from 'antd'
import dayjs from 'dayjs'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { useTransactionStore } from '../store/transactionStore'
import { useInventoryStore } from '../store/inventoryStore'
import { formatVND } from '../utils/currency'
import type { Transaction } from '../types'
import { EXPENSE_CATEGORIES, REVENUE_CATEGORIES } from '../types'

const { Title, Text } = Typography
const { RangePicker } = DatePicker

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getMonthLabel(ym: string) {
  const [y, m] = ym.split('-')
  return `T${m}/${y}`
}

function getQuarterLabel(yq: string) {
  const [y, q] = yq.split('-Q')
  return `Q${q}/${y}`
}

function yearMonthOf(date: string) {
  return date.slice(0, 7) // 'YYYY-MM'
}

function yearQuarterOf(date: string) {
  const d = dayjs(date)
  return `${d.year()}-Q${Math.ceil((d.month() + 1) / 3)}`
}

type Period = 'monthly' | 'quarterly'

interface PeriodRow {
  period: string
  label: string
  revenue: number
  expense: number
  profit: number
}

function buildPLRows(transactions: Transaction[], period: Period): PeriodRow[] {
  const map = new Map<string, { revenue: number; expense: number }>()
  for (const t of transactions) {
    const key = period === 'monthly' ? yearMonthOf(t.date) : yearQuarterOf(t.date)
    const entry = map.get(key) ?? { revenue: 0, expense: 0 }
    if (t.type === 'revenue') entry.revenue += t.amount
    else entry.expense += t.amount
    map.set(key, entry)
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { revenue, expense }]) => ({
      period: key,
      label: period === 'monthly' ? getMonthLabel(key) : getQuarterLabel(key),
      revenue,
      expense,
      profit: revenue - expense,
    }))
}

// ---------------------------------------------------------------------------
// Export helpers
// ---------------------------------------------------------------------------

function downloadExcel(filename: string, sheetName: string, headers: string[], rows: (string | number)[][]) {
  const wsData = [headers, ...rows]
  const ws = XLSX.utils.aoa_to_sheet(wsData)

  // Style header row
  const headerRange = XLSX.utils.decode_range(ws['!ref'] ?? 'A1')
  for (let c = headerRange.s.c; c <= headerRange.e.c; c++) {
    const cellAddr = XLSX.utils.encode_cell({ r: 0, c })
    if (!ws[cellAddr]) continue
    ws[cellAddr].s = {
      font: { bold: true },
      fill: { fgColor: { rgb: 'D9E1F2' } },
      alignment: { horizontal: 'center' },
    }
  }

  // Auto column widths
  const colWidths = headers.map((h, i) => {
    const maxLen = Math.max(h.length, ...rows.map((r) => String(r[i] ?? '').length))
    return { wch: Math.min(maxLen + 2, 40) }
  })
  ws['!cols'] = colWidths

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  XLSX.writeFile(wb, filename)
}

function downloadPDF(filename: string, title: string, headers: string[], rows: (string | number)[][]) {
  const doc = new jsPDF({ orientation: 'landscape' })

  // Title
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(title, 14, 18)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`Ngày xuất: ${dayjs().format('DD/MM/YYYY HH:mm')}`, 14, 26)

  autoTable(doc, {
    head: [headers],
    body: rows.map((r) => r.map(String)),
    startY: 32,
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [41, 128, 185], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 245, 245] },
  })

  doc.save(filename)
}

function ExportMenu({ onExcel, onPdf, onPrint }: { onExcel: () => void; onPdf: () => void; onPrint: () => void }) {
  const items: MenuProps['items'] = [
    { key: 'excel', label: 'Xuất Excel (.xlsx)', icon: <FileExcelOutlined style={{ color: '#217346' }} /> },
    { key: 'pdf', label: 'Xuất PDF', icon: <FilePdfOutlined style={{ color: '#e74c3c' }} /> },
    { type: 'divider' },
    { key: 'print', label: 'In báo cáo', icon: <PrinterOutlined /> },
  ]
  const handleMenuClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'excel') onExcel()
    else if (key === 'pdf') onPdf()
    else if (key === 'print') onPrint()
  }
  return (
    <Dropdown menu={{ items, onClick: handleMenuClick }} placement="bottomRight">
      <Button icon={<DownloadOutlined />} size="small">
        Xuất báo cáo
      </Button>
    </Dropdown>
  )
}

// ---------------------------------------------------------------------------
// Tab: P&L Summary
// ---------------------------------------------------------------------------

function PLSummary({ transactions }: { transactions: Transaction[] }) {
  const [period, setPeriod] = useState<Period>('monthly')
  const [dateRange, setDateRange] = useState<[string, string] | null>(null)

  const filtered = useMemo(() => {
    if (!dateRange) return transactions
    const [from, to] = dateRange
    return transactions.filter((t) => t.date >= from && t.date <= to)
  }, [transactions, dateRange])

  const rows = useMemo(() => buildPLRows(filtered, period), [filtered, period])

  const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0)
  const totalExpense = rows.reduce((s, r) => s + r.expense, 0)
  const totalProfit = totalRevenue - totalExpense

  const columns: ColumnsType<PeriodRow> = [
    { title: 'Kỳ', dataIndex: 'label', key: 'label', width: 100 },
    {
      title: 'Doanh thu',
      dataIndex: 'revenue',
      key: 'revenue',
      align: 'right',
      render: (v: number) => <Text style={{ color: '#389e0d' }}>{formatVND(v)}</Text>,
    },
    {
      title: 'Chi phí',
      dataIndex: 'expense',
      key: 'expense',
      align: 'right',
      render: (v: number) => <Text style={{ color: '#cf1322' }}>{formatVND(v)}</Text>,
    },
    {
      title: 'Lợi nhuận',
      dataIndex: 'profit',
      key: 'profit',
      align: 'right',
      render: (v: number) => (
        <Text strong style={{ color: v >= 0 ? '#389e0d' : '#cf1322' }}>
          {formatVND(v)}
        </Text>
      ),
    },
  ]

  const exportExcel = () => {
    downloadExcel(
      `bao-cao-loi-nhuan-${period}.xlsx`,
      'Báo cáo L&L',
      ['Kỳ', 'Doanh thu (VND)', 'Chi phí (VND)', 'Lợi nhuận (VND)'],
      [
        ...rows.map((r) => [r.label, r.revenue, r.expense, r.profit]),
        ['Tổng cộng', totalRevenue, totalExpense, totalProfit],
      ],
    )
  }

  const exportPdf = () => {
    downloadPDF(
      `bao-cao-loi-nhuan-${period}.pdf`,
      `Báo cáo Lợi nhuận & Lỗ (${period === 'monthly' ? 'Theo tháng' : 'Theo quý'})`,
      ['Kỳ', 'Doanh thu (VND)', 'Chi phí (VND)', 'Lợi nhuận (VND)'],
      [
        ...rows.map((r) => [r.label, formatVND(r.revenue), formatVND(r.expense), formatVND(r.profit)]),
        ['Tổng cộng', formatVND(totalRevenue), formatVND(totalExpense), formatVND(totalProfit)],
      ],
    )
  }

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Col>
          <Space>
            <Text>Xem theo:</Text>
            <Select
              value={period}
              onChange={setPeriod}
              options={[
                { label: 'Tháng', value: 'monthly' },
                { label: 'Quý', value: 'quarterly' },
              ]}
              style={{ width: 120 }}
            />
            <RangePicker
              onChange={(_, strings) =>
                setDateRange(strings[0] && strings[1] ? [strings[0], strings[1]] : null)
              }
              placeholder={['Từ ngày', 'Đến ngày']}
            />
          </Space>
        </Col>
        <Col>
          <ExportMenu onExcel={exportExcel} onPdf={exportPdf} onPrint={() => window.print()} />
        </Col>
      </Row>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card>
            <Statistic
              title="Tổng doanh thu"
              value={totalRevenue}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#389e0d' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="Tổng chi phí"
              value={totalExpense}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="Lợi nhuận ròng"
              value={totalProfit}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: totalProfit >= 0 ? '#389e0d' : '#cf1322' }}
            />
          </Card>
        </Col>
      </Row>

      <Table
        dataSource={rows}
        columns={columns}
        rowKey="period"
        pagination={false}
        size="small"
        bordered
        summary={() => (
          <Table.Summary.Row>
            <Table.Summary.Cell index={0}>
              <Text strong>Tổng cộng</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={1} align="right">
              <Text strong style={{ color: '#389e0d' }}>{formatVND(totalRevenue)}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={2} align="right">
              <Text strong style={{ color: '#cf1322' }}>{formatVND(totalExpense)}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={3} align="right">
              <Text strong style={{ color: totalProfit >= 0 ? '#389e0d' : '#cf1322' }}>
                {formatVND(totalProfit)}
              </Text>
            </Table.Summary.Cell>
          </Table.Summary.Row>
        )}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tab: Cash Flow
// ---------------------------------------------------------------------------

interface CashFlowRow {
  month: string
  label: string
  inflow: number
  outflow: number
  net: number
  runningBalance: number
}

function CashFlow({ transactions }: { transactions: Transaction[] }) {
  const [dateRange, setDateRange] = useState<[string, string] | null>(null)

  const filtered = useMemo(() => {
    if (!dateRange) return transactions
    const [from, to] = dateRange
    return transactions.filter((t) => t.date >= from && t.date <= to)
  }, [transactions, dateRange])

  const rows = useMemo<CashFlowRow[]>(() => {
    const map = new Map<string, { inflow: number; outflow: number }>()
    for (const t of filtered) {
      const key = yearMonthOf(t.date)
      const entry = map.get(key) ?? { inflow: 0, outflow: 0 }
      if (t.type === 'revenue') entry.inflow += t.amount
      else entry.outflow += t.amount
      map.set(key, entry)
    }
    let balance = 0
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, { inflow, outflow }]) => {
        const net = inflow - outflow
        balance += net
        return { month: key, label: getMonthLabel(key), inflow, outflow, net, runningBalance: balance }
      })
  }, [filtered])

  const columns: ColumnsType<CashFlowRow> = [
    { title: 'Tháng', dataIndex: 'label', key: 'label', width: 100 },
    {
      title: 'Thu vào',
      dataIndex: 'inflow',
      key: 'inflow',
      align: 'right',
      render: (v: number) => <Text style={{ color: '#389e0d' }}>{formatVND(v)}</Text>,
    },
    {
      title: 'Chi ra',
      dataIndex: 'outflow',
      key: 'outflow',
      align: 'right',
      render: (v: number) => <Text style={{ color: '#cf1322' }}>{formatVND(v)}</Text>,
    },
    {
      title: 'Dòng tiền thuần',
      dataIndex: 'net',
      key: 'net',
      align: 'right',
      render: (v: number) => (
        <Tag color={v >= 0 ? 'green' : 'red'}>{formatVND(v)}</Tag>
      ),
    },
    {
      title: 'Số dư lũy kế',
      dataIndex: 'runningBalance',
      key: 'runningBalance',
      align: 'right',
      render: (v: number) => (
        <Text strong style={{ color: v >= 0 ? '#389e0d' : '#cf1322' }}>
          {formatVND(v)}
        </Text>
      ),
    },
  ]

  const exportExcel = () => {
    downloadExcel(
      'luu-chuyen-tien-te.xlsx',
      'Lưu chuyển tiền tệ',
      ['Tháng', 'Thu vào (VND)', 'Chi ra (VND)', 'Dòng tiền thuần (VND)', 'Số dư lũy kế (VND)'],
      rows.map((r) => [r.label, r.inflow, r.outflow, r.net, r.runningBalance]),
    )
  }

  const exportPdf = () => {
    downloadPDF(
      'luu-chuyen-tien-te.pdf',
      'Báo cáo Lưu chuyển tiền tệ',
      ['Tháng', 'Thu vào (VND)', 'Chi ra (VND)', 'Dòng tiền thuần (VND)', 'Số dư lũy kế (VND)'],
      rows.map((r) => [r.label, formatVND(r.inflow), formatVND(r.outflow), formatVND(r.net), formatVND(r.runningBalance)]),
    )
  }

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Col>
          <RangePicker
            onChange={(_, strings) =>
              setDateRange(strings[0] && strings[1] ? [strings[0], strings[1]] : null)
            }
            placeholder={['Từ ngày', 'Đến ngày']}
          />
        </Col>
        <Col>
          <ExportMenu onExcel={exportExcel} onPdf={exportPdf} onPrint={() => window.print()} />
        </Col>
      </Row>
      <Table
        dataSource={rows}
        columns={columns}
        rowKey="month"
        pagination={false}
        size="small"
        bordered
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tab: Inventory Report
// ---------------------------------------------------------------------------

interface InventoryCategoryRow {
  category: string
  itemCount: number
  totalQty: number
  totalCostValue: number
  totalSellValue: number
  potentialProfit: number
}

function InventoryReport() {
  const { items } = useInventoryStore()

  const categoryRows = useMemo<InventoryCategoryRow[]>(() => {
    const map = new Map<string, InventoryCategoryRow>()
    for (const item of items) {
      const row = map.get(item.category) ?? {
        category: item.category,
        itemCount: 0,
        totalQty: 0,
        totalCostValue: 0,
        totalSellValue: 0,
        potentialProfit: 0,
      }
      row.itemCount += 1
      row.totalQty += item.quantity
      row.totalCostValue += item.costPrice * item.quantity
      row.totalSellValue += item.sellPrice * item.quantity
      row.potentialProfit += (item.sellPrice - item.costPrice) * item.quantity
      map.set(item.category, row)
    }
    return Array.from(map.values()).sort((a, b) => b.totalCostValue - a.totalCostValue)
  }, [items])

  const totalCost = categoryRows.reduce((s, r) => s + r.totalCostValue, 0)
  const totalSell = categoryRows.reduce((s, r) => s + r.totalSellValue, 0)
  const totalProfit = categoryRows.reduce((s, r) => s + r.potentialProfit, 0)
  const lowStockItems = items.filter((i) => i.quantity <= 5)

  const columns: ColumnsType<InventoryCategoryRow> = [
    { title: 'Danh mục', dataIndex: 'category', key: 'category' },
    { title: 'Số loại', dataIndex: 'itemCount', key: 'itemCount', align: 'right', width: 90 },
    { title: 'Tổng SL', dataIndex: 'totalQty', key: 'totalQty', align: 'right', width: 100 },
    {
      title: 'Giá trị nhập',
      dataIndex: 'totalCostValue',
      key: 'totalCostValue',
      align: 'right',
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Giá trị bán',
      dataIndex: 'totalSellValue',
      key: 'totalSellValue',
      align: 'right',
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Lợi nhuận tiềm năng',
      dataIndex: 'potentialProfit',
      key: 'potentialProfit',
      align: 'right',
      render: (v: number) => (
        <Text style={{ color: v >= 0 ? '#389e0d' : '#cf1322' }}>{formatVND(v)}</Text>
      ),
    },
  ]

  const exportExcel = () => {
    const wb = XLSX.utils.book_new()

    // Summary sheet
    const summaryData = [
      ['Báo cáo tồn kho theo danh mục', '', '', '', '', ''],
      [`Ngày xuất: ${dayjs().format('DD/MM/YYYY HH:mm')}`, '', '', '', '', ''],
      [],
      ['Danh mục', 'Số loại', 'Tổng SL', 'Giá trị nhập (VND)', 'Giá trị bán (VND)', 'Lợi nhuận TN (VND)'],
      ...categoryRows.map((r) => [r.category, r.itemCount, r.totalQty, r.totalCostValue, r.totalSellValue, r.potentialProfit]),
      ['Tổng cộng', items.length, categoryRows.reduce((s, r) => s + r.totalQty, 0), totalCost, totalSell, totalProfit],
    ]
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData)
    wsSummary['!cols'] = [{ wch: 30 }, { wch: 10 }, { wch: 10 }, { wch: 20 }, { wch: 20 }, { wch: 22 }]
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Tổng hợp')

    // Detail sheet
    const detailHeaders = ['SKU', 'Tên', 'Danh mục', 'Đơn vị', 'Số lượng', 'Giá nhập (VND)', 'Giá bán (VND)', 'Giá trị nhập (VND)', 'Giá trị bán (VND)']
    const detailRows = items.map((i) => [i.sku, i.name, i.category, i.unit, i.quantity, i.costPrice, i.sellPrice, i.costPrice * i.quantity, i.sellPrice * i.quantity])
    const wsDetail = XLSX.utils.aoa_to_sheet([detailHeaders, ...detailRows])
    wsDetail['!cols'] = detailHeaders.map((h) => ({ wch: Math.max(h.length, 14) }))
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Chi tiết')

    XLSX.writeFile(wb, 'bao-cao-ton-kho.xlsx')
  }

  const exportPdf = () => {
    downloadPDF(
      'bao-cao-ton-kho.pdf',
      'Báo cáo Tồn kho',
      ['Danh mục', 'Số loại', 'Tổng SL', 'Giá trị nhập (VND)', 'Giá trị bán (VND)', 'LN tiềm năng (VND)'],
      [
        ...categoryRows.map((r) => [r.category, r.itemCount, r.totalQty, formatVND(r.totalCostValue), formatVND(r.totalSellValue), formatVND(r.potentialProfit)]),
        ['Tổng cộng', items.length, categoryRows.reduce((s, r) => s + r.totalQty, 0), formatVND(totalCost), formatVND(totalSell), formatVND(totalProfit)],
      ],
    )
  }

  return (
    <div>
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic title="Tổng mặt hàng" value={items.length} suffix="loại" />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Giá trị tồn kho (nhập)"
              value={totalCost}
              formatter={(v) => formatVND(Number(v))}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Giá trị tồn kho (bán)"
              value={totalSell}
              formatter={(v) => formatVND(Number(v))}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Lợi nhuận tiềm năng"
              value={totalProfit}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#389e0d' }}
            />
          </Card>
        </Col>
      </Row>

      {lowStockItems.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`${lowStockItems.length} mặt hàng sắp hết hàng (số lượng ≤ 5): ${lowStockItems.map((i) => i.name).join(', ')}`}
          style={{ marginBottom: 16 }}
        />
      )}

      <Row justify="space-between" align="middle" style={{ marginBottom: 12 }}>
        <Col>
          <Text strong>Phân tích theo danh mục</Text>
        </Col>
        <Col>
          <ExportMenu onExcel={exportExcel} onPdf={exportPdf} onPrint={() => window.print()} />
        </Col>
      </Row>

      <Table
        dataSource={categoryRows}
        columns={columns}
        rowKey="category"
        pagination={false}
        size="small"
        bordered
        summary={() => (
          <Table.Summary.Row>
            <Table.Summary.Cell index={0}><Text strong>Tổng cộng</Text></Table.Summary.Cell>
            <Table.Summary.Cell index={1} align="right">
              <Text strong>{items.length}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={2} align="right">
              <Text strong>{categoryRows.reduce((s, r) => s + r.totalQty, 0)}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={3} align="right">
              <Text strong>{formatVND(totalCost)}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={4} align="right">
              <Text strong>{formatVND(totalSell)}</Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={5} align="right">
              <Text strong style={{ color: '#389e0d' }}>{formatVND(totalProfit)}</Text>
            </Table.Summary.Cell>
          </Table.Summary.Row>
        )}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tab: VAT/PIT Tax Declaration (Vietnamese HKD lump-sum)
// ---------------------------------------------------------------------------

const VAT_RATE = 0.01
const PIT_RATE = 0.005

interface TaxRow {
  period: string
  label: string
  revenue: number
  vat: number
  pit: number
  totalTax: number
}

function TaxDeclaration({ transactions }: { transactions: Transaction[] }) {
  const [period, setPeriod] = useState<Period>('quarterly')
  const [dateRange, setDateRange] = useState<[string, string] | null>(null)

  const filtered = useMemo(() => {
    if (!dateRange) return transactions
    const [from, to] = dateRange
    return transactions.filter((t) => t.date >= from && t.date <= to)
  }, [transactions, dateRange])

  const rows = useMemo<TaxRow[]>(() => {
    const map = new Map<string, number>()
    for (const t of filtered) {
      if (t.type !== 'revenue') continue
      const key = period === 'monthly' ? yearMonthOf(t.date) : yearQuarterOf(t.date)
      map.set(key, (map.get(key) ?? 0) + t.amount)
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, revenue]) => ({
        period: key,
        label: period === 'monthly' ? getMonthLabel(key) : getQuarterLabel(key),
        revenue,
        vat: Math.round(revenue * VAT_RATE),
        pit: Math.round(revenue * PIT_RATE),
        totalTax: Math.round(revenue * (VAT_RATE + PIT_RATE)),
      }))
  }, [filtered, period])

  const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0)
  const totalVAT = rows.reduce((s, r) => s + r.vat, 0)
  const totalPIT = rows.reduce((s, r) => s + r.pit, 0)
  const totalTax = rows.reduce((s, r) => s + r.totalTax, 0)

  const columns: ColumnsType<TaxRow> = [
    { title: 'Kỳ', dataIndex: 'label', key: 'label', width: 100 },
    {
      title: 'Doanh thu chịu thuế',
      dataIndex: 'revenue',
      key: 'revenue',
      align: 'right',
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Thuế GTGT (1%)',
      dataIndex: 'vat',
      key: 'vat',
      align: 'right',
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Thuế TNCN (0.5%)',
      dataIndex: 'pit',
      key: 'pit',
      align: 'right',
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Tổng thuế phải nộp',
      dataIndex: 'totalTax',
      key: 'totalTax',
      align: 'right',
      render: (v: number) => (
        <Text strong style={{ color: '#cf1322' }}>{formatVND(v)}</Text>
      ),
    },
  ]

  const exportExcel = () => {
    downloadExcel(
      `khai-thue-hkd-${period}.xlsx`,
      'Khai thuế HKD',
      ['Kỳ', 'Doanh thu chịu thuế (VND)', 'Thuế GTGT 1% (VND)', 'Thuế TNCN 0.5% (VND)', 'Tổng thuế phải nộp (VND)'],
      [
        ...rows.map((r) => [r.label, r.revenue, r.vat, r.pit, r.totalTax]),
        ['Tổng cộng', totalRevenue, totalVAT, totalPIT, totalTax],
      ],
    )
  }

  const exportPdf = () => {
    downloadPDF(
      `khai-thue-hkd-${period}.pdf`,
      `Tờ khai thuế HKD (${period === 'monthly' ? 'Theo tháng' : 'Theo quý'})`,
      ['Kỳ', 'DT chịu thuế (VND)', 'Thuế GTGT 1%', 'Thuế TNCN 0.5%', 'Tổng thuế (VND)'],
      [
        ...rows.map((r) => [r.label, formatVND(r.revenue), formatVND(r.vat), formatVND(r.pit), formatVND(r.totalTax)]),
        ['Tổng cộng', formatVND(totalRevenue), formatVND(totalVAT), formatVND(totalPIT), formatVND(totalTax)],
      ],
    )
  }

  return (
    <div>
      <Alert
        type="info"
        showIcon
        message="Tính theo thuế khoán HKD (Thông tư 40/2021/TT-BTC): VAT 1% + TNCN 0.5% = 1.5% doanh thu"
        style={{ marginBottom: 16 }}
      />

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="Tổng doanh thu chịu thuế"
              value={totalRevenue}
              formatter={(v) => formatVND(Number(v))}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Thuế GTGT phải nộp (1%)"
              value={totalVAT}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Thuế TNCN phải nộp (0.5%)"
              value={totalPIT}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Tổng thuế phải nộp (1.5%)"
              value={totalTax}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
      </Row>

      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Col>
          <Space>
            <Text>Xem theo:</Text>
            <Select
              value={period}
              onChange={setPeriod}
              options={[
                { label: 'Tháng', value: 'monthly' },
                { label: 'Quý', value: 'quarterly' },
              ]}
              style={{ width: 120 }}
            />
            <RangePicker
              onChange={(_, strings) =>
                setDateRange(strings[0] && strings[1] ? [strings[0], strings[1]] : null)
              }
              placeholder={['Từ ngày', 'Đến ngày']}
            />
          </Space>
        </Col>
        <Col>
          <ExportMenu onExcel={exportExcel} onPdf={exportPdf} onPrint={() => window.print()} />
        </Col>
      </Row>

      <Table
        dataSource={rows}
        columns={columns}
        rowKey="period"
        pagination={false}
        size="small"
        bordered
        summary={() => (
          <Table.Summary.Row>
            <Table.Summary.Cell index={0}><Text strong>Tổng cộng</Text></Table.Summary.Cell>
            <Table.Summary.Cell index={1} align="right"><Text strong>{formatVND(totalRevenue)}</Text></Table.Summary.Cell>
            <Table.Summary.Cell index={2} align="right"><Text strong style={{ color: '#cf1322' }}>{formatVND(totalVAT)}</Text></Table.Summary.Cell>
            <Table.Summary.Cell index={3} align="right"><Text strong style={{ color: '#cf1322' }}>{formatVND(totalPIT)}</Text></Table.Summary.Cell>
            <Table.Summary.Cell index={4} align="right"><Text strong style={{ color: '#cf1322' }}>{formatVND(totalTax)}</Text></Table.Summary.Cell>
          </Table.Summary.Row>
        )}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tab: Overview Dashboard
// ---------------------------------------------------------------------------

function OverviewDashboard({ transactions }: { transactions: Transaction[] }) {
  const { items } = useInventoryStore()

  const currentMonth = dayjs().format('YYYY-MM')
  const currentQuarter = yearQuarterOf(dayjs().format('YYYY-MM-DD'))

  const thisMonthTxns = transactions.filter((t) => yearMonthOf(t.date) === currentMonth)
  const thisQuarterTxns = transactions.filter((t) => yearQuarterOf(t.date) === currentQuarter)

  const monthRevenue = thisMonthTxns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const monthExpense = thisMonthTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const monthProfit = monthRevenue - monthExpense

  const quarterRevenue = thisQuarterTxns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const quarterExpense = thisQuarterTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const quarterProfit = quarterRevenue - quarterExpense
  const quarterTax = Math.round(quarterRevenue * 0.015)

  const totalRevenue = transactions.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  const inventoryValue = items.reduce((s, i) => s + i.costPrice * i.quantity, 0)
  const lowStockCount = items.filter((i) => i.quantity <= 5).length

  const revCategoryMap = new Map<string, number>()
  const expCategoryMap = new Map<string, number>()
  for (const t of transactions) {
    if (t.type === 'revenue') revCategoryMap.set(t.category, (revCategoryMap.get(t.category) ?? 0) + t.amount)
    else expCategoryMap.set(t.category, (expCategoryMap.get(t.category) ?? 0) + t.amount)
  }
  const topRevCategories = [...REVENUE_CATEGORIES]
    .map((c) => ({ category: c, amount: revCategoryMap.get(c) ?? 0 }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
  const topExpCategories = [...EXPENSE_CATEGORIES]
    .map((c) => ({ category: c, amount: expCategoryMap.get(c) ?? 0 }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)

  const catColumns: ColumnsType<{ category: string; amount: number }> = [
    { title: 'Danh mục', dataIndex: 'category', key: 'category' },
    {
      title: 'Số tiền',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      render: (v: number) => formatVND(v),
    },
  ]

  const exportExcel = () => {
    const wb = XLSX.utils.book_new()
    const summaryDate = dayjs().format('DD/MM/YYYY HH:mm')

    const overviewData = [
      ['Tổng quan kinh doanh', '', ''],
      [`Ngày xuất: ${summaryDate}`, '', ''],
      [],
      ['Chỉ tiêu', 'Tháng hiện tại', 'Quý hiện tại'],
      ['Doanh thu', monthRevenue, quarterRevenue],
      ['Chi phí', monthExpense, quarterExpense],
      ['Lợi nhuận', monthProfit, quarterProfit],
      ['Thuế ước tính (1.5%)', Math.round(monthRevenue * 0.015), quarterTax],
      [],
      ['Tổng quan toàn thời gian', '', ''],
      ['Tổng doanh thu', totalRevenue, ''],
      ['Tổng chi phí', totalExpense, ''],
      ['Giá trị tồn kho', inventoryValue, ''],
      ['Mặt hàng sắp hết', lowStockCount, ''],
    ]
    const ws = XLSX.utils.aoa_to_sheet(overviewData)
    ws['!cols'] = [{ wch: 30 }, { wch: 20 }, { wch: 20 }]
    XLSX.utils.book_append_sheet(wb, ws, 'Tổng quan')
    XLSX.writeFile(wb, 'tong-quan-kinh-doanh.xlsx')
  }

  const exportPdf = () => {
    const doc = new jsPDF()
    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.text('Tong quan kinh doanh', 14, 20)
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text(`Ngay xuat: ${dayjs().format('DD/MM/YYYY HH:mm')}`, 14, 28)

    autoTable(doc, {
      head: [['Chi tieu', 'Thang hien tai', 'Quy hien tai']],
      body: [
        ['Doanh thu', formatVND(monthRevenue), formatVND(quarterRevenue)],
        ['Chi phi', formatVND(monthExpense), formatVND(quarterExpense)],
        ['Loi nhuan', formatVND(monthProfit), formatVND(quarterProfit)],
        ['Thue uoc tinh (1.5%)', formatVND(Math.round(monthRevenue * 0.015)), formatVND(quarterTax)],
        ['Tong doanh thu (toan thoi gian)', formatVND(totalRevenue), ''],
        ['Tong chi phi (toan thoi gian)', formatVND(totalExpense), ''],
        ['Gia tri ton kho', formatVND(inventoryValue), ''],
        ['Mat hang sap het', `${lowStockCount} loai`, ''],
      ],
      startY: 34,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [41, 128, 185], textColor: 255 },
    })

    doc.save('tong-quan-kinh-doanh.pdf')
  }

  return (
    <div>
      <Row justify="end" style={{ marginBottom: 16 }}>
        <ExportMenu onExcel={exportExcel} onPdf={exportPdf} onPrint={() => window.print()} />
      </Row>

      {/* Current month metrics */}
      <Title level={5} style={{ marginBottom: 12 }}>
        Tháng hiện tại ({getMonthLabel(currentMonth)})
      </Title>
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card>
            <Statistic
              title="Doanh thu tháng"
              value={monthRevenue}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#389e0d' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="Chi phí tháng"
              value={monthExpense}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="Lợi nhuận tháng"
              value={monthProfit}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: monthProfit >= 0 ? '#389e0d' : '#cf1322' }}
            />
          </Card>
        </Col>
      </Row>

      <Divider />

      {/* Current quarter metrics */}
      <Title level={5} style={{ marginBottom: 12 }}>
        Quý hiện tại ({getQuarterLabel(currentQuarter)})
      </Title>
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="Doanh thu quý"
              value={quarterRevenue}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#389e0d' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Chi phí quý"
              value={quarterExpense}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Lợi nhuận quý"
              value={quarterProfit}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: quarterProfit >= 0 ? '#389e0d' : '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Thuế ước tính quý (1.5%)"
              value={quarterTax}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
      </Row>

      <Divider />

      {/* All-time + inventory */}
      <Title level={5} style={{ marginBottom: 12 }}>
        Tổng quan toàn thời gian
      </Title>
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="Tổng doanh thu"
              value={totalRevenue}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#389e0d' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Tổng chi phí"
              value={totalExpense}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Giá trị tồn kho"
              value={inventoryValue}
              formatter={(v) => formatVND(Number(v))}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="Mặt hàng sắp hết"
              value={lowStockCount}
              suffix="loại"
              valueStyle={{ color: lowStockCount > 0 ? '#cf1322' : '#389e0d' }}
            />
          </Card>
        </Col>
      </Row>

      {lowStockCount > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Cảnh báo tồn kho thấp: ${items.filter((i) => i.quantity <= 5).map((i) => `${i.name} (còn ${i.quantity})`).join(', ')}`}
          style={{ marginBottom: 16 }}
        />
      )}

      <Divider />

      {/* Category breakdown */}
      <Row gutter={24}>
        <Col span={12}>
          <Title level={5}>Top doanh thu theo danh mục</Title>
          <Table
            dataSource={topRevCategories}
            columns={catColumns}
            rowKey="category"
            pagination={false}
            size="small"
            bordered
          />
        </Col>
        <Col span={12}>
          <Title level={5}>Top chi phí theo danh mục</Title>
          <Table
            dataSource={topExpCategories}
            columns={catColumns}
            rowKey="category"
            pagination={false}
            size="small"
            bordered
          />
        </Col>
      </Row>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function ReportingPage() {
  const { transactions } = useTransactionStore()

  const tabItems = [
    {
      key: 'overview',
      label: (
        <span>
          <BarChartOutlined /> Tổng quan
        </span>
      ),
      children: <OverviewDashboard transactions={transactions} />,
    },
    {
      key: 'pl',
      label: (
        <span>
          <FileTextOutlined /> Báo cáo L&amp;L
        </span>
      ),
      children: <PLSummary transactions={transactions} />,
    },
    {
      key: 'cashflow',
      label: (
        <span>
          <BarChartOutlined /> Lưu chuyển tiền tệ
        </span>
      ),
      children: <CashFlow transactions={transactions} />,
    },
    {
      key: 'inventory',
      label: (
        <span>
          <InboxOutlined /> Tồn kho
        </span>
      ),
      children: <InventoryReport />,
    },
    {
      key: 'tax',
      label: (
        <span>
          <CalculatorOutlined /> Khai thuế HKD
        </span>
      ),
      children: <TaxDeclaration transactions={transactions} />,
    },
  ]

  return (
    <div>
      <Title level={3}>Báo cáo &amp; Thuế</Title>
      <Card>
        <Tabs defaultActiveKey="overview" items={tabItems} />
      </Card>
    </div>
  )
}
