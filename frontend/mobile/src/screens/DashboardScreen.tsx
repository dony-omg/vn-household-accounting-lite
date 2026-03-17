import React, { useMemo } from 'react'
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useTransactionStore } from '../shared/store/transactionStore'
import { formatVND, formatVNDCompact } from '../utils/currency'
import { KpiCard } from '../components/KpiCard'
import type { RootStackParamList } from '../navigation/AppNavigator'
import dayjs from 'dayjs'

type Nav = NativeStackNavigationProp<RootStackParamList>

export function DashboardScreen() {
  const navigation = useNavigation<Nav>()
  const transactions = useTransactionStore((s) => s.transactions)
  const [refreshing, setRefreshing] = React.useState(false)

  const stats = useMemo(() => {
    const currentMonth = dayjs().format('YYYY-MM')
    const monthTxns = transactions.filter((t) => t.date.startsWith(currentMonth))
    const totalRevenue = monthTxns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
    const totalExpense = monthTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
    const profit = totalRevenue - totalExpense
    return { totalRevenue, totalExpense, profit, monthTxns }
  }, [transactions])

  const recentTxns = useMemo(
    () => [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10),
    [transactions],
  )

  const handleRefresh = () => {
    setRefreshing(true)
    setTimeout(() => setRefreshing(false), 600)
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Xin chào 👋</Text>
            <Text style={styles.period}>Tháng {dayjs().format('MM/YYYY')}</Text>
          </View>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => navigation.navigate('AddTransaction')}
          >
            <Text style={styles.addBtnText}>+ Thêm</Text>
          </TouchableOpacity>
        </View>

        {/* KPI Cards */}
        <View style={styles.kpiRow}>
          <KpiCard
            title="Doanh thu"
            amount={stats.totalRevenue}
            color="#52c41a"
            subtitle="Tháng này"
          />
          <View style={styles.kpiGap} />
          <KpiCard
            title="Chi phí"
            amount={stats.totalExpense}
            color="#ff4d4f"
            subtitle="Tháng này"
          />
        </View>
        <View style={[styles.kpiRow, styles.kpiRowLast]}>
          <KpiCard
            title="Lợi nhuận"
            amount={stats.profit}
            color={stats.profit >= 0 ? '#1677ff' : '#ff4d4f'}
            subtitle="Doanh thu - Chi phí"
          />
          <View style={styles.kpiGap} />
          <KpiCard
            title="Giao dịch"
            amount={stats.monthTxns.length}
            color="#722ed1"
            subtitle="Tháng này"
          />
        </View>

        {/* Quick actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Thao tác nhanh</Text>
          <View style={styles.quickActions}>
            {[
              { label: '📄 Chụp hóa đơn', screen: 'ReceiptScanner' as const },
              { label: '📊 Báo cáo', screen: 'Reports' as const },
              { label: '➕ Thêm giao dịch', screen: 'AddTransaction' as const },
            ].map((action) => (
              <TouchableOpacity
                key={action.screen}
                style={styles.quickAction}
                onPress={() => navigation.navigate(action.screen)}
              >
                <Text style={styles.quickActionText}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Recent transactions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Giao dịch gần đây</Text>
          {recentTxns.map((txn) => (
            <View key={txn.id} style={styles.txnRow}>
              <View style={[styles.txnDot, { backgroundColor: txn.type === 'revenue' ? '#52c41a' : '#ff4d4f' }]} />
              <View style={styles.txnInfo}>
                <Text style={styles.txnDesc} numberOfLines={1}>{txn.description}</Text>
                <Text style={styles.txnMeta}>{txn.category} · {txn.date}</Text>
              </View>
              <Text style={[styles.txnAmount, { color: txn.type === 'revenue' ? '#52c41a' : '#ff4d4f' }]}>
                {txn.type === 'revenue' ? '+' : '-'}{formatVNDCompact(txn.amount)}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: '#1677ff',
  },
  greeting: { fontSize: 16, color: '#fff', fontWeight: '600' },
  period: { fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  addBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  addBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  kpiRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  kpiRowLast: { paddingBottom: 4 },
  kpiGap: { width: 12 },
  section: {
    marginTop: 16,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#333',
    marginBottom: 10,
  },
  quickActions: { gap: 8 },
  quickAction: {
    backgroundColor: '#fff',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  quickActionText: { fontSize: 14, color: '#1677ff', fontWeight: '500' },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  txnDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 10,
  },
  txnInfo: { flex: 1 },
  txnDesc: { fontSize: 13, fontWeight: '500', color: '#333' },
  txnMeta: { fontSize: 11, color: '#999', marginTop: 2 },
  txnAmount: { fontSize: 13, fontWeight: '700' },
})
