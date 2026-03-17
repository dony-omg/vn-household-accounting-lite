import { useState } from 'react'
import {
  Button,
  Table,
  Tag,
  Space,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  InputNumber,
  Popconfirm,
  Typography,
  Row,
  Col,
  Card,
  Tabs,
  Descriptions,
  Alert,
  Upload,
  Badge,
  Divider,
  Empty,
} from 'antd'
import {
  PlusOutlined,
  DeleteOutlined,
  EyeOutlined,
  SendOutlined,
  StopOutlined,
  SafetyCertificateOutlined,
  UploadOutlined,
  UsbOutlined,
  FileTextOutlined,
} from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import dayjs from 'dayjs'
import {
  useInvoiceStore,
  calcInvoiceTotals,
  calcLineItemSubtotal,
  calcLineItemVat,
} from '../store/invoiceStore'
import { formatVND } from '../utils/currency'
import type {
  EInvoice,
  EInvoiceFormData,
  InvoiceLineItem,
  VatRate,
  CertificateType,
} from '../types'
import {
  E_INVOICE_STATUS_LABELS,
  E_INVOICE_STATUS_COLORS,
  VAT_RATE_OPTIONS,
  INVOICE_SERIES_OPTIONS,
} from '../types'

const { Title, Text } = Typography

// ─── Invoice Detail Modal ─────────────────────────────────────────────────────

function InvoiceDetailModal({
  invoice,
  open,
  onClose,
}: {
  invoice: EInvoice | null
  open: boolean
  onClose: () => void
}) {
  const { certificates } = useInvoiceStore()
  if (!invoice) return null

  const cert = certificates.find((c) => c.id === invoice.certificateId)
  const { subtotal, vatTotal, grandTotal } = calcInvoiceTotals(invoice.lineItems)

  const lineColumns: ColumnsType<InvoiceLineItem> = [
    { title: 'STT', render: (_, __, i) => i + 1, width: 50 },
    { title: 'Tên hàng hóa/dịch vụ', dataIndex: 'description' },
    { title: 'ĐVT', dataIndex: 'unit', width: 80 },
    { title: 'Số lượng', dataIndex: 'quantity', align: 'right', width: 90 },
    {
      title: 'Đơn giá',
      dataIndex: 'unitPrice',
      align: 'right',
      width: 130,
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Thuế VAT',
      dataIndex: 'vatRate',
      align: 'right',
      width: 90,
      render: (v: VatRate) => `${v}%`,
    },
    {
      title: 'Thành tiền',
      align: 'right',
      width: 140,
      render: (_, li) =>
        formatVND(calcLineItemSubtotal(li.quantity, li.unitPrice) + calcLineItemVat(li.quantity, li.unitPrice, li.vatRate)),
    },
  ]

  return (
    <Modal
      title={
        <Space>
          <FileTextOutlined />
          Hóa đơn điện tử #{invoice.invoiceNumber}
          <Tag color={E_INVOICE_STATUS_COLORS[invoice.status]}>
            {E_INVOICE_STATUS_LABELS[invoice.status]}
          </Tag>
        </Space>
      }
      open={open}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Đóng</Button>}
      width={800}
    >
      <Descriptions column={2} bordered size="small" style={{ marginBottom: 16 }}>
        <Descriptions.Item label="Ký hiệu">{invoice.series}</Descriptions.Item>
        <Descriptions.Item label="Số">{invoice.invoiceNumber}</Descriptions.Item>
        <Descriptions.Item label="Ngày phát hành">{invoice.issueDate}</Descriptions.Item>
        <Descriptions.Item label="Trạng thái">
          <Tag color={E_INVOICE_STATUS_COLORS[invoice.status]}>
            {E_INVOICE_STATUS_LABELS[invoice.status]}
          </Tag>
        </Descriptions.Item>
      </Descriptions>

      <Title level={5}>Thông tin người mua</Title>
      <Descriptions column={2} bordered size="small" style={{ marginBottom: 16 }}>
        <Descriptions.Item label="Tên">{invoice.buyer.name}</Descriptions.Item>
        <Descriptions.Item label="MST">{invoice.buyer.taxCode || '—'}</Descriptions.Item>
        <Descriptions.Item label="Địa chỉ" span={2}>
          {invoice.buyer.address || '—'}
        </Descriptions.Item>
        <Descriptions.Item label="Email">{invoice.buyer.email || '—'}</Descriptions.Item>
        <Descriptions.Item label="Điện thoại">{invoice.buyer.phone || '—'}</Descriptions.Item>
      </Descriptions>

      <Title level={5}>Danh sách hàng hóa/dịch vụ</Title>
      <Table
        dataSource={invoice.lineItems}
        columns={lineColumns}
        rowKey="id"
        pagination={false}
        size="small"
        bordered
        style={{ marginBottom: 12 }}
      />

      <Row justify="end">
        <Col>
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="Tổng tiền hàng">{formatVND(subtotal)}</Descriptions.Item>
            <Descriptions.Item label="Tổng VAT">{formatVND(vatTotal)}</Descriptions.Item>
            <Descriptions.Item label={<strong>Tổng cộng</strong>}>
              <strong style={{ color: '#1677ff' }}>{formatVND(grandTotal)}</strong>
            </Descriptions.Item>
          </Descriptions>
        </Col>
      </Row>

      {invoice.notes && (
        <div style={{ marginTop: 12 }}>
          <Text type="secondary">Ghi chú: {invoice.notes}</Text>
        </div>
      )}

      {cert && (
        <div style={{ marginTop: 16 }}>
          <Text type="secondary">
            <SafetyCertificateOutlined /> Ký bởi: {cert.name} ({cert.issuedTo})
          </Text>
        </div>
      )}

      {invoice.gdtSubmissionCode && (
        <Alert
          style={{ marginTop: 12 }}
          type="success"
          message={`Mã CQT: ${invoice.gdtSubmissionCode}`}
          description={`Gửi CQT lúc: ${invoice.gdtSubmissionAt ? new Date(invoice.gdtSubmissionAt).toLocaleString('vi-VN') : '—'}`}
        />
      )}

      {invoice.status === 'cancelled' && invoice.cancelReason && (
        <Alert
          style={{ marginTop: 12 }}
          type="error"
          message="Hóa đơn đã hủy"
          description={`Lý do: ${invoice.cancelReason}`}
        />
      )}
    </Modal>
  )
}

// ─── Line Item Editor ─────────────────────────────────────────────────────────

interface LineItemRowProps {
  item: InvoiceLineItem
  onChange: (updated: InvoiceLineItem) => void
  onRemove: () => void
}

function LineItemRow({ item, onChange, onRemove }: LineItemRowProps) {
  const subtotal = calcLineItemSubtotal(item.quantity, item.unitPrice)
  const vatAmt = calcLineItemVat(item.quantity, item.unitPrice, item.vatRate)

  return (
    <Row gutter={8} align="middle" style={{ marginBottom: 8 }}>
      <Col flex="3">
        <Input
          placeholder="Tên hàng hóa/dịch vụ *"
          value={item.description}
          onChange={(e) => onChange({ ...item, description: e.target.value })}
        />
      </Col>
      <Col flex="1">
        <Input
          placeholder="ĐVT *"
          value={item.unit}
          onChange={(e) => onChange({ ...item, unit: e.target.value })}
        />
      </Col>
      <Col flex="1">
        <InputNumber
          placeholder="SL"
          min={0.001}
          step={1}
          value={item.quantity}
          onChange={(v) => onChange({ ...item, quantity: v ?? 1 })}
          style={{ width: '100%' }}
        />
      </Col>
      <Col flex="2">
        <InputNumber
          placeholder="Đơn giá"
          min={0}
          step={1000}
          value={item.unitPrice}
          onChange={(v) => onChange({ ...item, unitPrice: v ?? 0 })}
          formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
          parser={(v) => Number((v ?? '').replace(/\./g, '')) as 0}
          style={{ width: '100%' }}
        />
      </Col>
      <Col flex="1">
        <Select
          value={item.vatRate}
          onChange={(v) => onChange({ ...item, vatRate: v })}
          options={VAT_RATE_OPTIONS}
          style={{ width: '100%' }}
        />
      </Col>
      <Col flex="2" style={{ textAlign: 'right' }}>
        <Text style={{ fontSize: 13 }}>{formatVND(subtotal + vatAmt)}</Text>
      </Col>
      <Col>
        <Button
          type="text"
          danger
          icon={<DeleteOutlined />}
          onClick={onRemove}
          size="small"
        />
      </Col>
    </Row>
  )
}

// ─── Create/Edit Invoice Modal ────────────────────────────────────────────────

function InvoiceFormModal({
  open,
  onClose,
  editingInvoice,
}: {
  open: boolean
  onClose: () => void
  editingInvoice?: EInvoice | null
}) {
  const { addInvoice, updateInvoice, certificates } = useInvoiceStore()
  const [form] = Form.useForm()
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>(
    editingInvoice?.lineItems ?? [
      { id: `li_${Date.now()}`, description: '', unit: '', quantity: 1, unitPrice: 0, vatRate: 10 },
    ],
  )
  const [submitting, setSubmitting] = useState(false)

  const certOptions = certificates.map((c) => ({
    value: c.id,
    label: `${c.name} — hết hạn ${c.expiresAt}`,
  }))

  const addLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      { id: `li_${Date.now()}`, description: '', unit: '', quantity: 1, unitPrice: 0, vatRate: 10 },
    ])
  }

  const removeLineItem = (id: string) => {
    setLineItems((prev) => prev.filter((li) => li.id !== id))
  }

  const updateLineItem = (id: string, updated: InvoiceLineItem) => {
    setLineItems((prev) => prev.map((li) => (li.id === id ? updated : li)))
  }

  const { subtotal, vatTotal, grandTotal } = calcInvoiceTotals(lineItems)

  const handleOk = async () => {
    setSubmitting(true)
    try {
      const values = await form.validateFields()

      // Validate line items
      const lineErrors: string[] = []
      lineItems.forEach((li, idx) => {
        if (!li.description.trim()) lineErrors.push(`Dòng ${idx + 1}: Tên hàng hóa bắt buộc`)
        if (!li.unit.trim()) lineErrors.push(`Dòng ${idx + 1}: Đơn vị tính bắt buộc`)
      })
      if (lineItems.length === 0) lineErrors.push('Phải có ít nhất một mặt hàng')
      if (lineErrors.length > 0) {
        Modal.error({ title: 'Lỗi dữ liệu', content: lineErrors.join('\n') })
        return
      }

      const formData: EInvoiceFormData = {
        series: values.series,
        issueDate: values.issueDate ? dayjs(values.issueDate).format('YYYY-MM-DD') : '',
        buyer: {
          name: values.buyerName,
          taxCode: values.buyerTaxCode,
          address: values.buyerAddress,
          email: values.buyerEmail,
          phone: values.buyerPhone,
        },
        lineItems,
        notes: values.notes,
        certificateId: values.certificateId,
      }

      if (editingInvoice) {
        updateInvoice(editingInvoice.id, formData)
      } else {
        addInvoice(formData)
      }
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const initialValues = editingInvoice
    ? {
        series: editingInvoice.series,
        issueDate: dayjs(editingInvoice.issueDate),
        buyerName: editingInvoice.buyer.name,
        buyerTaxCode: editingInvoice.buyer.taxCode,
        buyerAddress: editingInvoice.buyer.address,
        buyerEmail: editingInvoice.buyer.email,
        buyerPhone: editingInvoice.buyer.phone,
        notes: editingInvoice.notes,
        certificateId: editingInvoice.certificateId,
      }
    : {
        series: INVOICE_SERIES_OPTIONS[0],
        issueDate: dayjs(),
      }

  return (
    <Modal
      title={editingInvoice ? 'Sửa hóa đơn điện tử' : 'Tạo hóa đơn điện tử'}
      open={open}
      onOk={handleOk}
      onCancel={onClose}
      okText={editingInvoice ? 'Lưu' : 'Tạo hóa đơn'}
      cancelText="Hủy"
      confirmLoading={submitting}
      width={900}
      destroyOnClose
    >
      <Form form={form} layout="vertical" initialValues={initialValues} preserve={false}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="series" label="Ký hiệu hóa đơn" rules={[{ required: true, message: 'Bắt buộc' }]}>
              <Select options={INVOICE_SERIES_OPTIONS.map((s) => ({ label: s, value: s }))} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="issueDate" label="Ngày phát hành" rules={[{ required: true, message: 'Bắt buộc' }]}>
              <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
            </Form.Item>
          </Col>
        </Row>

        <Divider plain>
          Thông tin người mua
        </Divider>

        <Row gutter={16}>
          <Col span={16}>
            <Form.Item name="buyerName" label="Tên người mua" rules={[{ required: true, message: 'Bắt buộc' }]}>
              <Input placeholder="Tên cá nhân hoặc công ty" />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="buyerTaxCode" label="Mã số thuế">
              <Input placeholder="0123456789" />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="buyerAddress" label="Địa chỉ">
          <Input placeholder="Địa chỉ người mua" />
        </Form.Item>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="buyerEmail" label="Email">
              <Input placeholder="email@example.com" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="buyerPhone" label="Điện thoại">
              <Input placeholder="09x xxx xxxx" />
            </Form.Item>
          </Col>
        </Row>

        <Divider plain>
          Danh sách hàng hóa/dịch vụ
        </Divider>

        <Row gutter={8} style={{ marginBottom: 4, fontSize: 12, color: '#888' }}>
          <Col flex="3">Tên hàng hóa/dịch vụ</Col>
          <Col flex="1">ĐVT</Col>
          <Col flex="1">Số lượng</Col>
          <Col flex="2">Đơn giá</Col>
          <Col flex="1">VAT</Col>
          <Col flex="2" style={{ textAlign: 'right' }}>Thành tiền</Col>
          <Col style={{ width: 32 }} />
        </Row>

        {lineItems.map((li) => (
          <LineItemRow
            key={li.id}
            item={li}
            onChange={(updated) => updateLineItem(li.id, updated)}
            onRemove={() => removeLineItem(li.id)}
          />
        ))}

        {lineItems.length === 0 && (
          <div style={{ textAlign: 'center', padding: '16px 0', color: '#999' }}>
            Chưa có mặt hàng nào. Nhấn thêm để bắt đầu.
          </div>
        )}

        <Button type="dashed" icon={<PlusOutlined />} onClick={addLineItem} style={{ width: '100%', marginBottom: 12 }}>
          Thêm mặt hàng
        </Button>

        <Row justify="end" style={{ marginBottom: 16 }}>
          <Col>
            <Space direction="vertical" align="end" size={2}>
              <Text>Tổng tiền hàng: <strong>{formatVND(subtotal)}</strong></Text>
              <Text>Tổng VAT: <strong>{formatVND(vatTotal)}</strong></Text>
              <Text style={{ fontSize: 16 }}>
                Tổng cộng: <strong style={{ color: '#1677ff' }}>{formatVND(grandTotal)}</strong>
              </Text>
            </Space>
          </Col>
        </Row>

        <Form.Item name="notes" label="Ghi chú">
          <Input.TextArea rows={2} placeholder="Ghi chú thêm (nếu có)..." />
        </Form.Item>

        <Form.Item name="certificateId" label="Chứng thư số ký">
          <Select
            allowClear
            placeholder="Chọn chứng thư số để ký hóa đơn..."
            options={certOptions}
            notFoundContent={<span style={{ color: '#999' }}>Chưa có chứng thư số. Vui lòng thêm trong tab Chứng thư số.</span>}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

// ─── Certificate Management Tab ───────────────────────────────────────────────

function CertificateTab() {
  const { certificates, addCertificate, removeCertificate } = useInvoiceStore()
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [certType, setCertType] = useState<CertificateType>('soft_cert')
  const [form] = Form.useForm()

  const handleAdd = async () => {
    const values = await form.validateFields()
    addCertificate(certType, values.name, values.issuedTo, values.expiresAt)
    form.resetFields()
    setAddModalOpen(false)
  }

  const columns: ColumnsType<(typeof certificates)[0]> = [
    {
      title: 'Loại',
      dataIndex: 'type',
      width: 140,
      render: (type: CertificateType) =>
        type === 'usb_token' ? (
          <Tag icon={<UsbOutlined />} color="blue">USB Token</Tag>
        ) : (
          <Tag icon={<UploadOutlined />} color="purple">Soft Cert</Tag>
        ),
    },
    { title: 'Tên chứng thư', dataIndex: 'name' },
    { title: 'Cấp cho', dataIndex: 'issuedTo' },
    {
      title: 'Hết hạn',
      dataIndex: 'expiresAt',
      width: 120,
      render: (d: string) => {
        const expired = new Date(d) < new Date()
        return <span style={{ color: expired ? '#cf1322' : undefined }}>{d}</span>
      },
    },
    {
      title: 'Thao tác',
      width: 90,
      render: (_, record) => (
        <Popconfirm
          title="Xóa chứng thư số này?"
          onConfirm={() => removeCertificate(record.id)}
          okText="Xóa"
          cancelText="Hủy"
        >
          <Button type="text" danger icon={<DeleteOutlined />} size="small" />
        </Popconfirm>
      ),
    },
  ]

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Col>
          <Title level={5} style={{ margin: 0 }}>Chứng thư số</Title>
        </Col>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAddModalOpen(true)}>
            Thêm chứng thư
          </Button>
        </Col>
      </Row>

      {certificates.length === 0 ? (
        <Empty description="Chưa có chứng thư số nào" />
      ) : (
        <Table dataSource={certificates} columns={columns} rowKey="id" pagination={false} size="small" bordered />
      )}

      <Modal
        title="Thêm chứng thư số"
        open={addModalOpen}
        onOk={handleAdd}
        onCancel={() => { setAddModalOpen(false); form.resetFields() }}
        okText="Thêm"
        cancelText="Hủy"
        destroyOnClose
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item label="Loại chứng thư">
            <Select
              value={certType}
              onChange={setCertType}
              options={[
                { label: 'USB Token (cắm trực tiếp)', value: 'usb_token' },
                { label: 'Soft Cert (tải file lên)', value: 'soft_cert' },
              ]}
            />
          </Form.Item>

          {certType === 'usb_token' && (
            <Alert
              type="info"
              style={{ marginBottom: 12 }}
              message="Kết nối USB Token"
              description="Vui lòng cắm USB Token vào máy tính. Hệ thống sẽ tự nhận diện khi bạn điền tên bên dưới."
            />
          )}

          {certType === 'soft_cert' && (
            <Form.Item label="Tải file chứng thư (.p12 / .pfx)">
              <Upload accept=".p12,.pfx" maxCount={1} beforeUpload={() => false}>
                <Button icon={<UploadOutlined />}>Chọn file</Button>
              </Upload>
            </Form.Item>
          )}

          <Form.Item name="name" label="Tên chứng thư" rules={[{ required: true, message: 'Bắt buộc' }]}>
            <Input placeholder="VD: Chứng thư số mềm - Cty TNHH ABC" />
          </Form.Item>
          <Form.Item name="issuedTo" label="Cấp cho" rules={[{ required: true, message: 'Bắt buộc' }]}>
            <Input placeholder="Tên cá nhân/doanh nghiệp được cấp" />
          </Form.Item>
          <Form.Item name="expiresAt" label="Ngày hết hạn" rules={[{ required: true, message: 'Bắt buộc' }]}>
            <Input type="date" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

// ─── Cancel/Void Modal ────────────────────────────────────────────────────────

function CancelInvoiceModal({
  invoice,
  open,
  onClose,
}: {
  invoice: EInvoice | null
  open: boolean
  onClose: () => void
}) {
  const { cancelInvoice } = useInvoiceStore()
  const [reason, setReason] = useState('')

  const handleConfirm = () => {
    if (!invoice) return
    cancelInvoice(invoice.id, reason)
    setReason('')
    onClose()
  }

  return (
    <Modal
      title={
        <Space>
          <StopOutlined style={{ color: '#cf1322' }} />
          Hủy hóa đơn #{invoice?.invoiceNumber}
        </Space>
      }
      open={open}
      onOk={handleConfirm}
      onCancel={() => { setReason(''); onClose() }}
      okText="Xác nhận hủy"
      okButtonProps={{ danger: true, disabled: !reason.trim() }}
      cancelText="Đóng"
    >
      <Alert
        type="warning"
        message="Thao tác không thể hoàn tác"
        description="Hóa đơn sau khi hủy sẽ không thể khôi phục. Vui lòng nhập lý do hủy bên dưới."
        style={{ marginBottom: 16 }}
      />
      <Input.TextArea
        rows={3}
        placeholder="Lý do hủy hóa đơn *"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </Modal>
  )
}

// ─── Invoice List Tab ─────────────────────────────────────────────────────────

function InvoiceListTab() {
  const { invoices, sendInvoice } = useInvoiceStore()
  const [createOpen, setCreateOpen] = useState(false)
  const [detailInvoice, setDetailInvoice] = useState<EInvoice | null>(null)
  const [cancelInvoice, setCancelInvoice] = useState<EInvoice | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const filtered = statusFilter === 'all' ? invoices : invoices.filter((i) => i.status === statusFilter)

  const columns: ColumnsType<EInvoice> = [
    {
      title: 'Số HĐ',
      dataIndex: 'invoiceNumber',
      width: 100,
      render: (n: string, rec) => (
        <Button type="link" size="small" onClick={() => setDetailInvoice(rec)}>
          {n}
        </Button>
      ),
    },
    { title: 'Ký hiệu', dataIndex: 'series', width: 100 },
    { title: 'Ngày', dataIndex: 'issueDate', width: 110, sorter: (a, b) => a.issueDate.localeCompare(b.issueDate), defaultSortOrder: 'descend' },
    {
      title: 'Người mua',
      dataIndex: ['buyer', 'name'],
      ellipsis: true,
    },
    {
      title: 'Tổng tiền',
      align: 'right',
      width: 150,
      render: (_, inv) => {
        const { grandTotal } = calcInvoiceTotals(inv.lineItems)
        return <strong>{formatVND(grandTotal)}</strong>
      },
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 130,
      render: (status: EInvoice['status']) => (
        <Tag color={E_INVOICE_STATUS_COLORS[status]}>{E_INVOICE_STATUS_LABELS[status]}</Tag>
      ),
    },
    {
      title: 'Thao tác',
      width: 130,
      render: (_, record) => (
        <Space size="small">
          <Button
            type="text"
            icon={<EyeOutlined />}
            size="small"
            onClick={() => setDetailInvoice(record)}
            title="Xem chi tiết"
          />
          {record.status === 'draft' && (
            <Popconfirm
              title="Gửi hóa đơn này đến CQT?"
              onConfirm={() => sendInvoice(record.id)}
              okText="Gửi"
              cancelText="Hủy"
            >
              <Button
                type="text"
                icon={<SendOutlined />}
                size="small"
                title="Gửi CQT"
              />
            </Popconfirm>
          )}
          {(record.status === 'draft' || record.status === 'sent') && (
            <Button
              type="text"
              danger
              icon={<StopOutlined />}
              size="small"
              title="Hủy hóa đơn"
              onClick={() => setCancelInvoice(record)}
            />
          )}
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Col>
          <Space>
            <Text>Lọc trạng thái:</Text>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 160 }}
              options={[
                { label: 'Tất cả', value: 'all' },
                ...Object.entries(E_INVOICE_STATUS_LABELS).map(([v, l]) => ({ label: l, value: v })),
              ]}
            />
          </Space>
        </Col>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
            Tạo hóa đơn
          </Button>
        </Col>
      </Row>

      <Table
        dataSource={filtered}
        columns={columns}
        rowKey="id"
        pagination={{ pageSize: 20, showSizeChanger: true }}
        size="small"
        bordered
      />

      <InvoiceFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <InvoiceDetailModal
        invoice={detailInvoice}
        open={!!detailInvoice}
        onClose={() => setDetailInvoice(null)}
      />
      <CancelInvoiceModal
        invoice={cancelInvoice}
        open={!!cancelInvoice}
        onClose={() => setCancelInvoice(null)}
      />
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function EInvoicePage() {
  const { invoices } = useInvoiceStore()

  const draftCount = invoices.filter((i) => i.status === 'draft').length
  const sentCount = invoices.filter((i) => i.status === 'sent').length
  const confirmedCount = invoices.filter((i) => i.status === 'confirmed').length
  const cancelledCount = invoices.filter((i) => i.status === 'cancelled').length

  return (
    <div>
      <Title level={3}>Hóa đơn điện tử</Title>

      {/* Summary */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Badge color="default" text={<Text>Nháp</Text>} />
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{draftCount}</div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Badge color="blue" text={<Text>Đã gửi</Text>} />
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{sentCount}</div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Badge color="green" text={<Text>Đã xác nhận</Text>} />
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{confirmedCount}</div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Badge color="red" text={<Text>Đã hủy</Text>} />
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{cancelledCount}</div>
          </Card>
        </Col>
      </Row>

      <Tabs
        defaultActiveKey="invoices"
        items={[
          {
            key: 'invoices',
            label: (
              <Space>
                <FileTextOutlined />
                Danh sách hóa đơn
              </Space>
            ),
            children: <InvoiceListTab />,
          },
          {
            key: 'certificates',
            label: (
              <Space>
                <SafetyCertificateOutlined />
                Chứng thư số
              </Space>
            ),
            children: <CertificateTab />,
          },
        ]}
      />
    </div>
  )
}
