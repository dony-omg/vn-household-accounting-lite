import { useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Divider,
  Drawer,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Progress,
  Row,
  Select,
  Space,
  Statistic,
  Steps,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd'
import {
  BankOutlined,
  CheckCircleOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  ExclamationCircleOutlined,
  LinkOutlined,
  PlusOutlined,
  ReloadOutlined,
  StopOutlined,
  SyncOutlined,
} from '@ant-design/icons'
import type { UploadFile } from 'antd'
import dayjs from 'dayjs'
import { useBankStore, type BankAccount, type ReconciliationItem } from '../store/bankStore'
import { formatVND } from '../utils/currency'
import { EXPENSE_CATEGORIES, REVENUE_CATEGORIES } from '../types'

const { Title, Text } = Typography

const ALL_CATEGORIES = [...REVENUE_CATEGORIES, ...EXPENSE_CATEGORIES]

const BANK_OPTIONS = [
  'Vietcombank',
  'Techcombank',
  'BIDV',
  'Agribank',
  'VietinBank',
  'MB Bank',
  'ACB',
  'Sacombank',
  'TPBank',
  'VPBank',
  'HDBank',
  'OCB',
]

// ---------------------------------------------------------------------------
// Status helpers
// ---------------------------------------------------------------------------

function statusTag(status: ReconciliationItem['status']) {
  const map: Record<ReconciliationItem['status'], { color: string; label: string }> = {
    matched: { color: 'blue', label: 'Đã khớp' },
    unmatched: { color: 'red', label: 'Chưa khớp' },
    approved: { color: 'green', label: 'Đã duyệt' },
    ignored: { color: 'default', label: 'Bỏ qua' },
  }
  const { color, label } = map[status]
  return <Tag color={color}>{label}</Tag>
}

function confidenceBadge(confidence: number) {
  if (confidence === 0) return null
  const color = confidence >= 90 ? '#52c41a' : confidence >= 70 ? '#faad14' : '#ff4d4f'
  return (
    <Tooltip title={`Độ tin cậy: ${confidence}%`}>
      <Progress
        type="circle"
        size={32}
        percent={confidence}
        strokeColor={color}
        format={(p) => <span style={{ fontSize: 9 }}>{p}%</span>}
      />
    </Tooltip>
  )
}

function bankStatusTag(status: BankAccount['status']) {
  if (status === 'connected')
    return <Tag icon={<CheckCircleOutlined />} color="success">Đã kết nối</Tag>
  if (status === 'syncing')
    return <Tag icon={<SyncOutlined spin />} color="processing">Đang đồng bộ</Tag>
  return <Tag icon={<ExclamationCircleOutlined />} color="error">Lỗi</Tag>
}

// ---------------------------------------------------------------------------
// CSV parser (simple)
// ---------------------------------------------------------------------------

function parseCSV(text: string): { date: string; desc: string; credit: number; debit: number }[] {
  const lines = text.split('\n').filter(Boolean)
  const rows: { date: string; desc: string; credit: number; debit: number }[] = []
  for (const line of lines.slice(1)) {
    const parts = line.split(',').map((p) => p.trim().replace(/^"(.*)"$/, '$1'))
    if (parts.length < 4) continue
    const [date, desc, creditStr, debitStr] = parts
    const credit = parseFloat(creditStr.replace(/[^\d.]/g, '')) || 0
    const debit = parseFloat(debitStr.replace(/[^\d.]/g, '')) || 0
    if (date && desc) rows.push({ date, desc, credit, debit })
  }
  return rows
}

// ---------------------------------------------------------------------------
// Add bank modal
// ---------------------------------------------------------------------------

interface AddBankModalProps {
  open: boolean
  onClose: () => void
}

function AddBankModal({ open, onClose }: AddBankModalProps) {
  const [form] = Form.useForm()
  const addAccount = useBankStore((s) => s.addAccount)

  function handleOk() {
    form.validateFields().then((vals) => {
      addAccount({
        bankName: vals.bankName,
        accountNumber: vals.accountNumber,
        accountHolder: vals.accountHolder.toUpperCase(),
        balance: 0,
        currency: 'VND',
        status: 'connected',
      })
      message.success('Đã thêm tài khoản ngân hàng')
      form.resetFields()
      onClose()
    })
  }

  return (
    <Modal
      title="Thêm tài khoản ngân hàng"
      open={open}
      onOk={handleOk}
      onCancel={() => { form.resetFields(); onClose() }}
      okText="Thêm"
      cancelText="Hủy"
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item label="Ngân hàng" name="bankName" rules={[{ required: true, message: 'Chọn ngân hàng' }]}>
          <Select
            showSearch
            placeholder="Chọn ngân hàng"
            options={BANK_OPTIONS.map((b) => ({ value: b, label: b }))}
          />
        </Form.Item>
        <Form.Item
          label="Số tài khoản"
          name="accountNumber"
          rules={[{ required: true, message: 'Nhập số tài khoản' }]}
        >
          <Input placeholder="VD: 1234567890" />
        </Form.Item>
        <Form.Item
          label="Tên chủ tài khoản"
          name="accountHolder"
          rules={[{ required: true, message: 'Nhập tên chủ tài khoản' }]}
        >
          <Input placeholder="VD: NGUYEN VAN A" />
        </Form.Item>
      </Form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Import drawer
// ---------------------------------------------------------------------------

interface ImportDrawerProps {
  open: boolean
  account: BankAccount | null
  onClose: () => void
}

function ImportDrawer({ open, account, onClose }: ImportDrawerProps) {
  const [step, setStep] = useState(0)
  const [fileList, setFileList] = useState<UploadFile[]>([])
  const [parsedRows, setParsedRows] = useState<
    { date: string; desc: string; credit: number; debit: number }[]
  >([])
  const [importing, setImporting] = useState(false)
  const importStatementRows = useBankStore((s) => s.importStatementRows)

  function handleFile(file: File) {
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const rows = parseCSV(text)
      setParsedRows(rows)
      setStep(1)
    }
    reader.readAsText(file)
    return false
  }

  function handleImport() {
    if (!account) return
    setImporting(true)
    setTimeout(() => {
      importStatementRows(
        account.id,
        parsedRows.map((r) => ({
          statementDate: r.date,
          statementDesc: r.desc,
          statementAmount: r.credit > 0 ? r.credit : r.debit,
          statementType: r.credit > 0 ? 'credit' : 'debit',
          matchedTransactionId: null,
          matchedTransactionDesc: null,
          confidence: 0,
          status: 'unmatched',
          category: null,
        })),
      )
      setImporting(false)
      setStep(2)
      message.success(`Đã nhập ${parsedRows.length} giao dịch`)
    }, 1200)
  }

  function handleClose() {
    setStep(0)
    setFileList([])
    setParsedRows([])
    onClose()
  }

  return (
    <Drawer
      title={`Nhập sao kê — ${account?.bankName ?? ''} ...${account?.accountNumber.slice(-4) ?? ''}`}
      open={open}
      onClose={handleClose}
      width={520}
    >
      <Steps
        current={step}
        items={[
          { title: 'Tải file' },
          { title: 'Xem trước' },
          { title: 'Hoàn tất' },
        ]}
        style={{ marginBottom: 24 }}
      />

      {step === 0 && (
        <div>
          <Alert
            message="Định dạng file được hỗ trợ: CSV, OFX"
            description="File CSV cần các cột: Ngày, Mô tả, Số tiền vào, Số tiền ra"
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <Upload.Dragger
            accept=".csv,.ofx"
            fileList={fileList}
            onChange={({ fileList: fl }) => setFileList(fl)}
            beforeUpload={handleFile}
            maxCount={1}
          >
            <p className="ant-upload-drag-icon">
              <CloudUploadOutlined style={{ fontSize: 40, color: '#1677ff' }} />
            </p>
            <p className="ant-upload-text">Kéo thả file hoặc nhấn để chọn</p>
            <p className="ant-upload-hint">CSV hoặc OFX từ ngân hàng</p>
          </Upload.Dragger>
          <Divider>Hoặc kết nối trực tiếp</Divider>
          <Button icon={<LinkOutlined />} block disabled>
            Kết nối API ngân hàng (sắp có)
          </Button>
        </div>
      )}

      {step === 1 && (
        <div>
          <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
            Xem trước {parsedRows.length} giao dịch từ file
          </Text>
          <Table
            dataSource={parsedRows.slice(0, 10)}
            rowKey={(_, i) => String(i)}
            size="small"
            pagination={false}
            scroll={{ x: true }}
            columns={[
              { title: 'Ngày', dataIndex: 'date', width: 90 },
              { title: 'Mô tả', dataIndex: 'desc', ellipsis: true },
              {
                title: 'Vào',
                dataIndex: 'credit',
                align: 'right',
                render: (v: number) => v ? <Text style={{ color: '#52c41a' }}>{formatVND(v)}</Text> : '-',
              },
              {
                title: 'Ra',
                dataIndex: 'debit',
                align: 'right',
                render: (v: number) => v ? <Text style={{ color: '#ff4d4f' }}>{formatVND(v)}</Text> : '-',
              },
            ]}
          />
          {parsedRows.length > 10 && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              ... và {parsedRows.length - 10} giao dịch khác
            </Text>
          )}
          <Space style={{ marginTop: 16 }}>
            <Button onClick={() => setStep(0)}>Quay lại</Button>
            <Button type="primary" loading={importing} onClick={handleImport}>
              Nhập {parsedRows.length} giao dịch
            </Button>
          </Space>
        </div>
      )}

      {step === 2 && (
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <CheckCircleOutlined style={{ fontSize: 64, color: '#52c41a', marginBottom: 16 }} />
          <Title level={4}>Nhập sao kê thành công!</Title>
          <Text type="secondary">
            {parsedRows.length} giao dịch đã được nhập vào hàng đợi đối soát.
          </Text>
          <div style={{ marginTop: 24 }}>
            <Button type="primary" onClick={handleClose}>
              Xem đối soát
            </Button>
          </div>
        </div>
      )}
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
// Categorize modal (for unmatched items)
// ---------------------------------------------------------------------------

interface CategorizeModalProps {
  item: ReconciliationItem | null
  onClose: () => void
}

function CategorizeModal({ item, onClose }: CategorizeModalProps) {
  const [category, setCategory] = useState<string>()
  const categorizeItem = useBankStore((s) => s.categorizeItem)

  function handleOk() {
    if (!item || !category) return
    categorizeItem(item.id, category)
    message.success('Đã phân loại giao dịch')
    setCategory(undefined)
    onClose()
  }

  return (
    <Modal
      title="Phân loại giao dịch"
      open={!!item}
      onOk={handleOk}
      onCancel={() => { setCategory(undefined); onClose() }}
      okText="Lưu"
      cancelText="Hủy"
      okButtonProps={{ disabled: !category }}
    >
      {item && (
        <div style={{ marginTop: 8 }}>
          <Text type="secondary">Giao dịch:</Text>
          <div style={{ background: '#f5f5f5', padding: '8px 12px', borderRadius: 4, margin: '8px 0 16px' }}>
            <div>{item.statementDesc}</div>
            <Text strong style={{ color: item.statementType === 'credit' ? '#52c41a' : '#ff4d4f' }}>
              {item.statementType === 'credit' ? '+' : '-'}{formatVND(item.statementAmount)}
            </Text>
            <Text type="secondary" style={{ marginLeft: 8 }}>({item.statementDate})</Text>
          </div>
          <Form.Item label="Danh mục">
            <Select
              placeholder="Chọn danh mục"
              value={category}
              onChange={setCategory}
              style={{ width: '100%' }}
              options={ALL_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          </Form.Item>
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function BankingPage() {
  const accounts = useBankStore((s) => s.accounts)
  const reconciliationItems = useBankStore((s) => s.reconciliationItems)
  const removeAccount = useBankStore((s) => s.removeAccount)
  const approveItem = useBankStore((s) => s.approveItem)
  const approveAll = useBankStore((s) => s.approveAll)
  const ignoreItem = useBankStore((s) => s.ignoreItem)
  const [addBankOpen, setAddBankOpen] = useState(false)
  const [importAccount, setImportAccount] = useState<BankAccount | null>(null)
  const [categorizeItem, setCategorizeItem] = useState<ReconciliationItem | null>(null)
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null)

  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0)
  const pending = reconciliationItems.filter((r) => r.status === 'matched').length
  const unmatched = reconciliationItems.filter((r) => r.status === 'unmatched').length

  const filteredItems = selectedBankId
    ? reconciliationItems.filter((r) => r.bankAccountId === selectedBankId)
    : reconciliationItems

  const reconColumns = [
    {
      title: 'Ngày',
      dataIndex: 'statementDate',
      width: 100,
      sorter: (a: ReconciliationItem, b: ReconciliationItem) =>
        a.statementDate.localeCompare(b.statementDate),
    },
    {
      title: 'Mô tả sao kê',
      dataIndex: 'statementDesc',
      ellipsis: true,
    },
    {
      title: 'Số tiền',
      dataIndex: 'statementAmount',
      align: 'right' as const,
      render: (v: number, row: ReconciliationItem) => (
        <Text style={{ color: row.statementType === 'credit' ? '#52c41a' : '#ff4d4f' }}>
          {row.statementType === 'credit' ? '+' : '-'}{formatVND(v)}
        </Text>
      ),
    },
    {
      title: 'Khớp với',
      dataIndex: 'matchedTransactionDesc',
      ellipsis: true,
      render: (v: string | null) => v ? <Text type="secondary">{v}</Text> : <Text type="secondary">—</Text>,
    },
    {
      title: 'Tin cậy',
      dataIndex: 'confidence',
      width: 60,
      align: 'center' as const,
      render: (v: number) => confidenceBadge(v),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 110,
      render: (v: ReconciliationItem['status']) => statusTag(v),
    },
    {
      title: 'Hành động',
      width: 180,
      render: (_: unknown, row: ReconciliationItem) => {
        if (row.status === 'approved' || row.status === 'ignored') {
          return <Text type="secondary" style={{ fontSize: 12 }}>—</Text>
        }
        return (
          <Space size={4}>
            {row.status === 'matched' && (
              <Button
                size="small"
                type="primary"
                icon={<CheckCircleOutlined />}
                onClick={() => approveItem(row.id)}
              >
                Duyệt
              </Button>
            )}
            {row.status === 'unmatched' && (
              <Button
                size="small"
                icon={<PlusOutlined />}
                onClick={() => setCategorizeItem(row)}
              >
                Phân loại
              </Button>
            )}
            <Tooltip title="Bỏ qua">
              <Button
                size="small"
                danger
                icon={<StopOutlined />}
                onClick={() => ignoreItem(row.id)}
              />
            </Tooltip>
          </Space>
        )
      },
    },
  ]

  return (
    <div>
      {/* Header */}
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>Ngân hàng & Đối soát</Title>
          <Text type="secondary">Kết nối tài khoản và đối soát giao dịch tự động</Text>
        </Col>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAddBankOpen(true)}>
            Thêm tài khoản
          </Button>
        </Col>
      </Row>

      {/* Summary */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Tổng số dư"
              value={totalBalance}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#1677ff' }}
              prefix={<BankOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Chờ duyệt"
              value={pending}
              suffix="giao dịch"
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Chưa khớp"
              value={unmatched}
              suffix="giao dịch"
              valueStyle={{ color: unmatched > 0 ? '#ff4d4f' : '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Bank accounts */}
      <Card
        title="Tài khoản ngân hàng"
        style={{ marginBottom: 24 }}
        extra={
          <Button size="small" icon={<ReloadOutlined />} onClick={() => message.info('Đang đồng bộ...')}>
            Đồng bộ tất cả
          </Button>
        }
      >
        <Row gutter={[16, 16]}>
          {accounts.length === 0 && (
            <Col span={24}>
              <Text type="secondary">Chưa có tài khoản ngân hàng nào. Nhấn "Thêm tài khoản" để bắt đầu.</Text>
            </Col>
          )}
          {accounts.map((acc) => (
            <Col key={acc.id} xs={24} sm={12} lg={8}>
              <Card
                size="small"
                title={
                  <Space>
                    <BankOutlined />
                    <span>{acc.bankName}</span>
                    {bankStatusTag(acc.status)}
                  </Space>
                }
                extra={
                  <Space size={4}>
                    <Button
                      size="small"
                      icon={<CloudUploadOutlined />}
                      onClick={() => setImportAccount(acc)}
                    >
                      Nhập sao kê
                    </Button>
                    <Popconfirm
                      title="Xoá tài khoản này?"
                      onConfirm={() => removeAccount(acc.id)}
                      okText="Xoá"
                      cancelText="Hủy"
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                }
              >
                <div style={{ marginBottom: 8 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Số tài khoản</Text>
                  <div style={{ fontFamily: 'monospace' }}>{acc.accountNumber}</div>
                </div>
                <div style={{ marginBottom: 8 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Chủ tài khoản</Text>
                  <div>{acc.accountHolder}</div>
                </div>
                <Divider style={{ margin: '8px 0' }} />
                <Statistic
                  title="Số dư"
                  value={acc.balance}
                  formatter={(v) => formatVND(Number(v))}
                  valueStyle={{ fontSize: 16, color: '#1677ff' }}
                />
                {acc.lastSyncAt && (
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    Đồng bộ: {dayjs(acc.lastSyncAt).format('HH:mm DD/MM')}
                  </Text>
                )}
              </Card>
            </Col>
          ))}
        </Row>
      </Card>

      {/* Reconciliation */}
      <Card
        title={
          <Space>
            Đối soát giao dịch
            {pending > 0 && <Badge count={pending} color="gold" />}
            {unmatched > 0 && <Badge count={unmatched} color="red" />}
          </Space>
        }
        extra={
          <Space>
            <Select
              placeholder="Lọc theo tài khoản"
              allowClear
              style={{ width: 180 }}
              onChange={(v) => setSelectedBankId(v ?? null)}
              options={accounts.map((a) => ({
                value: a.id,
                label: `${a.bankName} ...${a.accountNumber.slice(-4)}`,
              }))}
            />
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              disabled={pending === 0}
              onClick={() => {
                approveAll(selectedBankId ?? undefined)
                message.success('Đã duyệt tất cả giao dịch khớp')
              }}
            >
              Duyệt tất cả ({pending})
            </Button>
          </Space>
        }
      >
        {unmatched > 0 && (
          <Alert
            message={`Có ${unmatched} giao dịch chưa khớp cần phân loại thủ công`}
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}
        <Table
          dataSource={filteredItems}
          rowKey="id"
          columns={reconColumns}
          size="small"
          scroll={{ x: 800 }}
          pagination={{ pageSize: 15, showTotal: (t) => `${t} giao dịch` }}
          rowClassName={(row) =>
            row.status === 'unmatched' ? 'ant-table-row-unmatched' : ''
          }
        />
      </Card>

      {/* Modals/Drawers */}
      <AddBankModal open={addBankOpen} onClose={() => setAddBankOpen(false)} />
      <ImportDrawer
        open={!!importAccount}
        account={importAccount}
        onClose={() => setImportAccount(null)}
      />
      <CategorizeModal item={categorizeItem} onClose={() => setCategorizeItem(null)} />
    </div>
  )
}
