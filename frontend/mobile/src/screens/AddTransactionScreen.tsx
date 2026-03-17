import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import { useTransactionStore, REVENUE_CATEGORIES, EXPENSE_CATEGORIES } from '../shared/store/transactionStore'
import type { TransactionFormData, TransactionType } from '../shared/store/transactionStore'
import type { RootStackParamList } from '../navigation/AppNavigator'
import dayjs from 'dayjs'

type RouteProps = RouteProp<RootStackParamList, 'AddTransaction'>

const PAYMENT_METHODS = [
  { value: 'cash' as const, label: 'Tiền mặt' },
  { value: 'bank_transfer' as const, label: 'Chuyển khoản' },
  { value: 'card' as const, label: 'Thẻ' },
  { value: 'other' as const, label: 'Khác' },
]

export function AddTransactionScreen() {
  const navigation = useNavigation()
  const route = useRoute<RouteProps>()
  const prefill = route.params?.prefill

  const addTransaction = useTransactionStore((s) => s.addTransaction)

  const [type, setType] = useState<TransactionType>(prefill?.type ?? 'revenue')
  const [amount, setAmount] = useState(prefill?.amount ? String(prefill.amount) : '')
  const [description, setDescription] = useState(prefill?.description ?? '')
  const [category, setCategory] = useState(prefill?.category ?? '')
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'))
  const [reference, setReference] = useState(prefill?.reference ?? '')
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'card' | 'other'>('cash')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const categories = type === 'revenue' ? REVENUE_CATEGORIES : EXPENSE_CATEGORIES

  const validate = (): boolean => {
    const e: Record<string, string> = {}
    if (!amount || isNaN(Number(amount.replace(/,/g, '')))) e.amount = 'Vui lòng nhập số tiền hợp lệ'
    if (Number(amount.replace(/,/g, '')) <= 0) e.amount = 'Số tiền phải lớn hơn 0'
    if (!description.trim()) e.description = 'Vui lòng nhập mô tả'
    if (!category) e.category = 'Vui lòng chọn danh mục'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSubmit = () => {
    if (!validate()) return

    const data: TransactionFormData = {
      type,
      amount: Number(amount.replace(/,/g, '')),
      description: description.trim(),
      category,
      date,
      reference: reference.trim() || undefined,
      paymentMethod,
    }

    addTransaction(data)
    Alert.alert('Thành công', 'Giao dịch đã được lưu thành công!', [
      { text: 'OK', onPress: () => navigation.goBack() },
    ])
  }

  const formatAmountInput = (text: string) => {
    const digits = text.replace(/[^0-9]/g, '')
    const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    setAmount(formatted)
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

          {/* Transaction type toggle */}
          <View style={styles.typeToggle}>
            {(['revenue', 'expense'] as TransactionType[]).map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.typeBtn, type === t && (t === 'revenue' ? styles.typeBtnRevenue : styles.typeBtnExpense)]}
                onPress={() => { setType(t); setCategory('') }}
              >
                <Text style={[styles.typeBtnText, type === t && styles.typeBtnTextActive]}>
                  {t === 'revenue' ? '💰 Thu' : '💸 Chi'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Amount */}
          <View style={styles.field}>
            <Text style={styles.label}>Số tiền (VND) *</Text>
            <View style={[styles.inputRow, errors.amount && styles.inputError]}>
              <Text style={styles.inputPrefix}>₫</Text>
              <TextInput
                style={styles.input}
                value={amount}
                onChangeText={formatAmountInput}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor="#ccc"
              />
            </View>
            {errors.amount && <Text style={styles.errorText}>{errors.amount}</Text>}
          </View>

          {/* Description */}
          <View style={styles.field}>
            <Text style={styles.label}>Mô tả *</Text>
            <TextInput
              style={[styles.textInput, errors.description && styles.inputError]}
              value={description}
              onChangeText={setDescription}
              placeholder="Nhập mô tả giao dịch..."
              placeholderTextColor="#ccc"
              multiline
              numberOfLines={2}
            />
            {errors.description && <Text style={styles.errorText}>{errors.description}</Text>}
          </View>

          {/* Category */}
          <View style={styles.field}>
            <Text style={styles.label}>Danh mục *</Text>
            <View style={styles.categoryGrid}>
              {categories.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.categoryChip, category === cat && styles.categoryChipActive]}
                  onPress={() => setCategory(cat)}
                >
                  <Text style={[styles.categoryChipText, category === cat && styles.categoryChipTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {errors.category && <Text style={styles.errorText}>{errors.category}</Text>}
          </View>

          {/* Payment method */}
          <View style={styles.field}>
            <Text style={styles.label}>Phương thức thanh toán</Text>
            <View style={styles.categoryGrid}>
              {PAYMENT_METHODS.map((pm) => (
                <TouchableOpacity
                  key={pm.value}
                  style={[styles.categoryChip, paymentMethod === pm.value && styles.categoryChipActive]}
                  onPress={() => setPaymentMethod(pm.value)}
                >
                  <Text style={[styles.categoryChipText, paymentMethod === pm.value && styles.categoryChipTextActive]}>
                    {pm.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Date */}
          <View style={styles.field}>
            <Text style={styles.label}>Ngày</Text>
            <TextInput
              style={styles.textInput}
              value={date}
              onChangeText={setDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#ccc"
            />
          </View>

          {/* Reference */}
          <View style={styles.field}>
            <Text style={styles.label}>Số tham chiếu</Text>
            <TextInput
              style={styles.textInput}
              value={reference}
              onChangeText={setReference}
              placeholder="Số hóa đơn, PO, HD..."
              placeholderTextColor="#ccc"
            />
          </View>

          {/* Submit */}
          <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit}>
            <Text style={styles.submitBtnText}>Lưu giao dịch</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 40 },
  typeToggle: {
    flexDirection: 'row',
    backgroundColor: '#e8e8e8',
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  typeBtnRevenue: { backgroundColor: '#52c41a' },
  typeBtnExpense: { backgroundColor: '#ff4d4f' },
  typeBtnText: { fontSize: 14, fontWeight: '600', color: '#666' },
  typeBtnTextActive: { color: '#fff' },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '600', color: '#555', marginBottom: 6 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
    paddingHorizontal: 12,
  },
  inputPrefix: { fontSize: 16, color: '#999', marginRight: 6 },
  input: { flex: 1, height: 46, fontSize: 16, color: '#333' },
  textInput: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#333',
    minHeight: 46,
  },
  inputError: { borderColor: '#ff4d4f' },
  errorText: { color: '#ff4d4f', fontSize: 12, marginTop: 4 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  categoryChipActive: { backgroundColor: '#1677ff', borderColor: '#1677ff' },
  categoryChipText: { fontSize: 12, color: '#555' },
  categoryChipTextActive: { color: '#fff' },
  submitBtn: {
    backgroundColor: '#1677ff',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
})
