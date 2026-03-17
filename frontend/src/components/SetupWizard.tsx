import { useState } from 'react'
import {
  Modal,
  Steps,
  Form,
  Input,
  Select,
  Radio,
  Button,
  Typography,
  Space,
  Alert,
  Descriptions,
  Tag,
} from 'antd'
import {
  ShopOutlined,
  FileTextOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons'
import { useBusinessStore } from '../store/businessStore'
import type { BusinessProfile, BusinessSector } from '../types'
import { SECTOR_LABELS, SECTOR_RATES } from '../types'

const { Title, Text, Paragraph } = Typography
const { Option } = Select

const MONTHS = [
  { value: 1, label: 'Tháng 1 (Tháng 1)' },
  { value: 2, label: 'Tháng 2 (Tháng 2)' },
  { value: 3, label: 'Tháng 3 (Tháng 3)' },
  { value: 4, label: 'Tháng 4 (Tháng 4)' },
  { value: 5, label: 'Tháng 5 (Tháng 5)' },
  { value: 6, label: 'Tháng 6 (Tháng 6)' },
  { value: 7, label: 'Tháng 7 (Tháng 7)' },
  { value: 8, label: 'Tháng 8 (Tháng 8)' },
  { value: 9, label: 'Tháng 9 (Tháng 9)' },
  { value: 10, label: 'Tháng 10 (Tháng 10)' },
  { value: 11, label: 'Tháng 11 (Tháng 11)' },
  { value: 12, label: 'Tháng 12 (Tháng 12)' },
]

function validateMst(mst: string): boolean {
  return /^\d{10}$/.test(mst) || /^\d{13}$/.test(mst)
}

interface WizardData {
  businessName: string
  ownerName: string
  address: string
  mstCode: string
  sector: BusinessSector
  vatStatus: 'registered' | 'not_registered'
  fiscalYearStartMonth: number
}

interface Props {
  open: boolean
  onComplete: () => void
}

export function SetupWizard({ open, onComplete }: Props) {
  const [currentStep, setCurrentStep] = useState(0)
  const [form] = Form.useForm<WizardData>()
  const [formData, setFormData] = useState<Partial<WizardData>>({
    sector: 'trading',
    vatStatus: 'registered',
    fiscalYearStartMonth: 1,
  })
  const setProfile = useBusinessStore((s) => s.setProfile)

  const steps = [
    {
      title: 'Thông tin doanh nghiệp',
      icon: <ShopOutlined />,
    },
    {
      title: 'Cấu hình thuế',
      icon: <FileTextOutlined />,
    },
    {
      title: 'Năm tài chính',
      icon: <CalendarOutlined />,
    },
    {
      title: 'Hoàn tất',
      icon: <CheckCircleOutlined />,
    },
  ]

  const handleNext = async () => {
    try {
      const values = await form.validateFields()
      setFormData((prev) => ({ ...prev, ...values }))
      setCurrentStep((s) => s + 1)
    } catch {
      // validation error - stay on current step
    }
  }

  const handleBack = () => {
    setCurrentStep((s) => s - 1)
  }

  const handleFinish = () => {
    const profile: BusinessProfile = {
      businessName: formData.businessName ?? '',
      ownerName: formData.ownerName ?? '',
      address: formData.address ?? '',
      mstCode: formData.mstCode ?? '',
      sector: formData.sector ?? 'trading',
      vatStatus: formData.vatStatus ?? 'registered',
      fiscalYearStartMonth: formData.fiscalYearStartMonth ?? 1,
      setupCompleted: true,
    }
    setProfile(profile)
    onComplete()
  }

  const selectedSector = formData.sector ?? 'trading'
  const rates = SECTOR_RATES[selectedSector]

  return (
    <Modal
      open={open}
      title={
        <Title level={4} style={{ margin: 0 }}>
          Thiết lập doanh nghiệp
        </Title>
      }
      footer={null}
      closable={false}
      width={640}
      centered
    >
      <Steps
        current={currentStep}
        items={steps}
        size="small"
        style={{ marginBottom: 32 }}
      />

      <Form
        form={form}
        layout="vertical"
        initialValues={formData}
        style={{ minHeight: 280 }}
      >
        {/* Step 0: Business Info */}
        {currentStep === 0 && (
          <>
            <Paragraph type="secondary">
              Nhập thông tin cơ bản về doanh nghiệp của bạn. Thông tin này sẽ được sử dụng
              trong báo cáo thuế và hóa đơn.
            </Paragraph>
            <Form.Item
              label="Tên doanh nghiệp / Hộ kinh doanh"
              name="businessName"
              rules={[{ required: true, message: 'Vui lòng nhập tên doanh nghiệp' }]}
            >
              <Input placeholder="VD: Cửa hàng thời trang Minh Châu" />
            </Form.Item>
            <Form.Item
              label="Họ và tên chủ hộ kinh doanh"
              name="ownerName"
              rules={[{ required: true, message: 'Vui lòng nhập tên chủ hộ' }]}
            >
              <Input placeholder="VD: Nguyễn Minh Châu" />
            </Form.Item>
            <Form.Item
              label="Địa chỉ kinh doanh"
              name="address"
              rules={[{ required: true, message: 'Vui lòng nhập địa chỉ' }]}
            >
              <Input.TextArea rows={2} placeholder="VD: 123 Đường Lê Lợi, Q.1, TP.HCM" />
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
              <Input
                placeholder="10 hoặc 13 chữ số"
                maxLength={13}
                style={{ fontFamily: 'monospace' }}
              />
            </Form.Item>
          </>
        )}

        {/* Step 1: Tax Configuration */}
        {currentStep === 1 && (
          <>
            <Paragraph type="secondary">
              Cấu hình trạng thái VAT và lĩnh vực hoạt động để hệ thống áp dụng đúng
              thuế suất khoán theo Thông tư 88/2021/TT-BTC.
            </Paragraph>
            <Form.Item
              label="Trạng thái đăng ký VAT"
              name="vatStatus"
              rules={[{ required: true }]}
            >
              <Radio.Group>
                <Space direction="vertical">
                  <Radio value="registered">
                    <Text strong>Đã đăng ký VAT</Text>
                    <Text type="secondary" style={{ display: 'block', fontSize: '0.85em' }}>
                      Doanh nghiệp đã đăng ký và kê khai thuế GTGT riêng
                    </Text>
                  </Radio>
                  <Radio value="not_registered">
                    <Text strong>Chưa đăng ký VAT</Text>
                    <Text type="secondary" style={{ display: 'block', fontSize: '0.85em' }}>
                      Nộp thuế theo phương pháp khoán (mức thuế tính trên doanh thu)
                    </Text>
                  </Radio>
                </Space>
              </Radio.Group>
            </Form.Item>
            <Form.Item
              label="Lĩnh vực kinh doanh"
              name="sector"
              rules={[{ required: true, message: 'Vui lòng chọn lĩnh vực' }]}
            >
              <Select
                onChange={(val) => setFormData((prev) => ({ ...prev, sector: val }))}
              >
                {(Object.entries(SECTOR_LABELS) as [BusinessSector, string][]).map(
                  ([key, label]) => (
                    <Option key={key} value={key}>
                      {label}
                    </Option>
                  ),
                )}
              </Select>
            </Form.Item>
            <Alert
              type="info"
              showIcon
              message={
                <span>
                  Thuế suất áp dụng:{' '}
                  <Tag color="blue">VAT {rates.vat}%</Tag>
                  <Tag color="green">TNCN {rates.pit}%</Tag>
                  <Text type="secondary" style={{ fontSize: '0.85em' }}>
                    (theo Thông tư 88/2021/TT-BTC)
                  </Text>
                </span>
              }
            />
          </>
        )}

        {/* Step 2: Fiscal Year */}
        {currentStep === 2 && (
          <>
            <Paragraph type="secondary">
              Chọn tháng bắt đầu năm tài chính. Hầu hết các doanh nghiệp sử dụng tháng 1
              (năm dương lịch). Bạn có thể thay đổi sau trong Cài đặt.
            </Paragraph>
            <Form.Item
              label="Tháng bắt đầu năm tài chính"
              name="fiscalYearStartMonth"
              rules={[{ required: true }]}
            >
              <Select>
                {MONTHS.map((m) => (
                  <Option key={m.value} value={m.value}>
                    {m.label}
                  </Option>
                ))}
              </Select>
            </Form.Item>
            <Alert
              type="info"
              showIcon
              message="Để thiết lập số dư đầu kỳ cho hàng tồn kho, vui lòng vào mục Hàng tồn kho sau khi hoàn tất thiết lập."
            />
          </>
        )}

        {/* Step 3: Summary */}
        {currentStep === 3 && (
          <>
            <Paragraph type="secondary">
              Xem lại thông tin trước khi hoàn tất. Bạn có thể chỉnh sửa bất kỳ lúc nào
              trong mục Cài đặt.
            </Paragraph>
            <Descriptions bordered size="small" column={1}>
              <Descriptions.Item label="Tên doanh nghiệp">
                {formData.businessName}
              </Descriptions.Item>
              <Descriptions.Item label="Chủ hộ kinh doanh">
                {formData.ownerName}
              </Descriptions.Item>
              <Descriptions.Item label="Địa chỉ">{formData.address}</Descriptions.Item>
              <Descriptions.Item label="Mã số thuế">
                <Text code>{formData.mstCode}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="Lĩnh vực kinh doanh">
                {SECTOR_LABELS[formData.sector ?? 'trading']}
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái VAT">
                {formData.vatStatus === 'registered' ? 'Đã đăng ký' : 'Chưa đăng ký'}
              </Descriptions.Item>
              <Descriptions.Item label="Thuế suất khoán">
                <Tag color="blue">VAT {SECTOR_RATES[formData.sector ?? 'trading'].vat}%</Tag>
                <Tag color="green">
                  TNCN {SECTOR_RATES[formData.sector ?? 'trading'].pit}%
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Tháng bắt đầu năm tài chính">
                Tháng {formData.fiscalYearStartMonth}
              </Descriptions.Item>
            </Descriptions>
          </>
        )}
      </Form>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 24 }}>
        {currentStep > 0 && currentStep < 3 && (
          <Button onClick={handleBack}>Quay lại</Button>
        )}
        {currentStep < 2 && (
          <Button type="primary" onClick={handleNext}>
            Tiếp theo
          </Button>
        )}
        {currentStep === 2 && (
          <Button type="primary" onClick={handleNext}>
            Xem lại
          </Button>
        )}
        {currentStep === 3 && (
          <>
            <Button onClick={handleBack}>Quay lại</Button>
            <Button type="primary" icon={<CheckCircleOutlined />} onClick={handleFinish}>
              Hoàn tất thiết lập
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
