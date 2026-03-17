import React, { useMemo, useState } from 'react'
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Share,
  Alert,
  Dimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTransactionStore } from '../shared/store/transactionStore'
import { formatVND, formatVNDCompact } from '../utils/currency'
import dayjs from 'dayjs'

const { width: SCREEN_WIDTH } = Dimensions.get('window')
const CHART_WIDTH = SCREEN_WIDTH - 32

type Period = 'week' | 'month' | 'quarter'

interface BarData {
  label: string
  revenue: number
  expense: number
}

function MiniBar({ revenue, expense, maxVal }: { revenue: number; expense: number; maxVal: number }) {
  const barHeight = 60
  const rH = maxVal > 0 ? Math.max(4, (revenue / maxVal) * barHeight) : 0
  const eH = maxVal > 0 ? Math.max(4, (expense / maxVal) * barHeight) : 0
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: barHeight }}>
        <View style={{ width: 10, height: rH, backgroundColor: '#52c41a', borderRadius: 3 }} />
        <View style={{ width: 10, height: eH, backgroundColor: '#ff4d4f', borderRadius: 3 }} />
      </View>
    </View>
  )
}

export function ReportsScreen() {
  const transactions = useTransactionStore((s) => s.transactions)
  const [period, setPeriod] = useState<Period>('month')

  const stats = useMemo(() => {
    const now = dayjs()
    let start: dayjs.Dayjs

    if (period === 'week') start = now.startOf('week')
    else if (period === 'month') start = now.startOf('month')
    else start = now.startOf('quarter')

    const filtered = transactions.filter((t) => dayjs(t.date).isAfter(start.subtract(1, 'day')))

    const revenue = filtered.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0)
    const expense = filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
    const profit = revenue - expense

    // Category breakdown
    const categoryMap = new Map<string, { revenue: number; expense: number }>()
    filtered.forEach((t) => {
      const entry = categoryMap.get(t.category) ?? { revenue: 0, expense: 0 }
      if (t.type === 'revenue') entry.revenue += t.amount
      else entry.expense += t.amount
      categoryMap.set(t.category, entry)
    })
    const categories = Array.from(categoryMap.entries())
      .map(([name, v]) => ({ name, ...v, total: v.revenue + v.expense }))
      .sort((a, b) => b.total - a.total)

    // Daily chart data (last 7 days)
    const chartData: BarData[] = []
    for (let i = 6; i >= 0; i--) {
      const day = now.subtract(i, 'day')
      const dayStr = day.format('YYYY-MM-DD')
      const dayTxns = transactions.filter((t) => t.date === dayStr)
      chartData.push({
        label: day.format('D/M'),
        revenue: dayTxns.filter((t) => t.type === 'revenue').reduce((s, t) => s + t.amount, 0),
        expense: dayTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
      })
    }
    const maxVal = Math.max(...chartData.map((d) => Math.max(d.revenue, d.expense)), 1)

    return { revenue, expense, profit, categories, chartData, maxVal, count: filtered.length }
  }, [transactions, period])

  const handleShare = async () => {
    const periodLabel = period === 'week' ? 'tuần này' : period === 'month' ? 'tháng này' : 'quý này'
    const report = `📊 Báo cáo tài chính ${periodLabel}
━━━━━━━━━━━━━━━━
💰 Doanh thu: ${formatVND(stats.revenue)}
💸 Chi phí: ${formatVND(stats.expense)}
📈 Lợi nhuận: ${formatVND(stats.profit)}
📝 Số giao dịch: ${stats.count}
━━━━━━━━━━━━━━━━
📱 VN Accounting Lite`

    try {
      await Share.share({ message: report, title: 'Báo cáo tài chính' })
    } catch (e) {
      Alert.alert('Lỗi', 'Không thể chia sẻ báo cáo.')
    }
  }

  const profitColor = stats.profit >= 0 ? '#52c41a' : '#ff4d4f'

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>

        {/* Period selector */}
        <View style={styles.periodSelector}>
          {([['week', 'Tuần'], ['month', 'Tháng'], ['quarter', 'Quý']] as [Period, string][]).map(([p, label]) => (
            <TouchableOpacity
              key={p}
              style={[styles.periodBtn, period === p && styles.periodBtnActive]}
              onPress={() => setPeriod(p)}
            >
              <Text style={[styles.periodBtnText, period === p && styles.periodBtnTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* KPI summary */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpiCard, { borderTopColor: '#52c41a' }]}>
            <Text style={styles.kpiLabel}>Doanh thu</Text>
            <Text style={[styles.kpiValue, { color: '#52c41a' }]}>{formatVNDCompact(stats.revenue)}</Text>
          </View>
          <View style={[styles.kpiCard, { borderTopColor: '#ff4d4f' }]}>
            <Text style={styles.kpiLabel}>Chi phí</Text>
            <Text style={[styles.kpiValue, { color: '#ff4d4f' }]}>{formatVNDCompact(stats.expense)}</Text>
          </View>
          <View style={[styles.kpiCard, { borderTopColor: profitColor }]}>
            <Text style={styles.kpiLabel}>Lợi nhuận</Text>
            <Text style={[styles.kpiValue, { color: profitColor }]}>{formatVNDCompact(stats.profit)}</Text>
          </View>
        </View>

        {/* Mini chart (last 7 days) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>7 ngày gần đây</Text>
          <View style={styles.chart}>
            {stats.chartData.map((d, i) => (
              <View key={i} style={styles.chartCol}>
                <MiniBar revenue={d.revenue} expense={d.expense} maxVal={stats.maxVal} />
                <Text style={styles.chartLabel}>{d.label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#52c41a' }]} />
              <Text style={styles.legendText}>Doanh thu</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#ff4d4f' }]} />
              <Text style={styles.legendText}>Chi phí</Text>
            </View>
          </View>
        </View>

        {/* Category breakdown */}
        {stats.categories.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Theo danh mục</Text>
            {stats.categories.map((cat) => {
              const maxCat = Math.max(...stats.categories.map((c) => c.total))
              const pct = maxCat > 0 ? cat.total / maxCat : 0
              return (
                <View key={cat.name} style={styles.catRow}>
                  <View style={styles.catInfo}>
                    <Text style={styles.catName} numberOfLines={1}>{cat.name}</Text>
                    <Text style={styles.catAmount}>{formatVNDCompact(cat.total)}</Text>
                  </View>
                  <View style={styles.catBar}>
                    <View style={[styles.catBarFill, { width: `${pct * 100}%` as any }]} />
                  </View>
                </View>
              )
            })}
          </View>
        )}

        {/* Share button */}
        <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
          <Text style={styles.shareBtnText}>📤 Chia sẻ báo cáo</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 40 },
  periodSelector: {
    flexDirection: 'row',
    backgroundColor: '#e8e8e8',
    borderRadius: 10,
    padding: 3,
    marginBottom: 16,
  },
  periodBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  periodBtnActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 1 },
  periodBtnText: { fontSize: 13, color: '#888', fontWeight: '500' },
  periodBtnTextActive: { color: '#1677ff', fontWeight: '700' },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    borderTopWidth: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  kpiLabel: { fontSize: 10, color: '#888', marginBottom: 4 },
  kpiValue: { fontSize: 14, fontWeight: '700' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#333', marginBottom: 16 },
  chart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8 },
  chartCol: { alignItems: 'center', gap: 4 },
  chartLabel: { fontSize: 10, color: '#999' },
  legend: { flexDirection: 'row', gap: 16, justifyContent: 'center', marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, color: '#666' },
  catRow: { marginBottom: 12 },
  catInfo: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  catName: { fontSize: 13, color: '#333', flex: 1 },
  catAmount: { fontSize: 12, color: '#666', fontWeight: '600' },
  catBar: { height: 6, backgroundColor: '#f0f0f0', borderRadius: 3, overflow: 'hidden' },
  catBarFill: { height: '100%', backgroundColor: '#1677ff', borderRadius: 3 },
  shareBtn: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1677ff',
  },
  shareBtnText: { color: '#1677ff', fontSize: 15, fontWeight: '600' },
})
