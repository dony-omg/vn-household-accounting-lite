import { useState, useMemo } from 'react'
import {
  Button,
  Table,
  Space,
  Modal,
  Form,
  Input,
  Select,
  InputNumber,
  Popconfirm,
  Typography,
  Row,
  Col,
  Card,
  Statistic,
  Tag,
} from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { useInventoryStore } from '../store/inventoryStore'
import { formatVND } from '../utils/currency'
import type { InventoryItem, InventoryFormData, InventoryUnit } from '../types'
import { INVENTORY_CATEGORIES } from '../types'

const { Title } = Typography

const UNIT_OPTIONS: InventoryUnit[] = ['cái', 'hộp', 'kg', 'lít', 'bộ', 'chiếc', 'thùng', 'gói']

export function InventoryPage() {
  const { items, addItem, updateItem, deleteItem } = useInventoryStore()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form] = Form.useForm<InventoryFormData>()
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false
      if (search) {
        const q = search.toLowerCase()
        if (
          !item.name.toLowerCase().includes(q) &&
          !item.sku.toLowerCase().includes(q) &&
          !(item.description ?? '').toLowerCase().includes(q)
        )
          return false
      }
      return true
    })
  }, [items, search, categoryFilter])

  const totalValue = useMemo(
    () => filteredItems.reduce((s, item) => s + item.costPrice * item.quantity, 0),
    [filteredItems],
  )
  const totalItems = filteredItems.reduce((s, item) => s + item.quantity, 0)
  const lowStockCount = filteredItems.filter((item) => item.quantity <= 5).length

  const openAdd = () => {
    form.resetFields()
    form.setFieldsValue({ unit: 'cái', category: 'Hàng hóa' })
    setEditingId(null)
    setModalOpen(true)
  }

  const openEdit = (record: InventoryItem) => {
    form.setFieldsValue({ ...record })
    setEditingId(record.id)
    setModalOpen(true)
  }

  const handleOk = async () => {
    const values = await form.validateFields()
    if (editingId) {
      updateItem(editingId, values)
    } else {
      addItem(values)
    }
    setModalOpen(false)
  }

  const columns: ColumnsType<InventoryItem> = [
    {
      title: 'Mã SKU',
      dataIndex: 'sku',
      key: 'sku',
      width: 110,
    },
    {
      title: 'Tên sản phẩm',
      dataIndex: 'name',
      key: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name),
    },
    {
      title: 'Danh mục',
      dataIndex: 'category',
      key: 'category',
      width: 140,
    },
    {
      title: 'Số lượng',
      dataIndex: 'quantity',
      key: 'quantity',
      align: 'right',
      width: 100,
      sorter: (a, b) => a.quantity - b.quantity,
      render: (qty: number, record: InventoryItem) => (
        <Space>
          {qty <= 5 ? <Tag color="red">Sắp hết</Tag> : null}
          {qty} {record.unit}
        </Space>
      ),
    },
    {
      title: 'Giá nhập (₫)',
      dataIndex: 'costPrice',
      key: 'costPrice',
      align: 'right',
      width: 140,
      sorter: (a, b) => a.costPrice - b.costPrice,
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Giá bán (₫)',
      dataIndex: 'sellPrice',
      key: 'sellPrice',
      align: 'right',
      width: 140,
      sorter: (a, b) => a.sellPrice - b.sellPrice,
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Giá trị tồn kho',
      key: 'stockValue',
      align: 'right',
      width: 160,
      sorter: (a, b) => a.costPrice * a.quantity - b.costPrice * b.quantity,
      render: (_, record) => formatVND(record.costPrice * record.quantity),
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
            title="Xóa mặt hàng này?"
            onConfirm={() => deleteItem(record.id)}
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
      <Title level={3}>Quản lý hàng tồn kho</Title>

      {/* Summary */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={8}>
          <Card>
            <Statistic title="Tổng mặt hàng" value={filteredItems.length} suffix="loại" />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title="Tổng số lượng" value={totalItems} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic
              title="Giá trị tồn kho"
              value={totalValue}
              formatter={(v) => formatVND(Number(v))}
            />
          </Card>
        </Col>
      </Row>

      {lowStockCount > 0 && (
        <Card
          style={{ marginBottom: 16, borderColor: '#ff4d4f', background: '#fff2f0' }}
          size="small"
        >
          <span style={{ color: '#cf1322' }}>
            ⚠️ {lowStockCount} mặt hàng sắp hết hàng (số lượng ≤ 5)
          </span>
        </Card>
      )}

      {/* Filters */}
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={12} align="middle" wrap>
          <Col>
            <Select
              allowClear
              placeholder="Danh mục"
              value={categoryFilter || undefined}
              onChange={(v) => setCategoryFilter(v ?? '')}
              options={INVENTORY_CATEGORIES.map((c) => ({ label: c, value: c }))}
              style={{ width: 180 }}
            />
          </Col>
          <Col flex="auto">
            <Input.Search
              placeholder="Tìm theo tên, SKU, mô tả..."
              allowClear
              onSearch={setSearch}
              onChange={(e) => !e.target.value && setSearch('')}
            />
          </Col>
          <Col>
            <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>
              Thêm mặt hàng
            </Button>
          </Col>
        </Row>
      </Card>

      <Table
        dataSource={filteredItems}
        columns={columns}
        rowKey="id"
        pagination={{ pageSize: 20, showSizeChanger: true }}
        size="small"
        bordered
      />

      <Modal
        title={editingId ? 'Sửa mặt hàng' : 'Thêm mặt hàng'}
        open={modalOpen}
        onOk={handleOk}
        onCancel={() => setModalOpen(false)}
        okText={editingId ? 'Lưu' : 'Thêm'}
        cancelText="Hủy"
        destroyOnClose
        width={600}
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Row gutter={16}>
            <Col span={16}>
              <Form.Item name="name" label="Tên sản phẩm" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="sku" label="Mã SKU" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="category" label="Danh mục" rules={[{ required: true }]}>
                <Select options={INVENTORY_CATEGORIES.map((c) => ({ label: c, value: c }))} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="unit" label="Đơn vị" rules={[{ required: true }]}>
                <Select options={UNIT_OPTIONS.map((u) => ({ label: u, value: u }))} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="quantity" label="Số lượng" rules={[{ required: true }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="costPrice" label="Giá nhập (VND)" rules={[{ required: true }]}>
                <InputNumber
                  min={0}
                  step={1000}
                  style={{ width: '100%' }}
                  formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                  parser={(v) => Number((v ?? '').replace(/\./g, '')) as 0}
                  addonAfter="₫"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="sellPrice" label="Giá bán (VND)" rules={[{ required: true }]}>
                <InputNumber
                  min={0}
                  step={1000}
                  style={{ width: '100%' }}
                  formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                  parser={(v) => Number((v ?? '').replace(/\./g, '')) as 0}
                  addonAfter="₫"
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
