import { useState, useMemo } from 'react'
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
  Statistic,
} from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import dayjs from 'dayjs'
import { useTransactionStore } from '../store/transactionStore'
import { formatVND } from '../utils/currency'
import type { Transaction, TransactionFormData, TransactionType, PaymentMethod } from '../types'
import { REVENUE_CATEGORIES, EXPENSE_CATEGORIES, PAYMENT_METHOD_LABELS } from '../types'

const { Title } = Typography
const { RangePicker } = DatePicker

interface FilterState {
  type: TransactionType | 'all'
  category: string
  paymentMethod: PaymentMethod | ''
  dateRange: [string, string] | null
  search: string
}

export function TransactionsPage() {
  const { transactions, addTransaction, updateTransaction, deleteTransaction } =
    useTransactionStore()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form] = Form.useForm<TransactionFormData>()
  const [filters, setFilters] = useState<FilterState>({
    type: 'all',
    category: '',
    paymentMethod: '',
    dateRange: null,
    search: '',
  })

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (filters.type !== 'all' && t.type !== filters.type) return false
      if (filters.category && t.category !== filters.category) return false
      if (filters.paymentMethod && t.paymentMethod !== filters.paymentMethod) return false
      if (filters.search) {
        const q = filters.search.toLowerCase()
        if (
          !t.description.toLowerCase().includes(q) &&
          !(t.reference ?? '').toLowerCase().includes(q)
        )
          return false
      }
      if (filters.dateRange) {
        const [from, to] = filters.dateRange
        if (t.date < from || t.date > to) return false
      }
      return true
    })
  }, [transactions, filters])

  const totalRevenue = useMemo(
    () => filteredTransactions.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0),
    [filteredTransactions],
  )
  const totalExpense = useMemo(
    () => filteredTransactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    [filteredTransactions],
  )

  const openAdd = () => {
    form.resetFields()
    form.setFieldsValue({ type: 'revenue', date: dayjs().format('YYYY-MM-DD') })
    setEditingId(null)
    setModalOpen(true)
  }

  const openEdit = (record: Transaction) => {
    form.setFieldsValue({ ...record })
    setEditingId(record.id)
    setModalOpen(true)
  }

  const handleOk = async () => {
    const values = await form.validateFields()
    if (editingId) {
      updateTransaction(editingId, values)
    } else {
      addTransaction(values)
    }
    setModalOpen(false)
  }

  const selectedType: TransactionType = Form.useWatch('type', form) ?? 'revenue'
  const categoryOptions =
    selectedType === 'revenue'
      ? REVENUE_CATEGORIES.map((c) => ({ label: c, value: c }))
      : EXPENSE_CATEGORIES.map((c) => ({ label: c, value: c }))

  const allCategories = [...REVENUE_CATEGORIES, ...EXPENSE_CATEGORIES]

  const columns: ColumnsType<Transaction> = [
    {
      title: 'Ngày',
      dataIndex: 'date',
      key: 'date',
      sorter: (a, b) => a.date.localeCompare(b.date),
      defaultSortOrder: 'descend',
      width: 110,
    },
    {
      title: 'Loại',
      dataIndex: 'type',
      key: 'type',
      width: 110,
      render: (type: TransactionType) =>
        type === 'revenue' ? (
          <Tag color="green">Thu</Tag>
        ) : (
          <Tag color="red">Chi</Tag>
        ),
    },
    {
      title: 'Danh mục',
      dataIndex: 'category',
      key: 'category',
    },
    {
      title: 'PTTT',
      dataIndex: 'paymentMethod',
      key: 'paymentMethod',
      width: 120,
      render: (v?: PaymentMethod) => v ? PAYMENT_METHOD_LABELS[v] : '—',
    },
    {
      title: 'Mô tả',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: 'Số tham chiếu',
      dataIndex: 'reference',
      key: 'reference',
      width: 130,
    },
    {
      title: 'Số tiền (₫)',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      width: 160,
      sorter: (a, b) => a.amount - b.amount,
      render: (amount: number, record: Transaction) => (
        <span style={{ color: record.type === 'revenue' ? '#389e0d' : '#cf1322', fontWeight: 500 }}>
          {record.type === 'expense' ? '-' : ''}
          {formatVND(amount)}
        </span>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 100,
      render: (_, record) => (
        <Space>
          <Button
            type="text"
            icon={<EditOutlined />}
            size="small"
            onClick={() => openEdit(record)}
          />
          <Popconfirm
            title="Xóa giao dịch này?"
            onConfirm={() => deleteTransaction(record.id)}
            okText="Xóa"
            cancelText="Hủy"
          >
            <Button type="text" icon={<DeleteOutlined />} size="small" danger />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Title level={3}>Quản lý giao dịch</Title>

      {/* Summary cards */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card>
            <Statistic
              title="Tổng thu"
              value={totalRevenue}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#389e0d' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="Tổng chi"
              value={totalExpense}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="Lợi nhuận"
              value={totalRevenue - totalExpense}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: totalRevenue - totalExpense >= 0 ? '#389e0d' : '#cf1322' }}
            />
          </Card>
        </Col>
      </Row>

      {/* Filters */}
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={12} align="middle" wrap>
          <Col>
            <Select
              value={filters.type}
              onChange={(v) => setFilters((f) => ({ ...f, type: v }))}
              options={[
                { label: 'Tất cả', value: 'all' },
                { label: 'Thu', value: 'revenue' },
                { label: 'Chi', value: 'expense' },
              ]}
              style={{ width: 120 }}
            />
          </Col>
          <Col>
            <Select
              allowClear
              placeholder="Danh mục"
              value={filters.category || undefined}
              onChange={(v) => setFilters((f) => ({ ...f, category: v ?? '' }))}
              options={allCategories.map((c) => ({ label: c, value: c }))}
              style={{ width: 200 }}
            />
          </Col>
          <Col>
            <Select
              allowClear
              placeholder="Phương thức TT"
              value={filters.paymentMethod || undefined}
              onChange={(v) => setFilters((f) => ({ ...f, paymentMethod: v ?? '' }))}
              options={(Object.entries(PAYMENT_METHOD_LABELS) as [PaymentMethod, string][]).map(([v, l]) => ({ label: l, value: v }))}
              style={{ width: 150 }}
            />
          </Col>
          <Col>
            <RangePicker
              onChange={(_, strings) =>
                setFilters((f) => ({
                  ...f,
                  dateRange: strings[0] && strings[1] ? [strings[0], strings[1]] : null,
                }))
              }
            />
          </Col>
          <Col flex="auto">
            <Input.Search
              placeholder="Tìm theo mô tả, số tham chiếu..."
              allowClear
              onSearch={(v) => setFilters((f) => ({ ...f, search: v }))}
              onChange={(e) => !e.target.value && setFilters((f) => ({ ...f, search: '' }))}
            />
          </Col>
          <Col>
            <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>
              Thêm giao dịch
            </Button>
          </Col>
        </Row>
      </Card>

      <Table
        dataSource={filteredTransactions}
        columns={columns}
        rowKey="id"
        pagination={{ pageSize: 20, showSizeChanger: true }}
        size="small"
        bordered
      />

      <Modal
        title={editingId ? 'Sửa giao dịch' : 'Thêm giao dịch'}
        open={modalOpen}
        onOk={handleOk}
        onCancel={() => setModalOpen(false)}
        okText={editingId ? 'Lưu' : 'Thêm'}
        cancelText="Hủy"
        destroyOnClose
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item name="type" label="Loại" rules={[{ required: true }]}>
            <Select
              options={[
                { label: 'Thu', value: 'revenue' },
                { label: 'Chi', value: 'expense' },
              ]}
              onChange={() => form.setFieldValue('category', undefined)}
            />
          </Form.Item>
          <Form.Item name="date" label="Ngày" rules={[{ required: true }]}>
            <Input type="date" />
          </Form.Item>
          <Form.Item name="category" label="Danh mục" rules={[{ required: true }]}>
            <Select options={categoryOptions} />
          </Form.Item>
          <Form.Item name="description" label="Mô tả" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="reference" label="Số tham chiếu">
            <Input placeholder="HD-001, PO-001..." />
          </Form.Item>
          <Form.Item name="paymentMethod" label="Phương thức thanh toán">
            <Select
              allowClear
              placeholder="Chọn phương thức..."
              options={(Object.entries(PAYMENT_METHOD_LABELS) as [PaymentMethod, string][]).map(([v, l]) => ({ label: l, value: v }))}
            />
          </Form.Item>
          <Form.Item name="amount" label="Số tiền (VND)" rules={[{ required: true }]}>
            <InputNumber
              min={0}
              step={1000}
              style={{ width: '100%' }}
              formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
              parser={(v) => Number((v ?? '').replace(/\./g, '')) as 0}
              addonAfter="₫"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
