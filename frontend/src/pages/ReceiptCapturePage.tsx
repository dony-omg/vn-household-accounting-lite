import { useRef, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Image,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd'
import {
  CameraOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EyeOutlined,
  FileImageOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { useTransactionStore } from '../store/transactionStore'
import { formatVND } from '../utils/currency'
import { EXPENSE_CATEGORIES, REVENUE_CATEGORIES, type TransactionFormData } from '../types'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const { Title, Text } = Typography

const ALL_CATEGORIES = [...REVENUE_CATEGORIES, ...EXPENSE_CATEGORIES]

// ---------------------------------------------------------------------------
// Receipt store
// ---------------------------------------------------------------------------

interface OcrField {
  value: string | number
  confidence: number // 0-100
}

export interface ScannedReceipt {
  id: string
  imageDataUrl: string
  scannedAt: string
  ocrDate: OcrField
  ocrVendor: OcrField
  ocrAmount: OcrField
  ocrCategory: OcrField
  savedTransactionId: string | null
}

interface ReceiptState {
  receipts: ScannedReceipt[]
  addReceipt: (r: ScannedReceipt) => void
  deleteReceipt: (id: string) => void
  linkToTransaction: (id: string, transactionId: string) => void
}

const useReceiptStore = create<ReceiptState>()(
  persist(
    (set) => ({
      receipts: [],
      addReceipt: (r) => set((s) => ({ receipts: [r, ...s.receipts] })),
      deleteReceipt: (id) => set((s) => ({ receipts: s.receipts.filter((r) => r.id !== id) })),
      linkToTransaction: (id, transactionId) =>
        set((s) => ({
          receipts: s.receipts.map((r) =>
            r.id === id ? { ...r, savedTransactionId: transactionId } : r,
          ),
        })),
    }),
    { name: 'vn-accounting-receipts' },
  ),
)

// ---------------------------------------------------------------------------
// Simulated OCR
// ---------------------------------------------------------------------------

function simulateOCR(_imageDataUrl: string): Promise<Omit<ScannedReceipt, 'id' | 'imageDataUrl' | 'scannedAt' | 'savedTransactionId'>> {
  return new Promise((resolve) => {
    setTimeout(() => {
      // Simulate realistic OCR with varying confidence
      const vendors = ['Siêu thị Co.opmart', 'Cửa hàng Bách Hóa Xanh', 'Điện máy Xanh', 'Xăng dầu Petrolimex', 'VinMart']
      const vendor = vendors[Math.floor(Math.random() * vendors.length)]
      const amount = Math.round((Math.random() * 500 + 50) * 1000)
      const date = dayjs().subtract(Math.floor(Math.random() * 7), 'day').format('YYYY-MM-DD')
      const amtConfidence = 70 + Math.random() * 25
      const dateConfidence = 80 + Math.random() * 15
      const vendorConfidence = 50 + Math.random() * 40

      resolve({
        ocrDate: { value: date, confidence: Math.round(dateConfidence) },
        ocrVendor: { value: vendor, confidence: Math.round(vendorConfidence) },
        ocrAmount: { value: amount, confidence: Math.round(amtConfidence) },
        ocrCategory: { value: 'Chi phí vận hành', confidence: Math.round(55 + Math.random() * 30) },
      })
    }, 2200)
  })
}

// ---------------------------------------------------------------------------
// Confidence indicator
// ---------------------------------------------------------------------------

function ConfidenceTag({ confidence }: { confidence: number }) {
  if (confidence >= 80) return <Tag color="green">{confidence}% tin cậy</Tag>
  if (confidence >= 60) return <Tag color="gold" icon={<WarningOutlined />}>{confidence}% — kiểm tra lại</Tag>
  return <Tag color="red" icon={<WarningOutlined />}>{confidence}% — thấp</Tag>
}

// ---------------------------------------------------------------------------
// Transaction form (pre-filled from OCR)
// ---------------------------------------------------------------------------

interface TransactionFormProps {
  receipt: ScannedReceipt
  onSaved: (transactionId: string) => void
  onCancel: () => void
}

function TransactionFormFromReceipt({ receipt, onSaved, onCancel }: TransactionFormProps) {
  const [form] = Form.useForm()
  const addTransaction = useTransactionStore((s) => s.addTransaction)

  function handleSave() {
    form.validateFields().then((vals) => {
      const data: TransactionFormData = {
        type: 'expense',
        date: vals.date,
        amount: vals.amount,
        category: vals.category,
        description: vals.description,
        paymentMethod: vals.paymentMethod ?? 'cash',
      }
      addTransaction(data)
      message.success('Đã lưu giao dịch từ hóa đơn')
      onSaved(`txn_${Date.now()}`)
    })
  }

  const lowConfidenceFields = [
    receipt.ocrDate.confidence < 80 ? 'Ngày' : null,
    receipt.ocrAmount.confidence < 80 ? 'Số tiền' : null,
    receipt.ocrCategory.confidence < 80 ? 'Danh mục' : null,
  ].filter(Boolean)

  return (
    <div>
      {lowConfidenceFields.length > 0 && (
        <Alert
          message={`Vui lòng kiểm tra lại: ${lowConfidenceFields.join(', ')}`}
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          date: receipt.ocrDate.value as string,
          amount: receipt.ocrAmount.value as number,
          category: receipt.ocrCategory.value as string,
          description: `Hóa đơn từ ${receipt.ocrVendor.value}`,
          paymentMethod: 'cash',
        }}
      >
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              label={
                <Space>
                  <span>Ngày</span>
                  <ConfidenceTag confidence={receipt.ocrDate.confidence} />
                </Space>
              }
              name="date"
              rules={[{ required: true }]}
            >
              <Input
                type="date"
                style={{ borderColor: receipt.ocrDate.confidence < 80 ? '#faad14' : undefined }}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label={
                <Space>
                  <span>Số tiền (VND)</span>
                  <ConfidenceTag confidence={receipt.ocrAmount.confidence} />
                </Space>
              }
              name="amount"
              rules={[{ required: true }]}
            >
              <InputNumber
                style={{
                  width: '100%',
                  borderColor: receipt.ocrAmount.confidence < 80 ? '#faad14' : undefined,
                }}
                formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                parser={(v) => Number(v?.replace(/,/g, '') ?? '0') as 0}
                min={0}
              />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          label={
            <Space>
              <span>Danh mục</span>
              <ConfidenceTag confidence={receipt.ocrCategory.confidence} />
            </Space>
          }
          name="category"
          rules={[{ required: true }]}
        >
          <Select
            options={ALL_CATEGORIES.map((c) => ({ value: c, label: c }))}
            style={{ borderColor: receipt.ocrCategory.confidence < 80 ? '#faad14' : undefined }}
          />
        </Form.Item>
        <Form.Item label="Mô tả" name="description" rules={[{ required: true }]}>
          <Input placeholder="Mô tả giao dịch" />
        </Form.Item>
        <Form.Item label="Phương thức thanh toán" name="paymentMethod">
          <Select
            options={[
              { value: 'cash', label: 'Tiền mặt' },
              { value: 'bank_transfer', label: 'Chuyển khoản' },
              { value: 'card', label: 'Thẻ' },
            ]}
          />
        </Form.Item>
      </Form>
      <Space>
        <Button onClick={onCancel}>Hủy</Button>
        <Button type="primary" icon={<CheckCircleOutlined />} onClick={handleSave}>
          Lưu giao dịch
        </Button>
      </Space>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function ReceiptCapturePage() {
  useDocumentTitle('Chụp hóa đơn')

  const receipts = useReceiptStore((s) => s.receipts)
  const addReceipt = useReceiptStore((s) => s.addReceipt)
  const deleteReceipt = useReceiptStore((s) => s.deleteReceipt)
  const linkToTransaction = useReceiptStore((s) => s.linkToTransaction)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [processingReceipt, setProcessingReceipt] = useState<ScannedReceipt | null>(null)
  const [activeReceipt, setActiveReceipt] = useState<ScannedReceipt | null>(null)
  const [previewReceipt, setPreviewReceipt] = useState<ScannedReceipt | null>(null)

  function handleImageFile(file: File) {
    const reader = new FileReader()
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string
      const tempReceipt: ScannedReceipt = {
        id: `rcpt_${Date.now()}`,
        imageDataUrl: dataUrl,
        scannedAt: new Date().toISOString(),
        ocrDate: { value: '', confidence: 0 },
        ocrVendor: { value: '', confidence: 0 },
        ocrAmount: { value: 0, confidence: 0 },
        ocrCategory: { value: '', confidence: 0 },
        savedTransactionId: null,
      }
      setProcessingReceipt(tempReceipt)

      try {
        const ocr = await simulateOCR(dataUrl)
        const finalReceipt: ScannedReceipt = { ...tempReceipt, ...ocr }
        addReceipt(finalReceipt)
        setProcessingReceipt(null)
        setActiveReceipt(finalReceipt)
      } catch {
        setProcessingReceipt(null)
        message.error('Lỗi nhận diện hóa đơn')
      }
    }
    reader.readAsDataURL(file)
  }

  function handleCameraCapture() {
    fileInputRef.current?.click()
  }

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>Chụp & nhận diện hóa đơn</Title>
          <Text type="secondary">Chụp ảnh hóa đơn để tự động điền thông tin giao dịch</Text>
        </Col>
      </Row>

      {/* Capture area */}
      <Card style={{ marginBottom: 24 }}>
        {processingReceipt ? (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <Spin size="large" />
            <div style={{ marginTop: 16 }}>
              <Text strong>Đang nhận diện hóa đơn...</Text>
            </div>
            <div style={{ marginTop: 8 }}>
              <Text type="secondary">Vui lòng đợi trong giây lát</Text>
            </div>
            <Progress percent={75} status="active" style={{ maxWidth: 300, margin: '16px auto 0' }} />
          </div>
        ) : (
          <Row gutter={24} align="middle">
            <Col xs={24} sm={12} style={{ textAlign: 'center' }}>
              <div
                style={{
                  border: '2px dashed #d9d9d9',
                  borderRadius: 8,
                  padding: '40px 24px',
                  cursor: 'pointer',
                  transition: 'border-color 0.2s',
                }}
                onClick={handleCameraCapture}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#1677ff')}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#d9d9d9')}
              >
                <CameraOutlined style={{ fontSize: 48, color: '#1677ff', marginBottom: 12 }} />
                <div>
                  <Text strong style={{ fontSize: 15 }}>Chụp ảnh hóa đơn</Text>
                </div>
                <div>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Nhấn để mở camera hoặc chọn ảnh từ thư viện
                  </Text>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) handleImageFile(file)
                    e.target.value = ''
                  }}
                />
              </div>
            </Col>
            <Col xs={24} sm={12}>
              <Upload.Dragger
                accept="image/*"
                showUploadList={false}
                beforeUpload={(file) => { handleImageFile(file); return false }}
              >
                <p className="ant-upload-drag-icon">
                  <FileImageOutlined style={{ fontSize: 36, color: '#1677ff' }} />
                </p>
                <p className="ant-upload-text">Kéo thả ảnh vào đây</p>
                <p className="ant-upload-hint">Hỗ trợ JPG, PNG, HEIC</p>
              </Upload.Dragger>
            </Col>
          </Row>
        )}
      </Card>

      {/* Active receipt (just scanned) */}
      {activeReceipt && !activeReceipt.savedTransactionId && (
        <Card
          title="Kết quả nhận diện — điền vào giao dịch"
          style={{ marginBottom: 24, borderColor: '#1677ff' }}
          extra={
            <Button
              size="small"
              onClick={() => setActiveReceipt(null)}
            >
              Bỏ qua
            </Button>
          }
        >
          <Row gutter={24}>
            <Col xs={24} sm={8}>
              <Image
                src={activeReceipt.imageDataUrl}
                alt="Receipt"
                style={{ maxHeight: 300, objectFit: 'contain', borderRadius: 4 }}
              />
              <div style={{ marginTop: 8 }}>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  Nhà cung cấp: {String(activeReceipt.ocrVendor.value)}{' '}
                  <ConfidenceTag confidence={activeReceipt.ocrVendor.confidence} />
                </Text>
              </div>
            </Col>
            <Col xs={24} sm={16}>
              <TransactionFormFromReceipt
                receipt={activeReceipt}
                onSaved={(txnId) => {
                  linkToTransaction(activeReceipt.id, txnId)
                  setActiveReceipt(null)
                  message.success('Hóa đơn đã được lưu và đính kèm vào giao dịch')
                }}
                onCancel={() => setActiveReceipt(null)}
              />
            </Col>
          </Row>
        </Card>
      )}

      {/* Document vault */}
      <Card title="Kho hóa đơn đã chụp">
        {receipts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <FileImageOutlined style={{ fontSize: 48, color: '#ccc', marginBottom: 12 }} />
            <div><Text type="secondary">Chưa có hóa đơn nào. Chụp ảnh để bắt đầu.</Text></div>
          </div>
        ) : (
          <Table
            dataSource={receipts}
            rowKey="id"
            size="small"
            scroll={{ x: 600 }}
            pagination={{ pageSize: 10 }}
            columns={[
              {
                title: 'Ảnh',
                dataIndex: 'imageDataUrl',
                width: 60,
                render: (url: string, row: ScannedReceipt) => (
                  <Image
                    src={url}
                    width={40}
                    height={40}
                    style={{ objectFit: 'cover', borderRadius: 4, cursor: 'pointer' }}
                    preview={false}
                    onClick={() => setPreviewReceipt(row)}
                  />
                ),
              },
              {
                title: 'Nhà cung cấp',
                dataIndex: ['ocrVendor', 'value'],
                render: (v: string) => v || '—',
              },
              {
                title: 'Ngày',
                dataIndex: ['ocrDate', 'value'],
                render: (v: string) => v ? dayjs(v).format('DD/MM/YYYY') : '—',
                width: 100,
              },
              {
                title: 'Số tiền',
                dataIndex: ['ocrAmount', 'value'],
                align: 'right' as const,
                render: (v: number) => v ? formatVND(v) : '—',
              },
              {
                title: 'Trạng thái',
                render: (_: unknown, row: ScannedReceipt) =>
                  row.savedTransactionId ? (
                    <Tag color="green" icon={<CheckCircleOutlined />}>Đã lưu giao dịch</Tag>
                  ) : (
                    <Tag color="warning">Chưa lưu</Tag>
                  ),
              },
              {
                title: 'Hành động',
                width: 120,
                render: (_: unknown, row: ScannedReceipt) => (
                  <Space size={4}>
                    <Tooltip title="Xem chi tiết">
                      <Button
                        size="small"
                        icon={<EyeOutlined />}
                        onClick={() => setPreviewReceipt(row)}
                      />
                    </Tooltip>
                    {!row.savedTransactionId && (
                      <Tooltip title="Tạo giao dịch">
                        <Button
                          size="small"
                          type="primary"
                          icon={<CheckCircleOutlined />}
                          onClick={() => setActiveReceipt(row)}
                        />
                      </Tooltip>
                    )}
                    <Popconfirm
                      title="Xoá hóa đơn này?"
                      onConfirm={() => deleteReceipt(row.id)}
                      okText="Xoá"
                      cancelText="Hủy"
                    >
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Card>

      {/* Preview modal */}
      <Modal
        title="Xem hóa đơn"
        open={!!previewReceipt}
        onCancel={() => setPreviewReceipt(null)}
        footer={<Button onClick={() => setPreviewReceipt(null)}>Đóng</Button>}
        width={500}
      >
        {previewReceipt && (
          <div>
            <Image
              src={previewReceipt.imageDataUrl}
              alt="Receipt preview"
              style={{ width: '100%', maxHeight: 400, objectFit: 'contain' }}
            />
            <Divider />
            <Row gutter={[8, 8]}>
              {[
                { label: 'Nhà cung cấp', field: previewReceipt.ocrVendor },
                { label: 'Ngày', field: previewReceipt.ocrDate },
                { label: 'Số tiền', field: previewReceipt.ocrAmount },
                { label: 'Danh mục', field: previewReceipt.ocrCategory },
              ].map(({ label, field }) => (
                <Col key={label} span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
                  <div>
                    <Text>{String(field.value || '—')}</Text>
                    {field.confidence > 0 && <ConfidenceTag confidence={field.confidence} />}
                  </div>
                </Col>
              ))}
            </Row>
            <div style={{ marginTop: 12 }}>
              <Text type="secondary" style={{ fontSize: 11 }}>
                Chụp lúc: {dayjs(previewReceipt.scannedAt).format('HH:mm DD/MM/YYYY')}
              </Text>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
