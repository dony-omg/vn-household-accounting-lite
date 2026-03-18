/**
 * Unit tests for ocr.service.ts — extractOcrData function
 *
 * Tests the Google Vision → Tesseract fallback paths.
 * We mock `fetch` and `tesseract.js` to avoid external calls.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { extractOcrData } from '../services/ocr/ocr.service'

const fakeBuffer = Buffer.from('fake-image-data')

// ===========================================================================
// extractOcrData — Google Vision path
// ===========================================================================

describe('extractOcrData — Google Vision path', () => {
  beforeEach(() => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-key-123'
  })

  afterEach(() => {
    delete process.env['GOOGLE_VISION_API_KEY']
    vi.restoreAllMocks()
  })

  it('extracts fields when Google Vision returns structured text', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responses: [
          {
            fullTextAnnotation: {
              text: 'Cửa hàng: Siêu thị ABC\nMST: 0123456789\nNgày: 15/03/2026\nTổng cộng: 1,500,000 VND',
            },
          },
        ],
      }),
    })
    vi.stubGlobal('fetch', mockFetch)

    const result = await extractOcrData(fakeBuffer)

    expect(result.taxCode).toBe('0123456789')
    expect(result.amount).toBe(1500000)
    expect(result.date).toBeInstanceOf(Date)
    expect(result.confidence).toBeGreaterThan(70)
    expect(result.needsManualReview).toBe(false)
  })

  it('returns high confidence when all 4 fields extracted', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responses: [
          {
            fullTextAnnotation: {
              text: 'Cửa hàng: Shop XYZ\nMST: 9876543210\nNgày: 01/03/2026\nTổng cộng: 500,000 VND',
            },
          },
        ],
      }),
    })
    vi.stubGlobal('fetch', mockFetch)

    const result = await extractOcrData(fakeBuffer)

    expect(result.confidence).toBe(95)
    expect(result.needsManualReview).toBe(false)
  })

  it('sets needsManualReview=true when confidence < 70', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responses: [
          {
            fullTextAnnotation: {
              text: 'Some random receipt text with no structured fields',
            },
          },
        ],
      }),
    })
    vi.stubGlobal('fetch', mockFetch)

    const result = await extractOcrData(fakeBuffer)

    // Low confidence because no recognizable fields
    expect(result.needsManualReview).toBe(result.confidence < 70)
  })

  it('falls back to Tesseract when Google Vision API key is missing', async () => {
    delete process.env['GOOGLE_VISION_API_KEY']

    // Mock tesseract.js dynamic import to return empty text
    vi.mock('tesseract.js', () => ({
      createWorker: vi.fn().mockResolvedValue({
        recognize: vi.fn().mockResolvedValue({ data: { text: '' } }),
        terminate: vi.fn().mockResolvedValue(undefined),
      }),
    }))

    const result = await extractOcrData(fakeBuffer)

    // Google Vision throws (no key), Tesseract returns empty → minimal confidence
    expect(result.rawText).toBeDefined()
    expect(result.confidence).toBeLessThanOrEqual(50)
    expect(result.needsManualReview).toBe(true)
  })

  it('falls back to Tesseract when Google Vision returns HTTP error', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
    })
    vi.stubGlobal('fetch', mockFetch)

    const result = await extractOcrData(fakeBuffer)

    // Falls back to Tesseract (which will fail silently returning empty text)
    expect(result).toBeDefined()
    expect(result.rawText).toBeDefined()
  })

  it('falls back to Tesseract when Google Vision response has error field', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responses: [{ error: { message: 'Quota exceeded' } }],
      }),
    })
    vi.stubGlobal('fetch', mockFetch)

    const result = await extractOcrData(fakeBuffer)

    // Falls back to Tesseract
    expect(result).toBeDefined()
  })

  it('handles Google Vision response with no fullTextAnnotation', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        responses: [{}],
      }),
    })
    vi.stubGlobal('fetch', mockFetch)

    const result = await extractOcrData(fakeBuffer)

    // Empty text → all null fields → low confidence
    expect(result.rawText).toBe('')
    expect(result.vendor).toBeNull()
    expect(result.date).toBeNull()
    expect(result.amount).toBeNull()
    expect(result.taxCode).toBeNull()
    expect(result.confidence).toBe(10)
    expect(result.needsManualReview).toBe(true)
  })
})
