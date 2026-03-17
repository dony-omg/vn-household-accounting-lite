import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  Drawer,
  Empty,
  List,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import {
  BellOutlined,
  CheckOutlined,
  ClearOutlined,
  CloseOutlined,
  ExclamationCircleOutlined,
  StockOutlined,
  BankOutlined,
  TeamOutlined,
  NotificationOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import 'dayjs/locale/vi'
import { useNotificationStore, type AppNotification, type NotificationType } from '../store/notificationStore'

dayjs.extend(relativeTime)
dayjs.locale('vi')

const { Text } = Typography

const TYPE_ICON: Record<NotificationType, React.ReactNode> = {
  tax_deadline: <ExclamationCircleOutlined style={{ color: '#faad14' }} />,
  low_stock: <StockOutlined style={{ color: '#ff7a00' }} />,
  overdue_debt: <TeamOutlined style={{ color: '#ff4d4f' }} />,
  bank_reconcile: <BankOutlined style={{ color: '#1677ff' }} />,
  system: <NotificationOutlined style={{ color: '#722ed1' }} />,
  payroll: <SettingOutlined style={{ color: '#13c2c2' }} />,
}

const TYPE_COLOR: Record<NotificationType, string> = {
  tax_deadline: 'gold',
  low_stock: 'orange',
  overdue_debt: 'red',
  bank_reconcile: 'blue',
  system: 'purple',
  payroll: 'cyan',
}

interface NotificationBellProps {
  open: boolean
  onOpen: () => void
  onClose: () => void
}

export function NotificationBell({ open, onOpen, onClose }: NotificationBellProps) {
  const notifications = useNotificationStore((s) => s.notifications)
  const markRead = useNotificationStore((s) => s.markRead)
  const markAllRead = useNotificationStore((s) => s.markAllRead)
  const clearAll = useNotificationStore((s) => s.clearAll)
  const pushPermission = useNotificationStore((s) => s.pushPermission)
  const setPushPermission = useNotificationStore((s) => s.setPushPermission)
  const navigate = useNavigate()

  const unreadCount = notifications.filter((n) => !n.isRead).length

  // Request push permission on first open if not yet decided
  useEffect(() => {
    if (open && pushPermission === 'default' && 'Notification' in window) {
      Notification.requestPermission().then((p) => {
        setPushPermission(p as 'granted' | 'denied')
      })
    }
  }, [open, pushPermission, setPushPermission])

  function handleClick(n: AppNotification) {
    markRead(n.id)
    if (n.linkTo) {
      navigate(n.linkTo)
      onClose()
    }
  }

  return (
    <>
      <Tooltip title="Thông báo">
        <Badge count={unreadCount} size="small" offset={[-2, 2]}>
          <Button
            type="text"
            icon={<BellOutlined style={{ fontSize: 18, color: '#fff' }} />}
            onClick={onOpen}
            style={{ padding: '0 8px' }}
          />
        </Badge>
      </Tooltip>

      <Drawer
        title={
          <Space>
            <BellOutlined />
            <span>Thông báo</span>
            {unreadCount > 0 && <Badge count={unreadCount} color="red" />}
          </Space>
        }
        open={open}
        onClose={onClose}
        width={380}
        extra={
          <Space>
            <Tooltip title="Đánh dấu tất cả đã đọc">
              <Button
                size="small"
                icon={<CheckOutlined />}
                onClick={markAllRead}
                disabled={unreadCount === 0}
              />
            </Tooltip>
            <Tooltip title="Xoá tất cả">
              <Button
                size="small"
                danger
                icon={<ClearOutlined />}
                onClick={clearAll}
                disabled={notifications.length === 0}
              />
            </Tooltip>
          </Space>
        }
      >
        {notifications.length === 0 ? (
          <Empty description="Không có thông báo" style={{ marginTop: 40 }} />
        ) : (
          <List
            dataSource={notifications}
            renderItem={(n) => (
              <List.Item
                style={{
                  background: n.isRead ? 'transparent' : '#f0f7ff',
                  borderRadius: 6,
                  padding: '10px 12px',
                  marginBottom: 4,
                  cursor: 'pointer',
                  border: n.isRead ? '1px solid transparent' : '1px solid #bae0ff',
                }}
                onClick={() => handleClick(n)}
                actions={[
                  !n.isRead ? (
                    <Button
                      key="read"
                      size="small"
                      type="text"
                      icon={<CloseOutlined />}
                      onClick={(e) => { e.stopPropagation(); markRead(n.id) }}
                    />
                  ) : null,
                ].filter(Boolean)}
              >
                <List.Item.Meta
                  avatar={TYPE_ICON[n.type]}
                  title={
                    <Space size={4}>
                      <Text strong={!n.isRead} style={{ fontSize: 13 }}>{n.title}</Text>
                      <Tag color={TYPE_COLOR[n.type]} style={{ fontSize: 10, margin: 0 }}>
                        {n.type === 'tax_deadline' ? 'Thuế'
                          : n.type === 'low_stock' ? 'Kho'
                          : n.type === 'overdue_debt' ? 'Nợ'
                          : n.type === 'bank_reconcile' ? 'Ngân hàng'
                          : n.type === 'payroll' ? 'Lương'
                          : 'Hệ thống'}
                      </Tag>
                    </Space>
                  }
                  description={
                    <div>
                      <Text type="secondary" style={{ fontSize: 12 }}>{n.message}</Text>
                      <div>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {dayjs(n.createdAt).fromNow()}
                        </Text>
                      </div>
                    </div>
                  }
                />
              </List.Item>
            )}
          />
        )}
      </Drawer>
    </>
  )
}
