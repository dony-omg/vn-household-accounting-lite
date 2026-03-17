import { useState } from 'react'
import {
  Button,
  Card,
  Col,
  Divider,
  InputNumber,
  message,
  Row,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd'
import {
  BellOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons'
import { useNotificationStore, type AlertPreference } from '../store/notificationStore'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const { Title, Text } = Typography

export function NotificationsPage() {
  useDocumentTitle('Thông báo')

  const preferences = useNotificationStore((s) => s.preferences)
  const pushPermission = useNotificationStore((s) => s.pushPermission)
  const updatePreference = useNotificationStore((s) => s.updatePreference)
  const setPushPermission = useNotificationStore((s) => s.setPushPermission)

  const [saving, setSaving] = useState(false)

  function handleRequestPush() {
    if (!('Notification' in window)) {
      message.error('Trình duyệt không hỗ trợ push notification')
      return
    }
    Notification.requestPermission().then((p) => {
      setPushPermission(p as 'granted' | 'denied')
      if (p === 'granted') message.success('Đã bật thông báo đẩy')
      else message.warning('Bạn đã từ chối quyền thông báo')
    })
  }

  function handleSave() {
    setSaving(true)
    setTimeout(() => {
      setSaving(false)
      message.success('Đã lưu cài đặt thông báo')
    }, 600)
  }

  const columns = [
    {
      title: 'Loại thông báo',
      dataIndex: 'label',
      render: (v: string) => <Text strong>{v}</Text>,
    },
    {
      title: 'Bật/Tắt',
      dataIndex: 'enabled',
      width: 100,
      render: (v: boolean, row: AlertPreference) => (
        <Switch
          checked={v}
          onChange={(checked) => updatePreference(row.type, { enabled: checked })}
        />
      ),
    },
    {
      title: 'Nhắc trước (ngày)',
      dataIndex: 'advanceDays',
      width: 160,
      render: (v: number, row: AlertPreference) => (
        <InputNumber
          min={0}
          max={30}
          value={v}
          onChange={(val) => updatePreference(row.type, { advanceDays: val ?? 0 })}
          disabled={!row.enabled}
          style={{ width: 80 }}
          addonAfter="ngày"
        />
      ),
    },
  ]

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={2} style={{ margin: 0 }}>Cài đặt thông báo</Title>
          <Text type="secondary">Tùy chỉnh loại thông báo và thời gian nhắc nhở</Text>
        </Col>
        <Col>
          <Button type="primary" loading={saving} onClick={handleSave}>
            Lưu cài đặt
          </Button>
        </Col>
      </Row>

      {/* Push notification permission */}
      <Card style={{ marginBottom: 24 }}>
        <Row align="middle" gutter={16}>
          <Col>
            <BellOutlined style={{ fontSize: 32, color: '#1677ff' }} />
          </Col>
          <Col flex={1}>
            <Text strong>Thông báo đẩy (Push Notifications)</Text>
            <div>
              <Text type="secondary" style={{ fontSize: 13 }}>
                Nhận thông báo ngay cả khi bạn không mở ứng dụng
              </Text>
            </div>
            <div style={{ marginTop: 8 }}>
              {pushPermission === 'granted' && (
                <Tag icon={<CheckCircleOutlined />} color="success">Đã bật</Tag>
              )}
              {pushPermission === 'denied' && (
                <Tag icon={<CloseCircleOutlined />} color="error">Đã tắt (cài đặt trình duyệt)</Tag>
              )}
              {pushPermission === 'default' && (
                <Button size="small" type="primary" onClick={handleRequestPush}>
                  Bật thông báo đẩy
                </Button>
              )}
            </div>
          </Col>
        </Row>
      </Card>

      {/* Alert preferences table */}
      <Card title="Tùy chỉnh từng loại thông báo">
        <Table
          dataSource={preferences}
          rowKey="type"
          columns={columns}
          pagination={false}
          size="middle"
        />
        <Divider />
        <div style={{ textAlign: 'right' }}>
          <Button type="primary" loading={saving} onClick={handleSave}>
            Lưu cài đặt
          </Button>
        </div>
      </Card>
    </div>
  )
}
