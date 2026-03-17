import { useMemo, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  Col,
  Drawer,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tag,
  Tabs,
  Typography,
} from 'antd'
import {
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ShopOutlined,
  SwapOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import {
  useLocationStore,
  type InterBranchTransfer,
  type Location,
} from '../store/locationStore'
import { useTransactionStore } from '../store/transactionStore'
import type { Transaction } from '../types'
import { useInventoryStore } from '../store/inventoryStore'
import { formatVND } from '../utils/currency'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const { Title, Text } = Typography

// ---------------------------------------------------------------------------
// Location drawer
// ---------------------------------------------------------------------------

interface LocationDrawerProps {
  open: boolean
  location: Location | null
  onClose: () => void
}

function LocationDrawer({ open, location, onClose }: LocationDrawerProps) {
  const [form] = Form.useForm()
  const addLocation = useLocationStore((s) => s.addLocation)
  const updateLocation = useLocationStore((s) => s.updateLocation)
  const isEdit = !!location

  function handleOk() {
    form.validateFields().then((vals) => {
      if (isEdit) {
        updateLocation(location!.id, vals)
        message.success('Đã cập nhật chi nhánh')
      } else {
        addLocation({ ...vals, status: 'active' })
        message.success('Đã thêm chi nhánh')
      }
      form.resetFields()
      onClose()
    })
  }

  return (
    <Drawer
      title={isEdit ? 'Sửa chi nhánh' : 'Thêm chi nhánh mới'}
      open={open}
      onClose={() => { form.resetFields(); onClose() }}
      width={420}
      extra={<Button type="primary" onClick={handleOk}>{isEdit ? 'Cập nhật' : 'Thêm'}</Button>}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={location ?? {}}
        key={location?.id ?? 'new'}
      >
        <Form.Item label="Tên chi nhánh" name="name" rules={[{ required: true }]}>
          <Input placeholder="Chi nhánh Hà Nội" />
        </Form.Item>
        <Form.Item label="Địa chỉ" name="address" rules={[{ required: true }]}>
          <Input placeholder="123 Đường ABC, Quận X, Thành phố Y" />
        </Form.Item>
        <Form.Item label="Số điện thoại" name="phone">
          <Input placeholder="024 1234 5678" />
        </Form.Item>
        <Form.Item label="Tên quản lý" name="managerName">
          <Input placeholder="Nguyễn Văn A" />
        </Form.Item>
      </Form>
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
// Transfer modal
// ---------------------------------------------------------------------------

interface TransferModalProps {
  open: boolean
  onClose: () => void
}

function TransferModal({ open, onClose }: TransferModalProps) {
  const [form] = Form.useForm()
  const locations = useLocationStore((s) => s.locations)
  const addTransfer = useLocationStore((s) => s.addTransfer)
  const inventory = useInventoryStore((s) => s.items)

  function handleOk() {
    form.validateFields().then((vals) => {
      if (vals.fromLocationId === vals.toLocationId) {
        message.error('Nguồn và đích phải khác nhau')
        return
      }
      const item = inventory.find((i) => i.id === vals.itemId)
      if (!item) return
      if (vals.quantity > item.quantity) {
        message.error(`Không đủ hàng. Tồn kho: ${item.quantity} ${item.unit}`)
        return
      }
      addTransfer({
        fromLocationId: vals.fromLocationId,
        toLocationId: vals.toLocationId,
        items: [{ inventoryItemId: item.id, itemName: item.name, quantity: vals.quantity }],
        note: vals.note ?? '',
        status: 'pending',
      })
      message.success('Đã tạo phiếu điều chuyển')
      form.resetFields()
      onClose()
    })
  }

  const activeLocations = locations.filter((l) => l.status === 'active')

  return (
    <Modal
      title="Tạo phiếu điều chuyển hàng"
      open={open}
      onOk={handleOk}
      onCancel={() => { form.resetFields(); onClose() }}
      okText="Tạo phiếu"
      cancelText="Hủy"
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item label="Từ chi nhánh" name="fromLocationId" rules={[{ required: true }]}>
              <Select
                placeholder="Nguồn"
                options={activeLocations.map((l) => ({ value: l.id, label: l.name }))}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="Đến chi nhánh" name="toLocationId" rules={[{ required: true }]}>
              <Select
                placeholder="Đích"
                options={activeLocations.map((l) => ({ value: l.id, label: l.name }))}
              />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item label="Mặt hàng" name="itemId" rules={[{ required: true }]}>
          <Select
            showSearch
            placeholder="Chọn mặt hàng"
            optionFilterProp="label"
            options={inventory.map((i) => ({
              value: i.id,
              label: `${i.name} (Tồn: ${i.quantity} ${i.unit})`,
            }))}
          />
        </Form.Item>
        <Form.Item label="Số lượng" name="quantity" rules={[{ required: true }]}>
          <InputNumber min={1} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="Ghi chú" name="note">
          <Input placeholder="Ghi chú điều chuyển..." />
        </Form.Item>
      </Form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Per-location dashboard data
// ---------------------------------------------------------------------------

function useLocationStats(locationId: string | null, allTransactions: Transaction[]) {
  return useMemo(() => {
    // In a real app transactions would have locationId. For demo we split by index.
    const txns = locationId
      ? allTransactions.filter((_, i) => i % 3 === ['loc_1', 'loc_2', 'loc_3'].indexOf(locationId ?? ''))
      : allTransactions
    const revenue = txns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
    const expense = txns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
    return { revenue, expense, profit: revenue - expense, count: txns.length }
  }, [locationId, allTransactions])
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function LocationsPage() {
  useDocumentTitle('Quản lý chi nhánh')

  const locations = useLocationStore((s) => s.locations)
  const transfers = useLocationStore((s) => s.transfers)
  const activeLocationId = useLocationStore((s) => s.activeLocationId)
  const setActiveLocation = useLocationStore((s) => s.setActiveLocation)
  const deactivateLocation = useLocationStore((s) => s.deactivateLocation)
  const completeTransfer = useLocationStore((s) => s.completeTransfer)
  const transactions = useTransactionStore((s) => s.transactions)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editLocation, setEditLocation] = useState<Location | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [viewMode, setViewMode] = useState<'consolidated' | 'per_location'>('consolidated')

  const consolidatedStats = useLocationStats(null, transactions)
  const activeStats = useLocationStats(activeLocationId, transactions)
  const currentStats = viewMode === 'consolidated' ? consolidatedStats : activeStats

  const activeLocations = locations.filter((l) => l.status === 'active')

  const locationColumns = [
    {
      title: 'Tên chi nhánh',
      dataIndex: 'name',
      render: (v: string) => <Text strong>{v}</Text>,
    },
    { title: 'Địa chỉ', dataIndex: 'address', ellipsis: true },
    { title: 'Quản lý', dataIndex: 'managerName' },
    { title: 'Điện thoại', dataIndex: 'phone', width: 130 },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      render: (v: string) =>
        v === 'active' ? <Tag color="success">Hoạt động</Tag> : <Tag>Đã đóng</Tag>,
    },
    {
      title: 'Hành động',
      width: 140,
      render: (_: unknown, row: Location) => (
        <Space size={4}>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => { setEditLocation(row); setDrawerOpen(true) }}
          />
          {row.status === 'active' && (
            <Popconfirm
              title="Đóng chi nhánh này?"
              onConfirm={() => deactivateLocation(row.id)}
              okText="Xác nhận"
              cancelText="Hủy"
            >
              <Button size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ]

  const transferColumns = [
    {
      title: 'Từ',
      dataIndex: 'fromLocationId',
      render: (id: string) => locations.find((l) => l.id === id)?.name ?? id,
    },
    {
      title: 'Đến',
      dataIndex: 'toLocationId',
      render: (id: string) => locations.find((l) => l.id === id)?.name ?? id,
    },
    {
      title: 'Hàng hóa',
      dataIndex: 'items',
      render: (items: InterBranchTransfer['items']) =>
        items.map((i) => `${i.itemName} x${i.quantity}`).join(', '),
    },
    {
      title: 'Ghi chú',
      dataIndex: 'note',
      ellipsis: true,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      render: (v: string) =>
        v === 'completed' ? (
          <Tag color="green" icon={<CheckCircleOutlined />}>Hoàn thành</Tag>
        ) : (
          <Tag color="warning">Đang xử lý</Tag>
        ),
    },
    {
      title: 'Ngày',
      dataIndex: 'createdAt',
      render: (v: string) => dayjs(v).format('DD/MM/YYYY'),
      width: 100,
    },
    {
      title: '',
      render: (_: unknown, row: InterBranchTransfer) =>
        row.status === 'pending' ? (
          <Button
            size="small"
            type="primary"
            onClick={() => { completeTransfer(row.id); message.success('Đã hoàn thành điều chuyển') }}
          >
            Xác nhận nhận
          </Button>
        ) : null,
      width: 140,
    },
  ]

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>Quản lý chi nhánh</Title>
          <Text type="secondary">Quản lý nhiều địa điểm kinh doanh và điều chuyển hàng</Text>
        </Col>
        <Col>
          <Space>
            <Button
              icon={<SwapOutlined />}
              onClick={() => setTransferOpen(true)}
            >
              Điều chuyển hàng
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => { setEditLocation(null); setDrawerOpen(true) }}
            >
              Thêm chi nhánh
            </Button>
          </Space>
        </Col>
      </Row>

      {/* Location switcher */}
      <Card style={{ marginBottom: 24 }}>
        <Row align="middle" gutter={16}>
          <Col>
            <Text strong>Chi nhánh đang xem:</Text>
          </Col>
          <Col>
            <Select
              value={activeLocationId ?? 'all'}
              onChange={(v) => setActiveLocation(v === 'all' ? null : v)}
              style={{ width: 220 }}
              options={[
                { value: 'all', label: '🏢 Tất cả chi nhánh' },
                ...activeLocations.map((l) => ({ value: l.id, label: `🏪 ${l.name}` })),
              ]}
            />
          </Col>
          <Col>
            <Switch
              checked={viewMode === 'consolidated'}
              onChange={(v) => setViewMode(v ? 'consolidated' : 'per_location')}
              checkedChildren="Tổng hợp"
              unCheckedChildren="Chi nhánh"
            />
          </Col>
        </Row>
      </Card>

      {/* Financial overview */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title={viewMode === 'consolidated' ? 'Tổng doanh thu (tất cả)' : `Doanh thu — ${locations.find((l) => l.id === activeLocationId)?.name ?? 'Chọn chi nhánh'}`}
              value={currentStats.revenue}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Chi phí"
              value={currentStats.expense}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Lợi nhuận"
              value={currentStats.profit}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: currentStats.profit >= 0 ? '#1677ff' : '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      <Tabs
        defaultActiveKey="locations"
        items={[
          {
            key: 'locations',
            label: (
              <Space>
                <ShopOutlined />
                Danh sách chi nhánh
                <Badge count={activeLocations.length} color="blue" />
              </Space>
            ),
            children: (
              <Card>
                <Table
                  dataSource={locations}
                  rowKey="id"
                  columns={locationColumns}
                  size="small"
                  scroll={{ x: 700 }}
                  pagination={{ pageSize: 10 }}
                />
              </Card>
            ),
          },
          {
            key: 'transfers',
            label: (
              <Space>
                <SwapOutlined />
                Điều chuyển hàng
                <Badge count={transfers.filter((t) => t.status === 'pending').length} color="gold" />
              </Space>
            ),
            children: (
              <Card
                extra={
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setTransferOpen(true)}
                  >
                    Tạo phiếu điều chuyển
                  </Button>
                }
              >
                {transfers.length === 0 ? (
                  <Text type="secondary">Chưa có phiếu điều chuyển nào</Text>
                ) : (
                  <Table
                    dataSource={transfers}
                    rowKey="id"
                    columns={transferColumns}
                    size="small"
                    scroll={{ x: 700 }}
                    pagination={{ pageSize: 10 }}
                  />
                )}
              </Card>
            ),
          },
        ]}
      />

      <LocationDrawer
        open={drawerOpen}
        location={editLocation}
        onClose={() => { setDrawerOpen(false); setEditLocation(null) }}
      />
      <TransferModal open={transferOpen} onClose={() => setTransferOpen(false)} />
    </div>
  )
}
