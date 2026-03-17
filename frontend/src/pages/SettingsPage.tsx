import { useState } from 'react'
import {
  Tabs,
  Form,
  Input,
  Select,
  Radio,
  Button,
  Typography,
  Space,
  Alert,
  Tag,
  Table,
  message,
  Card,
  Divider,
  Badge,
  Empty,
} from 'antd'
import {
  SaveOutlined,
  PlusOutlined,
  HistoryOutlined,
} from '@ant-design/icons'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useBusinessStore } from '../store/businessStore'
import type { BusinessProfile, BusinessSector, SettingsAuditEntry } from '../types'
import { SECTOR_LABELS, SECTOR_RATES } from '../types'

const { Title, Text } = Typography
const { Option } = Select

const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: i + 1,
  label: `Tháng ${i + 1}`,
}))

function validateMst(mst: string): boolean {
  return /^\d{10}$/.test(mst) || /^\d{13}$/.test(mst)
}

function BusinessProfileTab() {
  const { profile, updateProfile } = useBusinessStore()
  const [form] = Form.useForm<BusinessProfile>()

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      const changedFields: Record<string, string> = {}
      if (profile) {
        for (const key of Object.keys(values) as (keyof BusinessProfile)[]) {
          if (String(profile[key]) !== String(values[key as keyof typeof values])) {
            changedFields[key] = String(profile[key])
          }
        }
      }
      updateProfile(values, changedFields)
      message.success('Đã lưu thông tin doanh nghiệp')
    } catch {
      // validation errors shown inline
    }
  }

  if (!profile) {
    return (
      <Empty description="Chưa thiết lập thông tin doanh nghiệp. Vui lòng chạy trình hướng dẫn thiết lập." />
    )
  }

  return (
    <Form form={form} layout="vertical" initialValues={profile} style={{ maxWidth: 520 }}>
      <Title level={5}>Thông tin cơ bản</Title>
      <Form.Item
        label="Tên doanh nghiệp / Hộ kinh doanh"
        name="businessName"
        rules={[{ required: true, message: 'Vui lòng nhập tên doanh nghiệp' }]}
      >
        <Input />
      </Form.Item>
      <Form.Item
        label="Họ và tên chủ hộ kinh doanh"
        name="ownerName"
        rules={[{ required: true, message: 'Vui lòng nhập tên chủ hộ' }]}
      >
        <Input />
      </Form.Item>
      <Form.Item
        label="Địa chỉ kinh doanh"
        name="address"
        rules={[{ required: true, message: 'Vui lòng nhập địa chỉ' }]}
      >
        <Input.TextArea rows={2} />
      </Form.Item>
      <Form.Item
        label="Mã số thuế (MST)"
        name="mstCode"
        rules={[
          { required: true, message: 'Vui lòng nhập mã số thuế' },
          {
            validator: (_, value) => {
              if (!value || validateMst(value)) return Promise.resolve()
              return Promise.reject(new Error('MST phải có 10 hoặc 13 chữ số'))
            },
          },
        ]}
      >
        <Input maxLength={13} style={{ fontFamily: 'monospace', maxWidth: 200 }} />
      </Form.Item>
      <Form.Item
        label="Tháng bắt đầu năm tài chính"
        name="fiscalYearStartMonth"
        rules={[{ required: true }]}
      >
        <Select style={{ maxWidth: 200 }}>
          {MONTHS.map((m) => (
            <Option key={m.value} value={m.value}>
              {m.label}
            </Option>
          ))}
        </Select>
      </Form.Item>
      <Button type="primary" icon={<SaveOutlined />} onClick={handleSave}>
        Lưu thay đổi
      </Button>
    </Form>
  )
}

function TaxConfigTab() {
  const { profile, updateProfile } = useBusinessStore()
  const [form] = Form.useForm()
  const [selectedSector, setSelectedSector] = useState<BusinessSector>(
    profile?.sector ?? 'trading',
  )

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      const changedFields: Record<string, string> = {}
      if (profile) {
        if (profile.vatStatus !== values.vatStatus)
          changedFields.vatStatus = profile.vatStatus
        if (profile.sector !== values.sector) changedFields.sector = profile.sector
      }
      updateProfile(values, changedFields)
      message.success('Đã lưu cấu hình thuế')
    } catch {
      // validation errors shown inline
    }
  }

  if (!profile) {
    return <Empty description="Chưa thiết lập thông tin doanh nghiệp." />
  }

  const rates = SECTOR_RATES[selectedSector]

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{ vatStatus: profile.vatStatus, sector: profile.sector }}
      style={{ maxWidth: 520 }}
    >
      <Title level={5}>Cấu hình thuế khoán (Thông tư 88/2021/TT-BTC)</Title>
      <Form.Item label="Trạng thái đăng ký VAT" name="vatStatus">
        <Radio.Group>
          <Space direction="vertical">
            <Radio value="registered">
              <Text strong>Đã đăng ký VAT</Text>
              <Text type="secondary" style={{ display: 'block', fontSize: '0.85em' }}>
                Kê khai thuế GTGT theo phương pháp khấu trừ hoặc trực tiếp
              </Text>
            </Radio>
            <Radio value="not_registered">
              <Text strong>Chưa đăng ký VAT</Text>
              <Text type="secondary" style={{ display: 'block', fontSize: '0.85em' }}>
                Nộp thuế khoán theo tỷ lệ % trên doanh thu
              </Text>
            </Radio>
          </Space>
        </Radio.Group>
      </Form.Item>

      <Divider />

      <Form.Item
        label="Lĩnh vực kinh doanh"
        name="sector"
        rules={[{ required: true }]}
      >
        <Select onChange={(val) => setSelectedSector(val as BusinessSector)}>
          {(Object.entries(SECTOR_LABELS) as [BusinessSector, string][]).map(([key, label]) => (
            <Option key={key} value={key}>
              {label}
            </Option>
          ))}
        </Select>
      </Form.Item>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 24 }}
        message={
          <span>
            Thuế suất khoán áp dụng:{' '}
            <Tag color="blue">GTGT {rates.vat}%</Tag>
            <Tag color="green">TNCN {rates.pit}%</Tag>
          </span>
        }
        description={
          <Text type="secondary" style={{ fontSize: '0.85em' }}>
            Áp dụng cho hộ kinh doanh có doanh thu trên 100 triệu đồng/năm theo Thông tư
            88/2021/TT-BTC.
          </Text>
        }
      />

      <Button type="primary" icon={<SaveOutlined />} onClick={handleSave}>
        Lưu thay đổi
      </Button>
    </Form>
  )
}

function CategoriesTab() {
  const { categories, addRevenueCategory, removeRevenueCategory, addExpenseCategory, removeExpenseCategory } =
    useBusinessStore()
  const [newRevCat, setNewRevCat] = useState('')
  const [newExpCat, setNewExpCat] = useState('')

  const handleAddRevenue = () => {
    const trimmed = newRevCat.trim()
    if (!trimmed) return
    if (categories.revenueCategories.includes(trimmed)) {
      message.warning('Danh mục này đã tồn tại')
      return
    }
    addRevenueCategory(trimmed)
    setNewRevCat('')
    message.success(`Đã thêm danh mục "${trimmed}"`)
  }

  const handleAddExpense = () => {
    const trimmed = newExpCat.trim()
    if (!trimmed) return
    if (categories.expenseCategories.includes(trimmed)) {
      message.warning('Danh mục này đã tồn tại')
      return
    }
    addExpenseCategory(trimmed)
    setNewExpCat('')
    message.success(`Đã thêm danh mục "${trimmed}"`)
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <Title level={5}>Danh mục doanh thu</Title>
      <Space wrap style={{ marginBottom: 12 }}>
        {categories.revenueCategories.map((cat) => (
          <Tag
            key={cat}
            color="green"
            closable
            onClose={() => {
              removeRevenueCategory(cat)
              message.success(`Đã xóa danh mục "${cat}"`)
            }}
          >
            {cat}
          </Tag>
        ))}
      </Space>
      <Space.Compact style={{ display: 'flex', marginBottom: 24 }}>
        <Input
          placeholder="Tên danh mục mới..."
          value={newRevCat}
          onChange={(e) => setNewRevCat(e.target.value)}
          onPressEnter={handleAddRevenue}
          maxLength={50}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAddRevenue}>
          Thêm
        </Button>
      </Space.Compact>

      <Divider />

      <Title level={5}>Danh mục chi phí</Title>
      <Space wrap style={{ marginBottom: 12 }}>
        {categories.expenseCategories.map((cat) => (
          <Tag
            key={cat}
            color="red"
            closable
            onClose={() => {
              removeExpenseCategory(cat)
              message.success(`Đã xóa danh mục "${cat}"`)
            }}
          >
            {cat}
          </Tag>
        ))}
      </Space>
      <Space.Compact style={{ display: 'flex' }}>
        <Input
          placeholder="Tên danh mục mới..."
          value={newExpCat}
          onChange={(e) => setNewExpCat(e.target.value)}
          onPressEnter={handleAddExpense}
          maxLength={50}
        />
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAddExpense}>
          Thêm
        </Button>
      </Space.Compact>
    </div>
  )
}

function AuditLogTab() {
  const { auditLog } = useBusinessStore()

  const FIELD_LABELS: Record<string, string> = {
    businessName: 'Tên doanh nghiệp',
    ownerName: 'Chủ hộ kinh doanh',
    address: 'Địa chỉ',
    mstCode: 'Mã số thuế',
    sector: 'Lĩnh vực kinh doanh',
    vatStatus: 'Trạng thái VAT',
    fiscalYearStartMonth: 'Tháng bắt đầu năm tài chính',
    revenueCategories: 'Danh mục doanh thu',
    expenseCategories: 'Danh mục chi phí',
  }

  const columns = [
    {
      title: 'Thời gian',
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 180,
      render: (ts: string) =>
        new Date(ts).toLocaleString('vi-VN', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
    },
    {
      title: 'Trường thay đổi',
      dataIndex: 'field',
      key: 'field',
      render: (f: string) => FIELD_LABELS[f] ?? f,
    },
    {
      title: 'Giá trị cũ',
      dataIndex: 'oldValue',
      key: 'oldValue',
      render: (v: string) => v ? <Text type="secondary">{v}</Text> : <Text type="secondary">—</Text>,
    },
    {
      title: 'Giá trị mới',
      dataIndex: 'newValue',
      key: 'newValue',
      render: (v: string) => v ? <Text>{v}</Text> : <Text type="secondary">—</Text>,
    },
  ]

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <HistoryOutlined />
        <Title level={5} style={{ margin: 0 }}>
          Lịch sử thay đổi cài đặt
        </Title>
        <Badge count={auditLog.length} style={{ backgroundColor: '#1677ff' }} />
      </div>
      {auditLog.length === 0 ? (
        <Empty description="Chưa có thay đổi nào được ghi lại" />
      ) : (
        <Table<SettingsAuditEntry>
          dataSource={auditLog}
          columns={columns}
          rowKey="id"
          size="small"
          pagination={{ pageSize: 20 }}
        />
      )}
    </div>
  )
}

export function SettingsPage() {
  useDocumentTitle('Cài đặt')

  const tabItems = [
    {
      key: 'profile',
      label: 'Hồ sơ doanh nghiệp',
      children: <BusinessProfileTab />,
    },
    {
      key: 'tax',
      label: 'Cấu hình thuế',
      children: <TaxConfigTab />,
    },
    {
      key: 'categories',
      label: 'Danh mục',
      children: <CategoriesTab />,
    },
    {
      key: 'audit',
      label: 'Lịch sử thay đổi',
      children: <AuditLogTab />,
    },
  ]

  return (
    <div>
      <Title level={3}>Cài đặt</Title>
      <Card>
        <Tabs items={tabItems} defaultActiveKey="profile" />
      </Card>
    </div>
  )
}
