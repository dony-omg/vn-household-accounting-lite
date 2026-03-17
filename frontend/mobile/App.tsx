import React, { useEffect, useRef, useState } from 'react'
import { StatusBar, Platform } from 'react-native'
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import * as SplashScreen from 'expo-splash-screen'
import * as Linking from 'expo-linking'
import {
  registerForPushNotificationsAsync,
  setupNotificationListeners,
  handleInitialNotification,
} from './src/services/notifications'
import { AppNavigator, type RootStackParamList } from './src/navigation/AppNavigator'
import type { NotificationScreen } from './src/services/notifications'

// Keep splash screen visible until app is ready
SplashScreen.preventAutoHideAsync()

// Deep-link scheme: vnaccounting://
const linking = {
  prefixes: [Linking.createURL('/'), 'vnaccounting://'],
  config: {
    screens: {
      Main: {
        screens: {
          Dashboard: 'dashboard',
          Reports: 'reports',
          Scanner: 'scanner',
        },
      },
      AddTransaction: 'add-transaction',
      ReceiptScanner: 'receipt-scanner',
    },
  },
}

export default function App() {
  const navigationRef = useNavigationContainerRef<RootStackParamList>()
  const [appReady, setAppReady] = useState(false)

  useEffect(() => {
    async function prepare() {
      // Register for push notifications
      const token = await registerForPushNotificationsAsync()
      if (token) {
        console.log('[FCM] Expo push token:', token)
        // TODO: Send token to backend: POST /api/devices { token, platform: Platform.OS }
      }

      setAppReady(true)
    }

    prepare()
  }, [])

  useEffect(() => {
    if (!appReady) return

    // Hide splash screen once app is ready
    SplashScreen.hideAsync()

    // Set up notification deep-link navigation
    const navigate = (screen: NotificationScreen, params?: Record<string, string>) => {
      if (!navigationRef.isReady()) return
      switch (screen) {
        case 'Dashboard':
          navigationRef.navigate('Main' as any)
          break
        case 'AddTransaction':
          navigationRef.navigate('AddTransaction', { prefill: params })
          break
        case 'ReceiptScanner':
          navigationRef.navigate('ReceiptScanner')
          break
        case 'Reports':
          navigationRef.navigate('Main' as any)
          break
      }
    }

    const cleanup = setupNotificationListeners(navigate)
    handleInitialNotification(navigate)

    return cleanup
  }, [appReady])

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar
          barStyle="light-content"
          backgroundColor="#1677ff"
          translucent={Platform.OS === 'android'}
        />
        <NavigationContainer ref={navigationRef} linking={linking}>
          <AppNavigator />
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
