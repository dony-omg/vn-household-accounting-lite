/**
 * ReceiptScannerScreen
 * ---------------------
 * Allows the user to capture a receipt photo using the camera or pick from
 * the gallery. A simulated OCR call pre-fills the AddTransaction form with
 * extracted data highlighted in the UI.
 *
 * On a real device this screen:
 *  - Requests camera/media-library permissions via expo-camera / expo-image-picker
 *  - Uploads the image to a backend OCR endpoint (e.g. Google Vision / AWS Textract)
 *  - Receives JSON with amount, date, vendor, and confidence scores
 *  - Navigates to AddTransaction with pre-filled params and low-confidence warnings
 */

import React, { useState, useRef } from 'react'
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import * as ImagePicker from 'expo-image-picker'
import { formatVND } from '../utils/currency'
import type { RootStackParamList } from '../navigation/AppNavigator'

type Nav = NativeStackNavigationProp<RootStackParamList>

interface OcrResult {
  amount: number
  amountConfidence: number  // 0–100
  description: string
  descriptionConfidence: number
  category: string
  date: string
  reference: string
  vendor: string
}

// ---------------------------------------------------------------------------
// Simulated OCR (replace with real backend call)
// ---------------------------------------------------------------------------
async function performOcr(imageUri: string): Promise<OcrResult> {
  // In production: upload imageUri to backend, await JSON response
  await new Promise((r) => setTimeout(r, 2200))
  return {
    amount: 285_000,
    amountConfidence: 94,
    description: 'Hóa đơn siêu thị ABC',
    descriptionConfidence: 88,
    category: 'Mua hàng hóa',
    date: new Date().toISOString().split('T')[0],
    reference: 'HD-' + String(Math.floor(Math.random() * 9000 + 1000)),
    vendor: 'Siêu thị ABC',
  }
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------
export function ReceiptScannerScreen() {
  const navigation = useNavigation<Nav>()
  const [imageUri, setImageUri] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null)

  const requestAndPickImage = async (source: 'camera' | 'gallery') => {
    let result: ImagePicker.ImagePickerResult

    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('Quyền bị từ chối', 'Cần quyền truy cập camera để chụp ảnh hóa đơn.')
        return
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
        allowsEditing: true,
        aspect: [3, 4],
      })
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('Quyền bị từ chối', 'Cần quyền truy cập thư viện ảnh.')
        return
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
        allowsEditing: true,
        aspect: [3, 4],
      })
    }

    if (result.canceled || !result.assets[0]) return
    const uri = result.assets[0].uri
    setImageUri(uri)
    setOcrResult(null)

    // Run OCR
    setScanning(true)
    try {
      const ocr = await performOcr(uri)
      setOcrResult(ocr)
    } catch {
      Alert.alert('Lỗi', 'Không thể nhận diện hóa đơn. Vui lòng thử lại.')
    } finally {
      setScanning(false)
    }
  }

  const handleConfirm = () => {
    if (!ocrResult) return
    navigation.navigate('AddTransaction', {
      prefill: {
        type: 'expense',
        amount: ocrResult.amount,
        description: ocrResult.description,
        category: ocrResult.category,
        date: ocrResult.date,
        reference: ocrResult.reference,
      },
    })
  }

  const lowConfidence = (conf: number) => conf < 80

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Action buttons */}
        {!imageUri && (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderIcon}>📷</Text>
            <Text style={styles.placeholderText}>Chụp ảnh hoặc chọn hóa đơn từ thư viện</Text>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.actionBtnPrimary]}
                onPress={() => requestAndPickImage('camera')}
              >
                <Text style={styles.actionBtnPrimaryText}>📸 Chụp ảnh</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => requestAndPickImage('gallery')}
              >
                <Text style={styles.actionBtnText}>🖼️ Thư viện</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Image preview */}
        {imageUri && (
          <View style={styles.imageContainer}>
            <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
            <TouchableOpacity
              style={styles.retakeBtn}
              onPress={() => { setImageUri(null); setOcrResult(null) }}
            >
              <Text style={styles.retakeBtnText}>Chụp lại</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Scanning indicator */}
        {scanning && (
          <View style={styles.scanningContainer}>
            <ActivityIndicator size="large" color="#1677ff" />
            <Text style={styles.scanningText}>Đang nhận diện hóa đơn...</Text>
            <Text style={styles.scanningSubtext}>Vui lòng đợi trong giây lát</Text>
          </View>
        )}

        {/* OCR Results */}
        {ocrResult && !scanning && (
          <View style={styles.resultsCard}>
            <Text style={styles.resultsTitle}>Kết quả nhận diện</Text>

            <OcrField
              label="Số tiền"
              value={formatVND(ocrResult.amount)}
              confidence={ocrResult.amountConfidence}
            />
            <OcrField
              label="Mô tả"
              value={ocrResult.description}
              confidence={ocrResult.descriptionConfidence}
            />
            <OcrField label="Danh mục" value={ocrResult.category} confidence={100} />
            <OcrField label="Ngày" value={ocrResult.date} confidence={95} />
            <OcrField label="Số hóa đơn" value={ocrResult.reference} confidence={90} />

            {(lowConfidence(ocrResult.amountConfidence) || lowConfidence(ocrResult.descriptionConfidence)) && (
              <View style={styles.warningBanner}>
                <Text style={styles.warningText}>
                  ⚠️ Một số trường có độ chính xác thấp. Vui lòng kiểm tra lại trước khi lưu.
                </Text>
              </View>
            )}

            <View style={styles.resultsActions}>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
                <Text style={styles.confirmBtnText}>✓ Xác nhận & Lưu</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={() => requestAndPickImage('camera')}
              >
                <Text style={styles.retryBtnText}>Chụp lại</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function OcrField({ label, value, confidence }: { label: string; value: string; confidence: number }) {
  const low = confidence < 80
  return (
    <View style={[styles.ocrField, low && styles.ocrFieldLow]}>
      <View style={styles.ocrFieldHeader}>
        <Text style={styles.ocrFieldLabel}>{label}</Text>
        <View style={[styles.confBadge, { backgroundColor: confidence >= 90 ? '#f6ffed' : confidence >= 80 ? '#fffbe6' : '#fff2e8' }]}>
          <Text style={[styles.confText, { color: confidence >= 90 ? '#52c41a' : confidence >= 80 ? '#faad14' : '#ff7a00' }]}>
            {confidence}%
          </Text>
        </View>
      </View>
      <Text style={styles.ocrFieldValue}>{value}</Text>
      {low && <Text style={styles.lowConfText}>Vui lòng kiểm tra lại</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 40 },
  placeholder: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 40,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#e0e0e0',
    borderStyle: 'dashed',
  },
  placeholderIcon: { fontSize: 48, marginBottom: 12 },
  placeholderText: { fontSize: 14, color: '#888', textAlign: 'center', marginBottom: 24 },
  actionRow: { flexDirection: 'row', gap: 12 },
  actionBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  actionBtnPrimary: {
    backgroundColor: '#1677ff',
    borderColor: '#1677ff',
  },
  actionBtnPrimaryText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  actionBtnText: { color: '#555', fontWeight: '500', fontSize: 14 },
  imageContainer: { position: 'relative', borderRadius: 12, overflow: 'hidden', marginBottom: 16 },
  image: { width: '100%', height: 280, backgroundColor: '#000' },
  retakeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  retakeBtnText: { color: '#fff', fontSize: 12 },
  scanningContainer: { alignItems: 'center', paddingVertical: 40 },
  scanningText: { fontSize: 16, fontWeight: '600', color: '#333', marginTop: 16 },
  scanningSubtext: { fontSize: 13, color: '#999', marginTop: 4 },
  resultsCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  resultsTitle: { fontSize: 16, fontWeight: '700', color: '#333', marginBottom: 16 },
  ocrField: {
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#52c41a',
  },
  ocrFieldLow: { borderLeftColor: '#faad14', backgroundColor: '#fffbe6' },
  ocrFieldHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  ocrFieldLabel: { fontSize: 11, color: '#888', fontWeight: '600', textTransform: 'uppercase' },
  confBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  confText: { fontSize: 11, fontWeight: '700' },
  ocrFieldValue: { fontSize: 14, color: '#333', fontWeight: '500' },
  lowConfText: { fontSize: 11, color: '#faad14', marginTop: 4 },
  warningBanner: {
    backgroundColor: '#fff7e6',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#faad14',
  },
  warningText: { fontSize: 13, color: '#ad6800' },
  resultsActions: { gap: 10 },
  confirmBtn: {
    backgroundColor: '#1677ff',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  confirmBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  retryBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  retryBtnText: { color: '#555', fontSize: 14 },
})
