import React from 'react'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { Text } from 'react-native'
import { DashboardScreen } from '../screens/DashboardScreen'
import { AddTransactionScreen } from '../screens/AddTransactionScreen'
import { ReceiptScannerScreen } from '../screens/ReceiptScannerScreen'
import { ReportsScreen } from '../screens/ReportsScreen'

// ---------------------------------------------------------------------------
// Type definitions for type-safe navigation
// ---------------------------------------------------------------------------

export type RootStackParamList = {
  Main: undefined
  AddTransaction: {
    prefill?: {
      type?: 'revenue' | 'expense'
      amount?: number
      description?: string
      category?: string
      date?: string
      reference?: string
    }
  }
  ReceiptScanner: undefined
}

export type TabParamList = {
  Dashboard: undefined
  Reports: undefined
  Scanner: undefined
}

const Stack = createNativeStackNavigator<RootStackParamList>()
const Tab = createBottomTabNavigator<TabParamList>()

function TabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{icon}</Text>
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: '#1677ff',
        tabBarInactiveTintColor: '#999',
        tabBarStyle: {
          borderTopWidth: 1,
          borderTopColor: '#f0f0f0',
          paddingBottom: 4,
          paddingTop: 4,
          height: 60,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        headerStyle: { backgroundColor: '#1677ff' },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'Tổng quan',
          tabBarLabel: 'Tổng quan',
          tabBarIcon: ({ focused }) => <TabIcon icon="🏠" focused={focused} />,
          headerTitle: 'VN Accounting',
        }}
      />
      <Tab.Screen
        name="Reports"
        component={ReportsScreen}
        options={{
          title: 'Báo cáo',
          tabBarLabel: 'Báo cáo',
          tabBarIcon: ({ focused }) => <TabIcon icon="📊" focused={focused} />,
          headerTitle: 'Báo cáo tài chính',
        }}
      />
      <Tab.Screen
        name="Scanner"
        component={ReceiptScannerScreen}
        options={{
          title: 'Hóa đơn',
          tabBarLabel: 'Hóa đơn',
          tabBarIcon: ({ focused }) => <TabIcon icon="📷" focused={focused} />,
          headerTitle: 'Chụp hóa đơn',
        }}
      />
    </Tab.Navigator>
  )
}

export function AppNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Main"
        component={MainTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AddTransaction"
        component={AddTransactionScreen}
        options={{
          title: 'Thêm giao dịch',
          headerStyle: { backgroundColor: '#1677ff' },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '700' },
        }}
      />
      <Stack.Screen
        name="ReceiptScanner"
        component={ReceiptScannerScreen}
        options={{
          title: 'Chụp hóa đơn',
          headerStyle: { backgroundColor: '#1677ff' },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '700' },
        }}
      />
    </Stack.Navigator>
  )
}
