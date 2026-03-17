import { useMemo, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Drawer,
  Form,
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
  DownloadOutlined,
  EditOutlined,
  MinusCircleOutlined,
  PlusOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  usePayrollStore,
  type Employee,
  type EmployeeFormData,
  type PayrollEntry,
  type PayrollRun,
} from '../store/payrollStore'
import { formatVND } from '../utils/currency'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { Input } from 'antd'

const { Title, Text } = Typography

const ROLE_LABELS: Record<string, string> = {
  manager: 'Quản lý',
  staff: 'Nhân viên',
  part_time: 'Bán thời gian',
  intern: 'Thực tập sinh',
}

// ---------------------------------------------------------------------------
// Employee drawer
// ---------------------------------------------------------------------------

interface EmployeeDrawerProps {
  open: boolean
  employee: Employee | null
  onClose: () => void
}

function EmployeeDrawer({ open, employee, onClose }: EmployeeDrawerProps) {
  const [form] = Form.useForm()
  const addEmployee = usePayrollStore((s) => s.addEmployee)
  const updateEmployee = usePayrollStore((s) => s.updateEmployee)
  const isEdit = !!employee

  function handleOk() {
    form.validateFields().then((vals: EmployeeFormData) => {
      if (isEdit) {
        updateEmployee(employee!.id, vals)
        message.success('Đã cập nhật nhân viên')
      } else {
        addEmployee({ ...vals, status: 'active' })
        message.success('Đã thêm nhân viên')
      }
      form.resetFields()
      onClose()
    })
  }

  return (
    <Drawer
      title={isEdit ? 'Sửa thông tin nhân viên' : 'Thêm nhân viên mới'}
      open={open}
      onClose={() => { form.resetFields(); onClose() }}
      width={480}
      extra={
        <Button type="primary" onClick={handleOk}>
          {isEdit ? 'Cập nhật' : 'Thêm'}
        </Button>
      }
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={employee ?? { socialInsurance: true, dependents: 0, role: 'staff' }}
        key={employee?.id ?? 'new'}
      >
        <Form.Item label="Họ và tên" name="name" rules={[{ required: true }]}>
          <Input placeholder="Nguyễn Văn A" />
        </Form.Item>
        <Form.Item label="Chức vụ" name="role" rules={[{ required: true }]}>
          <Select options={Object.entries(ROLE_LABELS).map(([v, l]) => ({ value: v, label: l }))} />
        </Form.Item>
        <Form.Item label="Phòng ban" name="department">
          <Input placeholder="Kinh doanh" />
        </Form.Item>
        <Form.Item label="Số điện thoại" name="phone">
          <Input placeholder="0901234567" />
        </Form.Item>
        <Form.Item label="Email" name="email">
          <Input placeholder="email@company.vn" />
        </Form.Item>
        <Form.Item label="CCCD/CMND" name="nationalId">
          <Input placeholder="001234567890" />
        </Form.Item>
        <Form.Item label="Mã số thuế TNCN" name="taxCode">
          <Input placeholder="MST001" />
        </Form.Item>
        <Form.Item label="Lương gộp (VND/tháng)" name="grossSalary" rules={[{ required: true }]}>
          <InputNumber
            style={{ width: '100%' }}
            formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
            parser={(v) => Number(v?.replace(/,/g, '') ?? '0') as 0}
            min={0}
            step={500_000}
          />
        </Form.Item>
        <Form.Item label="Số người phụ thuộc" name="dependents">
          <InputNumber min={0} max={10} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="Tham gia BHXH" name="socialInsurance" valuePropName="checked">
          <Switch checkedChildren="Có" unCheckedChildren="Không" />
        </Form.Item>
        <Form.Item label="Số tài khoản ngân hàng" name="bankAccount">
          <Input placeholder="1234567890" />
        </Form.Item>
        <Form.Item label="Ngân hàng" name="bankName">
          <Input placeholder="Vietcombank" />
        </Form.Item>
        <Form.Item label="Ngày vào làm" name="startDate">
          <Input type="date" />
        </Form.Item>
      </Form>
    </Drawer>
  )
}

// ---------------------------------------------------------------------------
// Payslip modal
// ---------------------------------------------------------------------------

interface PayslipModalProps {
  entry: PayrollEntry | null
  employee: Employee | null
  month: string
  onClose: () => void
}

function PayslipModal({ entry, employee, month, onClose }: PayslipModalProps) {
  function handleDownload() {
    if (!entry || !employee) return
    const doc = new jsPDF()
    doc.setFontSize(14)
    doc.text('PHIEU LUONG THANG ' + month, 14, 20)
    doc.setFontSize(11)
    doc.text('Nhan vien: ' + employee.name, 14, 32)
    doc.text('Chuc vu: ' + ROLE_LABELS[employee.role], 14, 40)
    doc.text('Phong ban: ' + employee.department, 14, 48)

    autoTable(doc, {
      startY: 58,
      head: [['Khoản mục', 'Số tiền (VND)']],
      body: [
        ['Lương gộp', formatVND(entry.grossSalary)],
        ['Phụ cấp', formatVND(entry.allowances)],
        ['BHXH nhân viên (10.5%)', `- ${formatVND(entry.socialInsuranceEmployee)}`],
        ['Thu nhập chịu thuế', formatVND(entry.taxableIncome)],
        ['Thuế TNCN', `- ${formatVND(entry.pitAmount)}`],
        ['Lương thực nhận', formatVND(entry.netSalary)],
      ],
      styles: { fontSize: 10 },
      headStyles: { fillColor: [22, 119, 255] },
    })

    doc.save(`phieu-luong-${employee.name.replace(/\s/g, '-')}-${month}.pdf`)
  }

  return (
    <Modal
      title={`Phiếu lương — ${employee?.name} — ${month}`}
      open={!!entry && !!employee}
      onCancel={onClose}
      footer={
        <Space>
          <Button icon={<DownloadOutlined />} onClick={handleDownload}>
            Tải PDF
          </Button>
          <Button onClick={onClose}>Đóng</Button>
        </Space>
      }
      width={480}
    >
      {entry && employee && (
        <div>
          <Row gutter={8} style={{ marginBottom: 8 }}>
            <Col span={12}><Text type="secondary">Chức vụ</Text></Col>
            <Col span={12}><Text>{ROLE_LABELS[employee.role]}</Text></Col>
          </Row>
          <Divider style={{ margin: '8px 0' }} />
          {[
            { label: 'Lương gộp', value: entry.grossSalary, color: '#52c41a' },
            { label: 'Phụ cấp', value: entry.allowances, color: '#52c41a' },
            { label: 'BHXH NLĐ (10.5%)', value: -entry.socialInsuranceEmployee, color: '#ff4d4f' },
            { label: 'Thu nhập chịu thuế', value: entry.taxableIncome, color: '#1677ff' },
            { label: 'Thuế TNCN', value: -entry.pitAmount, color: '#ff4d4f' },
          ].map(({ label, value, color }) => (
            <Row key={label} justify="space-between" style={{ marginBottom: 8 }}>
              <Col><Text>{label}</Text></Col>
              <Col><Text style={{ color }}>{value >= 0 ? '+' : ''}{formatVND(Math.abs(value))}</Text></Col>
            </Row>
          ))}
          <Divider style={{ margin: '8px 0' }} />
          <Row justify="space-between">
            <Col><Text strong style={{ fontSize: 15 }}>Lương thực nhận</Text></Col>
            <Col>
              <Text strong style={{ fontSize: 15, color: '#1677ff' }}>
                {formatVND(entry.netSalary)}
              </Text>
            </Col>
          </Row>
          {employee.socialInsurance && (
            <div style={{ marginTop: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                BHXH công ty đóng thêm: {formatVND(entry.socialInsuranceEmployer)}
              </Text>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Payroll run modal
// ---------------------------------------------------------------------------

interface PayrollRunModalProps {
  open: boolean
  onClose: () => void
}

function PayrollRunModal({ open, onClose }: PayrollRunModalProps) {
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'))
  const createPayrollRun = usePayrollStore((s) => s.createPayrollRun)

  function handleCreate() {
    createPayrollRun(month)
    message.success(`Đã tạo bảng lương tháng ${month}`)
    onClose()
  }

  return (
    <Modal
      title="Tạo bảng lương mới"
      open={open}
      onOk={handleCreate}
      onCancel={onClose}
      okText="Tạo bảng lương"
      cancelText="Hủy"
    >
      <Form layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item label="Tháng lương">
          <DatePicker
            picker="month"
            value={dayjs(month)}
            onChange={(d) => d && setMonth(d.format('YYYY-MM'))}
            format="MM/YYYY"
            style={{ width: '100%' }}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function PayrollPage() {
  useDocumentTitle('Quản lý lương')

  const employees = usePayrollStore((s) => s.employees)
  const payrollRuns = usePayrollStore((s) => s.payrollRuns)
  const deactivateEmployee = usePayrollStore((s) => s.deactivateEmployee)
  const approveEntry = usePayrollStore((s) => s.approveEntry)
  const approveAllEntries = usePayrollStore((s) => s.approveAllEntries)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null)
  const [runModalOpen, setRunModalOpen] = useState(false)
  const [selectedRun, setSelectedRun] = useState<PayrollRun | null>(null)
  const [payslip, setPayslip] = useState<{ entry: PayrollEntry; employee: Employee } | null>(null)

  const activeEmployees = employees.filter((e) => e.status === 'active')
  const totalMonthlyCost = activeEmployees.reduce((s, e) => s + e.grossSalary, 0)

  const currentRun = selectedRun ?? payrollRuns[0] ?? null

  const runEmployeeMap = useMemo(() => {
    const map = new Map<string, Employee>()
    employees.forEach((e) => map.set(e.id, e))
    return map
  }, [employees])

  const pendingApprovals = currentRun?.entries.filter((e) => !e.isApproved).length ?? 0

  const employeeColumns = [
    { title: 'Họ và tên', dataIndex: 'name', render: (v: string) => <Text strong>{v}</Text> },
    {
      title: 'Chức vụ',
      dataIndex: 'role',
      render: (v: string) => <Tag>{ROLE_LABELS[v] ?? v}</Tag>,
    },
    { title: 'Phòng ban', dataIndex: 'department' },
    {
      title: 'Lương gộp',
      dataIndex: 'grossSalary',
      align: 'right' as const,
      render: (v: number) => <Text strong>{formatVND(v)}</Text>,
    },
    {
      title: 'BHXH',
      dataIndex: 'socialInsurance',
      render: (v: boolean) =>
        v ? <Tag color="green">Có</Tag> : <Tag color="default">Không</Tag>,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      render: (v: string) =>
        v === 'active' ? (
          <Tag color="success">Đang làm việc</Tag>
        ) : (
          <Tag color="default">Đã nghỉ</Tag>
        ),
    },
    {
      title: 'Hành động',
      width: 140,
      render: (_: unknown, row: Employee) => (
        <Space size={4}>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => { setEditEmployee(row); setDrawerOpen(true) }}
          />
          {row.status === 'active' && (
            <Popconfirm
              title="Đánh dấu nhân viên đã nghỉ?"
              onConfirm={() => deactivateEmployee(row.id)}
              okText="Xác nhận"
              cancelText="Hủy"
            >
              <Button size="small" danger icon={<MinusCircleOutlined />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ]

  const payrollEntryColumns = [
    {
      title: 'Nhân viên',
      dataIndex: 'employeeId',
      render: (id: string) => (
        <Text strong>{runEmployeeMap.get(id)?.name ?? id}</Text>
      ),
    },
    {
      title: 'Lương gộp',
      dataIndex: 'grossSalary',
      align: 'right' as const,
      render: (v: number) => formatVND(v),
    },
    {
      title: 'Khấu trừ',
      align: 'right' as const,
      render: (_: unknown, row: PayrollEntry) => (
        <Text style={{ color: '#ff4d4f' }}>
          -{formatVND(row.socialInsuranceEmployee + row.pitAmount)}
        </Text>
      ),
    },
    {
      title: 'Lương thực nhận',
      dataIndex: 'netSalary',
      align: 'right' as const,
      render: (v: number) => (
        <Text strong style={{ color: '#1677ff' }}>{formatVND(v)}</Text>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'isApproved',
      render: (v: boolean) =>
        v ? <Tag color="green">Đã duyệt</Tag> : <Tag color="warning">Chờ duyệt</Tag>,
    },
    {
      title: 'Hành động',
      width: 160,
      render: (_: unknown, row: PayrollEntry) => {
        const emp = runEmployeeMap.get(row.employeeId)
        return (
          <Space size={4}>
            <Button
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => emp && setPayslip({ entry: row, employee: emp })}
            >
              Phiếu lương
            </Button>
            {!row.isApproved && currentRun && (
              <Button
                size="small"
                type="primary"
                icon={<CheckCircleOutlined />}
                onClick={() => approveEntry(currentRun.id, row.employeeId)}
              >
                Duyệt
              </Button>
            )}
          </Space>
        )
      },
    },
  ]

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>Quản lý lương</Title>
          <Text type="secondary">Quản lý nhân viên và tính lương hàng tháng</Text>
        </Col>
        <Col>
          <Space>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => { setEditEmployee(null); setDrawerOpen(true) }}
            >
              Thêm nhân viên
            </Button>
          </Space>
        </Col>
      </Row>

      {/* Summary */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Nhân viên đang làm"
              value={activeEmployees.length}
              suffix="người"
              prefix={<TeamOutlined />}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Tổng quỹ lương/tháng"
              value={totalMonthlyCost}
              formatter={(v) => formatVND(Number(v))}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Bảng lương đã tạo"
              value={payrollRuns.length}
              suffix="kỳ"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      <Tabs
        defaultActiveKey="employees"
        items={[
          {
            key: 'employees',
            label: (
              <Space>
                Danh sách nhân viên
                <Badge count={activeEmployees.length} color="blue" />
              </Space>
            ),
            children: (
              <Card>
                <Table
                  dataSource={employees}
                  rowKey="id"
                  columns={employeeColumns}
                  size="small"
                  scroll={{ x: 800 }}
                  pagination={{ pageSize: 10 }}
                />
              </Card>
            ),
          },
          {
            key: 'payroll',
            label: 'Tính lương',
            children: (
              <div>
                <Card
                  title="Chạy bảng lương"
                  extra={
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => setRunModalOpen(true)}
                    >
                      Tạo bảng lương mới
                    </Button>
                  }
                  style={{ marginBottom: 16 }}
                >
                  {payrollRuns.length === 0 ? (
                    <Text type="secondary">Chưa có bảng lương nào. Nhấn "Tạo bảng lương mới" để bắt đầu.</Text>
                  ) : (
                    <Select
                      value={currentRun?.id}
                      onChange={(id) => setSelectedRun(payrollRuns.find((r) => r.id === id) ?? null)}
                      style={{ width: 200 }}
                      options={payrollRuns.map((r) => ({
                        value: r.id,
                        label: `Tháng ${r.month} — ${r.status === 'approved' ? '✓ Đã duyệt' : 'Bản nháp'}`,
                      }))}
                    />
                  )}
                </Card>

                {currentRun && (
                  <Card
                    title={
                      <Space>
                        Bảng lương tháng {currentRun.month}
                        <Tag color={currentRun.status === 'approved' ? 'green' : 'gold'}>
                          {currentRun.status === 'approved' ? 'Đã duyệt' : 'Bản nháp'}
                        </Tag>
                      </Space>
                    }
                    extra={
                      pendingApprovals > 0 && (
                        <Button
                          type="primary"
                          icon={<CheckCircleOutlined />}
                          onClick={() => {
                            approveAllEntries(currentRun.id)
                            message.success('Đã duyệt tất cả lương')
                          }}
                        >
                          Duyệt tất cả ({pendingApprovals})
                        </Button>
                      )
                    }
                  >
                    <Row gutter={[16, 8]} style={{ marginBottom: 16 }}>
                      <Col xs={12} sm={6}>
                        <Statistic
                          title="Tổng lương gộp"
                          value={currentRun.totalGross}
                          formatter={(v) => formatVND(Number(v))}
                          valueStyle={{ fontSize: 14 }}
                        />
                      </Col>
                      <Col xs={12} sm={6}>
                        <Statistic
                          title="Tổng thực nhận"
                          value={currentRun.totalNet}
                          formatter={(v) => formatVND(Number(v))}
                          valueStyle={{ fontSize: 14, color: '#1677ff' }}
                        />
                      </Col>
                      <Col xs={12} sm={6}>
                        <Statistic
                          title="Thuế TNCN"
                          value={currentRun.totalPit}
                          formatter={(v) => formatVND(Number(v))}
                          valueStyle={{ fontSize: 14, color: '#faad14' }}
                        />
                      </Col>
                      <Col xs={12} sm={6}>
                        <Statistic
                          title="BHXH (NLĐ + NSDLĐ)"
                          value={currentRun.totalSi}
                          formatter={(v) => formatVND(Number(v))}
                          valueStyle={{ fontSize: 14, color: '#ff4d4f' }}
                        />
                      </Col>
                    </Row>
                    <Table
                      dataSource={currentRun.entries}
                      rowKey="employeeId"
                      columns={payrollEntryColumns}
                      size="small"
                      scroll={{ x: 700 }}
                      pagination={false}
                    />
                  </Card>
                )}
              </div>
            ),
          },
          {
            key: 'history',
            label: 'Lịch sử lương',
            children: (
              <Card>
                <Table
                  dataSource={payrollRuns}
                  rowKey="id"
                  size="small"
                  pagination={{ pageSize: 10 }}
                  columns={[
                    { title: 'Kỳ lương', dataIndex: 'month', render: (v: string) => `Tháng ${v}` },
                    { title: 'Nhân viên', render: (_: unknown, r: PayrollRun) => r.entries.length },
                    {
                      title: 'Tổng lương',
                      dataIndex: 'totalNet',
                      align: 'right' as const,
                      render: (v: number) => <Text strong>{formatVND(v)}</Text>,
                    },
                    {
                      title: 'Trạng thái',
                      dataIndex: 'status',
                      render: (v: string) =>
                        v === 'approved' ? (
                          <Tag color="green">Đã duyệt</Tag>
                        ) : (
                          <Tag color="warning">Bản nháp</Tag>
                        ),
                    },
                    {
                      title: 'Ngày tạo',
                      dataIndex: 'createdAt',
                      render: (v: string) => dayjs(v).format('DD/MM/YYYY'),
                    },
                    {
                      title: '',
                      render: (_: unknown, run: PayrollRun) => (
                        <Button size="small" onClick={() => { setSelectedRun(run) }}>
                          Xem chi tiết
                        </Button>
                      ),
                    },
                  ]}
                />
              </Card>
            ),
          },
        ]}
      />

      {/* Modals/Drawers */}
      <EmployeeDrawer
        open={drawerOpen}
        employee={editEmployee}
        onClose={() => { setDrawerOpen(false); setEditEmployee(null) }}
      />
      <PayrollRunModal open={runModalOpen} onClose={() => setRunModalOpen(false)} />
      {payslip && (
        <PayslipModal
          entry={payslip.entry}
          employee={payslip.employee}
          month={currentRun?.month ?? ''}
          onClose={() => setPayslip(null)}
        />
      )}
    </div>
  )
}
