/**
 * Push notification service using Expo Notifications + FCM.
 *
 * Setup:
 *  1. Add google-services.json (Android) and GoogleService-Info.plist (iOS).
 *  2. Configure Firebase project with FCM.
 *  3. Pass the Expo push token to your backend so it can send targeted pushes.
 *
 * Deep links: Notifications include a `screen` and optional `params` field.
 * The handleNotificationResponse function navigates to the correct screen.
 */

import * as Notifications from 'expo-notifications'
import * as Device from 'expo-device'
import Constants from 'expo-constants'
import { Platform } from 'react-native'

export type NotificationScreen =
  | 'Dashboard'
  | 'AddTransaction'
  | 'ReceiptScanner'
  | 'Reports'

export interface NotificationData {
  screen?: NotificationScreen
  params?: Record<string, string>
  message?: string
}

// Configure how notifications behave when the app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

/**
 * Registers the device for push notifications and returns the Expo push token.
 * Call once after the user grants permission (e.g., on app mount).
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (!Device.isDevice) {
    console.warn('Push notifications require a physical device')
    return null
  }

  // Request permission
  const { status: existingStatus } = await Notifications.getPermissionsAsync()
  let finalStatus = existingStatus

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync()
    finalStatus = status
  }

  if (finalStatus !== 'granted') {
    console.warn('Notification permission denied')
    return null
  }

  // Android notification channel
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Thông báo chung',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#1677FF',
    })

    await Notifications.setNotificationChannelAsync('alerts', {
      name: 'Cảnh báo tài chính',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 500],
      lightColor: '#FF4D4F',
    })
  }

  // Get Expo push token (used to send via Expo's push service / FCM)
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
  if (!projectId) {
    console.warn('EAS projectId not set in app.json – push token unavailable')
    return null
  }

  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId })
    return token.data
  } catch (e) {
    console.error('Failed to get push token', e)
    return null
  }
}

/**
 * Sets up listeners for incoming notifications and notification taps.
 * Returns a cleanup function – call in useEffect return.
 *
 * @param navigate  React Navigation's navigate function
 */
export function setupNotificationListeners(
  navigate: (screen: NotificationScreen, params?: Record<string, string>) => void,
) {
  // Foreground notification listener
  const foregroundSub = Notifications.addNotificationReceivedListener((notification) => {
    const data = notification.request.content.data as NotificationData
    console.log('[FCM] Received notification', data)
  })

  // Tap / deep link listener
  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as NotificationData
    if (data.screen) {
      navigate(data.screen, data.params)
    }
  })

  return () => {
    foregroundSub.remove()
    responseSub.remove()
  }
}

/**
 * Handles the initial notification when the app was launched from a cold start
 * by tapping a notification. Call once on app mount.
 */
export async function handleInitialNotification(
  navigate: (screen: NotificationScreen, params?: Record<string, string>) => void,
) {
  const response = await Notifications.getLastNotificationResponseAsync()
  if (response) {
    const data = response.notification.request.content.data as NotificationData
    if (data.screen) {
      navigate(data.screen, data.params)
    }
  }
}

/**
 * Schedules a local test notification (development only).
 */
export async function scheduleTestNotification() {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'VN Accounting',
      body: 'Doanh thu hôm nay tăng 15%! Nhấn để xem báo cáo.',
      data: { screen: 'Reports' } satisfies NotificationData,
      sound: true,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2 },
  })
}
