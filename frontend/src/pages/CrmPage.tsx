import { useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Drawer,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Space,
  Statistic,
  Table,
  Tag,
  Tabs,
  Tooltip,
  Typography,
  Upload,
} from 'antd'
import {
  CheckCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  MessageOutlined,
  PlusOutlined,
  SearchOutlined,
  TeamOutlined,
  UploadOutlined,
  UserOutlined,
  WhatsAppOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { useCrmStore, type Contact, type ContactFormData, type DebtEntry } from '../store/crmStore'
import { formatVND } from '../utils/currency'

const { Title, Text } = Typography
const { TextArea } = Input

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function debtAgeColor(daysOverdue: number) {
  if (daysOverdue <= 0) return '#52c41a'
  if (daysOverdue <= 30) return '#faad14'
  if (daysOverdue <= 60) return '#ff7a00'
  return '#ff4d4f'
}

function debtAgeLabel(daysOverdue: number) {
  if (daysOverdue <= 0) return 'Hiện tại'
  if (daysOverdue <= 30) return '1-30 ngày'
  if (daysOverdue <= 60) return '31-60 ngày'
  if (daysOverdue <= 90) return '61-90 ngày'
  return '90+ ngày'
}

function buildReminderMessage(contact: Contact): string {
  const absDebt = Math.abs(contact.outstandingDebt)
  return `Kính gửi ${contact.name},\n\nChúng tôi xin nhắc nhở về khoản công nợ còn tồn đọng: ${formatVND(absDebt)}.\n\nKính mong quý khách vui lòng thanh toán trong thời gian sớm nhất.\n\nTrân trọng,\nBộ phận Kế toán`
}

// ---------------------------------------------------------------------------
// Contact form drawer
// ---------------------------------------------------------------------------

interface ContactDrawerProps {
  open: boolean
  contact: Contact | null
  defaultType: 'customer' | 'supplier'
  onClose: () => void
}

function ContactDrawer({ open, contact, defaultType, onClose }: ContactDrawerProps) {
  const [form] = Form.useForm()
  const addContact = useCrmStore((s) => s.addContact)
  const updateContact = useCrmStore((s) => s.updateContact)
  const isEdit = !!contact

  function handleOk() {
    form.validateFields().then((vals: ContactFormData) => {
      if (isEdit) {
        updateContact(contact!.id, vals)
        message.success('Đã cập nhật')
      } else {
        addContact({ ...vals, outstandingDebt: 0, lastTransactionDate: null })
        message.success('Đã thêm liên hệ')
      }
      form.resetFields()
      onClose()
    })
  }

  return (
    <Drawer
      title={isEdit ? 'Sửa liên hệ' : 'Thêm liên hệ mới'}
      open={open}
      onClose={() => { form.resetFields(); onClose() }}
      width={440}
      extra={
        <Button type="primary" onClick={handleOk}>
          {isEdit ? 'Cập nhật' : 'Thêm'}
        </Button>
      }
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={contact ?? { type: defaultType }}
        key={contact?.id ?? 'new'}
      >
        <Form.Item label="Loại" name="type" rules={[{ required: true }]}>
          <Segmented
            options={[
              { label: 'Khách hàng', value: 'customer' },
              { label: 'Nhà cung cấp', value: 'supplier' },
            ]}
          />
        </Form.Item>
        <Form.Item label="Tên" name="name" rules={[{ required: true, message: 'Nhập tên' }]}>
          <Input placeholder="Tên cá nhân hoặc doanh nghiệp" />
        </Form.Item>
        <Form.Item label="Số điện thoại" name="phone">
          <Input placeholder="0901234567" />
        </Form.Item>
        <Form.Item label="Email" name="email">
          <Input placeholder="email@example.com" />
        </Form.Item>
        <Form.Item label="Địa chỉ" name="address">
          <Input placeholder="Địa chỉ" />
        </Form.Item>
        <Form.Item label="Mã số thuế" name="taxCode">
          <Input placeholder="0123456789" />
        </Form.Item>
        <Form.Item label="Ghi chú" name="notes">
          <TextArea rows={3} placeholder="Ghi chú thêm..." />
        </Form.Item>
      </Form>
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
// Reminder modal
// ---------------------------------------------------------------------------

interface ReminderModalProps {
  contact: Contact | null
  onClose: () => void
}

function ReminderModal({ contact, onClose }: ReminderModalProps) {
  const msg = contact ? buildReminderMessage(contact) : ''
  const [copied, setCopied] = useState(false)

  function handleCopy() {
    navigator.clipboard.writeText(msg).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      message.success('Đã sao chép tin nhắn')
    })
  }

  return (
    <Modal
      title={
        <Space>
          <MessageOutlined />
          Nhắc nhở thanh toán — {contact?.name}
        </Space>
      }
      open={!!contact}
      onCancel={onClose}
      footer={
        <Space>
          <Button icon={<CopyOutlined />} onClick={handleCopy}>
            {copied ? 'Đã sao chép!' : 'Sao chép'}
          </Button>
          {contact?.phone && (
            <Button
              icon={<WhatsAppOutlined />}
              type="primary"
              style={{ background: '#25D366' }}
              onClick={() => {
                const encoded = encodeURIComponent(msg)
                window.open(`https://wa.me/${contact.phone.replace(/^0/, '84')}?text=${encoded}`, '_blank')
              }}
            >
              Gửi WhatsApp
            </Button>
          )}
          <Button onClick={onClose}>Đóng</Button>
        </Space>
      }
    >
      {contact && (
        <div>
          <div style={{ marginBottom: 8 }}>
            <Text type="secondary">Số dư nợ: </Text>
            <Text strong style={{ color: '#ff4d4f' }}>
              {formatVND(Math.abs(contact.outstandingDebt))}
            </Text>
          </div>
          <div
            style={{
              background: '#f5f5f5',
              padding: '12px 16px',
              borderRadius: 6,
              whiteSpace: 'pre-wrap',
              fontSize: 14,
            }}
          >
            {msg}
          </div>
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Debt detail modal
// ---------------------------------------------------------------------------

interface DebtModalProps {
  contact: Contact | null
  debts: DebtEntry[]
  onClose: () => void
}

function DebtModal({ contact, debts, onClose }: DebtModalProps) {
  const markDebtPaid = useCrmStore((s) => s.markDebtPaid)
  const addDebt = useCrmStore((s) => s.addDebt)
  const [form] = Form.useForm()
  const [addOpen, setAddOpen] = useState(false)
  const today = dayjs()

  const contactDebts = debts.filter((d) => d.contactId === contact?.id)

  function handleAddDebt() {
    form.validateFields().then((vals) => {
      addDebt({
        contactId: contact!.id,
        description: vals.description,
        amount: contact?.type === 'supplier' ? -Math.abs(vals.amount) : Math.abs(vals.amount),
        dueDate: vals.dueDate,
        invoiceRef: vals.invoiceRef ?? '',
        isPaid: false,
      })
      form.resetFields()
      setAddOpen(false)
      message.success('Đã thêm khoản nợ')
    })
  }

  return (
    <Modal
      title={`Công nợ — ${contact?.name}`}
      open={!!contact}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Đóng</Button>}
      width={640}
    >
      {contact && (
        <div>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={12}>
              <Statistic
                title={contact.type === 'customer' ? 'Phải thu (AR)' : 'Phải trả (AP)'}
                value={Math.abs(contact.outstandingDebt)}
                formatter={(v) => formatVND(Number(v))}
                valueStyle={{ color: contact.outstandingDebt > 0 ? '#ff4d4f' : '#faad14' }}
              />
            </Col>
            <Col span={12}>
              <Button
                type="dashed"
                icon={<PlusOutlined />}
                onClick={() => setAddOpen(true)}
              >
                Thêm khoản nợ
              </Button>
            </Col>
          </Row>

          {addOpen && (
            <Card size="small" style={{ marginBottom: 16 }}>
              <Form form={form} layout="inline">
                <Form.Item name="description" rules={[{ required: true }]}>
                  <Input placeholder="Mô tả" />
                </Form.Item>
                <Form.Item name="amount" rules={[{ required: true }]}>
                  <Input type="number" placeholder="Số tiền (VND)" style={{ width: 140 }} />
                </Form.Item>
                <Form.Item name="dueDate" rules={[{ required: true }]}>
                  <Input type="date" />
                </Form.Item>
                <Form.Item name="invoiceRef">
                  <Input placeholder="Số hóa đơn" />
                </Form.Item>
                <Space>
                  <Button type="primary" size="small" onClick={handleAddDebt}>Lưu</Button>
                  <Button size="small" onClick={() => setAddOpen(false)}>Hủy</Button>
                </Space>
              </Form>
            </Card>
          )}

          <Table
            dataSource={contactDebts}
            rowKey="id"
            size="small"
            pagination={false}
            scroll={{ x: true }}
            columns={[
              { title: 'Mô tả', dataIndex: 'description', ellipsis: true },
              { title: 'Hóa đơn', dataIndex: 'invoiceRef', width: 110 },
              {
                title: 'Số tiền',
                dataIndex: 'amount',
                align: 'right',
                render: (v: number) => (
                  <Text style={{ color: v > 0 ? '#ff4d4f' : '#faad14' }}>
                    {formatVND(Math.abs(v))}
                  </Text>
                ),
              },
              {
                title: 'Hạn',
                dataIndex: 'dueDate',
                render: (v: string, row: DebtEntry) => {
                  const days = today.diff(dayjs(v), 'day')
                  return (
                    <span style={{ color: !row.isPaid ? debtAgeColor(days) : '#999' }}>
                      {dayjs(v).format('DD/MM/YYYY')}
                    </span>
                  )
                },
              },
              {
                title: 'Trạng thái',
                dataIndex: 'isPaid',
                render: (v: boolean, row: DebtEntry) => {
                  const days = today.diff(dayjs(row.dueDate), 'day')
                  if (v) return <Tag color="green">Đã thanh toán</Tag>
                  if (days > 0) return <Tag color="red">Quá hạn {days} ngày</Tag>
                  return <Tag color="blue">Chưa đến hạn</Tag>
                },
              },
              {
                title: '',
                render: (_: unknown, row: DebtEntry) =>
                  !row.isPaid ? (
                    <Button
                      size="small"
                      type="link"
                      icon={<CheckCircleOutlined />}
                      onClick={() => { markDebtPaid(row.id); message.success('Đã đánh dấu thanh toán') }}
                    >
                      Đã TT
                    </Button>
                  ) : null,
              },
            ]}
          />
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Import modal
// ---------------------------------------------------------------------------

interface ImportModalProps {
  open: boolean
  onClose: () => void
}

const CSV_TEMPLATE = `Tên,Loại,Điện thoại,Email,Địa chỉ,Mã số thuế
Công ty ABC,customer,0901234567,abc@example.com,123 Đường A,0123456789
Nhà cung cấp XYZ,supplier,0987654321,xyz@supplier.vn,456 Đường B,9876543210`

function ImportModal({ open, onClose }: ImportModalProps) {
  const [preview, setPreview] = useState<ContactFormData[]>([])
  const [step, setStep] = useState(0)
  const importContacts = useCrmStore((s) => s.importContacts)

  function handleFile(file: File) {
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const lines = text.split('\n').filter(Boolean)
      const rows: ContactFormData[] = []
      for (const line of lines.slice(1)) {
        const [name, type, phone, email, address, taxCode] = line.split(',').map((p) => p.trim().replace(/^"(.*)"$/, '$1'))
        if (!name) continue
        rows.push({
          name,
          type: (type === 'supplier' ? 'supplier' : 'customer') as 'customer' | 'supplier',
          phone: phone ?? '',
          email: email ?? '',
          address: address ?? '',
          taxCode: taxCode ?? '',
          notes: '',
          outstandingDebt: 0,
          lastTransactionDate: null,
        })
      }
      setPreview(rows)
      setStep(1)
    }
    reader.readAsText(file)
    return false
  }

  function handleImport() {
    importContacts(preview)
    message.success(`Đã nhập ${preview.length} liên hệ`)
    setStep(0)
    setPreview([])
    onClose()
  }

  return (
    <Modal
      title="Nhập danh sách từ CSV"
      open={open}
      onCancel={() => { setStep(0); setPreview([]); onClose() }}
      footer={null}
      width={600}
    >
      {step === 0 && (
        <div>
          <Alert
            message="Tải file CSV với các cột: Tên, Loại (customer/supplier), Điện thoại, Email, Địa chỉ, Mã số thuế"
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <div style={{ marginBottom: 12 }}>
            <Button
              size="small"
              icon={<UploadOutlined />}
              onClick={() => {
                const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = 'mau-import-lien-he.csv'
                a.click()
                URL.revokeObjectURL(url)
              }}
            >
              Tải file mẫu
            </Button>
          </div>
          <Upload.Dragger accept=".csv" beforeUpload={handleFile} maxCount={1} showUploadList={false}>
            <p className="ant-upload-text">Kéo thả hoặc nhấn để chọn file CSV</p>
          </Upload.Dragger>
        </div>
      )}

      {step === 1 && (
        <div>
          <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
            Xem trước {preview.length} liên hệ
          </Text>
          <Table
            dataSource={preview.slice(0, 8)}
            rowKey={(_, i) => String(i)}
            size="small"
            pagination={false}
            columns={[
              { title: 'Tên', dataIndex: 'name' },
              {
                title: 'Loại',
                dataIndex: 'type',
                render: (v: string) => (
                  <Tag color={v === 'customer' ? 'blue' : 'orange'}>
                    {v === 'customer' ? 'Khách hàng' : 'Nhà CC'}
                  </Tag>
                ),
              },
              { title: 'Điện thoại', dataIndex: 'phone' },
            ]}
          />
          {preview.length > 8 && (
            <Text type="secondary" style={{ fontSize: 12 }}>... và {preview.length - 8} liên hệ khác</Text>
          )}
          <Space style={{ marginTop: 16 }}>
            <Button onClick={() => setStep(0)}>Quay lại</Button>
            <Button type="primary" onClick={handleImport}>
              Nhập {preview.length} liên hệ
            </Button>
          </Space>
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function CrmPage() {
  const contacts = useCrmStore((s) => s.contacts)
  const debts = useCrmStore((s) => s.debts)
  const deleteContact = useCrmStore((s) => s.deleteContact)

  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'customer' | 'supplier'>('customer')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editContact, setEditContact] = useState<Contact | null>(null)
  const [reminderContact, setReminderContact] = useState<Contact | null>(null)
  const [debtContact, setDebtContact] = useState<Contact | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const today = dayjs()

  const filtered = useMemo(() => {
    return contacts
      .filter((c) => c.type === activeTab)
      .filter((c) => {
        if (!search) return true
        const q = search.toLowerCase()
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          c.email.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => Math.abs(b.outstandingDebt) - Math.abs(a.outstandingDebt))
  }, [contacts, activeTab, search])

  const top10 = useMemo(
    () =>
      contacts
        .filter((c) => c.type === 'customer' && c.outstandingDebt > 0)
        .sort((a, b) => b.outstandingDebt - a.outstandingDebt)
        .slice(0, 10),
    [contacts],
  )

  const totalAR = contacts
    .filter((c) => c.type === 'customer')
    .reduce((s, c) => s + Math.max(0, c.outstandingDebt), 0)
  const totalAP = contacts
    .filter((c) => c.type === 'supplier')
    .reduce((s, c) => s + Math.max(0, -c.outstandingDebt), 0)

  // AR aging
  const arAging = useMemo(() => {
    const buckets = { current: 0, d30: 0, d60: 0, d90plus: 0 }
    debts
      .filter((d) => !d.isPaid && d.amount > 0)
      .forEach((d) => {
        const days = today.diff(dayjs(d.dueDate), 'day')
        if (days <= 0) buckets.current += d.amount
        else if (days <= 30) buckets.d30 += d.amount
        else if (days <= 60) buckets.d60 += d.amount
        else buckets.d90plus += d.amount
      })
    return buckets
  }, [debts, today])

  const columns = [
    {
      title: 'Tên',
      dataIndex: 'name',
      render: (v: string, row: Contact) => (
        <Space>
          {row.type === 'customer' ? <UserOutlined /> : <TeamOutlined />}
          <Text
            style={{ cursor: 'pointer', color: '#1677ff' }}
            onClick={() => setDebtContact(row)}
          >
            {v}
          </Text>
        </Space>
      ),
    },
    { title: 'Điện thoại', dataIndex: 'phone', width: 130 },
    {
      title: activeTab === 'customer' ? 'Phải thu (AR)' : 'Phải trả (AP)',
      dataIndex: 'outstandingDebt',
      align: 'right' as const,
      sorter: (a: Contact, b: Contact) =>
        Math.abs(b.outstandingDebt) - Math.abs(a.outstandingDebt),
      render: (v: number, row: Contact) => {
        const abs = Math.abs(v)
        if (abs === 0) return <Text type="secondary">0 ₫</Text>
        // Find oldest unpaid debt
        const oldest = debts
          .filter((d) => d.contactId === row.id && !d.isPaid)
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
        const daysOverdue = oldest ? today.diff(dayjs(oldest.dueDate), 'day') : 0
        return (
          <Text strong style={{ color: debtAgeColor(daysOverdue) }}>
            {formatVND(abs)}
          </Text>
        )
      },
    },
    {
      title: 'Tuổi nợ',
      width: 100,
      render: (_: unknown, row: Contact) => {
        const oldest = debts
          .filter((d) => d.contactId === row.id && !d.isPaid)
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
        if (!oldest) return <Tag>—</Tag>
        const days = today.diff(dayjs(oldest.dueDate), 'day')
        return (
          <Tag color={debtAgeColor(days) === '#52c41a' ? 'green' : debtAgeColor(days) === '#faad14' ? 'warning' : 'error'}>
            {debtAgeLabel(days)}
          </Tag>
        )
      },
    },
    {
      title: 'Giao dịch gần nhất',
      dataIndex: 'lastTransactionDate',
      render: (v: string | null) => v ? dayjs(v).format('DD/MM/YYYY') : '—',
      width: 140,
    },
    {
      title: 'Hành động',
      width: 160,
      render: (_: unknown, row: Contact) => (
        <Space size={4}>
          <Tooltip title="Nhắc nhở">
            <Button
              size="small"
              icon={<MessageOutlined />}
              onClick={() => setReminderContact(row)}
              disabled={row.outstandingDebt === 0}
            />
          </Tooltip>
          <Tooltip title="Sửa">
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => { setEditContact(row); setDrawerOpen(true) }}
            />
          </Tooltip>
          <Popconfirm
            title="Xoá liên hệ này?"
            onConfirm={() => deleteContact(row.id)}
            okText="Xoá"
            cancelText="Hủy"
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      {/* Header */}
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>Quản lý Khách hàng & Nhà cung cấp</Title>
          <Text type="secondary">Theo dõi công nợ và gửi nhắc nhở thanh toán</Text>
        </Col>
        <Col>
          <Space>
            <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
              Nhập CSV
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => { setEditContact(null); setDrawerOpen(true) }}
            >
              Thêm liên hệ
            </Button>
          </Space>
        </Col>
      </Row>

      {/* Summary cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Phải thu (AR)"
              value={totalAR}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Phải trả (AP)"
              value={totalAP}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Khách hàng nợ"
              value={top10.length}
              suffix="đơn vị"
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
      </Row>

      {/* AR/AP Aging */}
      <Card title="Phân tích tuổi nợ phải thu (AR)" style={{ marginBottom: 24 }}>
        <Row gutter={[16, 8]}>
          {[
            { label: 'Hiện tại', value: arAging.current, color: '#52c41a' },
            { label: '1–30 ngày', value: arAging.d30, color: '#faad14' },
            { label: '31–60 ngày', value: arAging.d60, color: '#ff7a00' },
            { label: '90+ ngày', value: arAging.d90plus, color: '#ff4d4f' },
          ].map((b) => (
            <Col key={b.label} xs={12} sm={6}>
              <Statistic
                title={b.label}
                value={b.value}
                formatter={(v) => formatVND(Number(v))}
                valueStyle={{ color: b.color, fontSize: 15 }}
              />
            </Col>
          ))}
        </Row>
      </Card>

      {/* Top debtors */}
      {top10.length > 0 && (
        <Card title="Top 10 khách nợ nhiều nhất" style={{ marginBottom: 24 }}>
          <Table
            dataSource={top10}
            rowKey="id"
            size="small"
            pagination={false}
            scroll={{ x: true }}
            columns={[
              {
                title: '#',
                render: (_: unknown, __: Contact, i: number) => i + 1,
                width: 40,
              },
              { title: 'Khách hàng', dataIndex: 'name' },
              {
                title: 'Số nợ',
                dataIndex: 'outstandingDebt',
                align: 'right',
                render: (v: number) => (
                  <Text strong style={{ color: '#ff4d4f' }}>
                    {formatVND(v)}
                  </Text>
                ),
              },
              {
                title: '',
                render: (_: unknown, row: Contact) => (
                  <Button
                    size="small"
                    icon={<MessageOutlined />}
                    onClick={() => setReminderContact(row)}
                  >
                    Nhắc
                  </Button>
                ),
                width: 80,
              },
            ]}
          />
        </Card>
      )}

      {/* Contact table */}
      <Card
        title={
          <Tabs
            activeKey={activeTab}
            onChange={(k) => setActiveTab(k as 'customer' | 'supplier')}
            items={[
              {
                key: 'customer',
                label: (
                  <Space>
                    Khách hàng
                    <Badge count={contacts.filter((c) => c.type === 'customer').length} color="blue" />
                  </Space>
                ),
              },
              {
                key: 'supplier',
                label: (
                  <Space>
                    Nhà cung cấp
                    <Badge count={contacts.filter((c) => c.type === 'supplier').length} color="orange" />
                  </Space>
                ),
              },
            ]}
          />
        }
        extra={
          <Input
            prefix={<SearchOutlined />}
            placeholder="Tìm theo tên, SĐT..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 220 }}
            allowClear
          />
        }
      >
        <Table
          dataSource={filtered}
          rowKey="id"
          columns={columns}
          size="small"
          scroll={{ x: 700 }}
          pagination={{ pageSize: 15, showTotal: (t) => `${t} liên hệ` }}
        />
      </Card>

      {/* Modals & Drawers */}
      <ContactDrawer
        open={drawerOpen}
        contact={editContact}
        defaultType={activeTab}
        onClose={() => { setDrawerOpen(false); setEditContact(null) }}
      />
      <ReminderModal contact={reminderContact} onClose={() => setReminderContact(null)} />
      <DebtModal contact={debtContact} debts={debts} onClose={() => setDebtContact(null)} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  )
}
