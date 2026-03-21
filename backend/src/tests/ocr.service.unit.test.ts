/**
 * ocr.service.unit.test.ts
 *
 * Unit tests for the OCR service's extractOcrData function
 * and its internal helpers (runGoogleVision / runTesseract paths).
 *
 * This file does NOT mock the ocr.service module itself so that coverage
 * instruments the real implementation (lines 119-191).
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { extractOcrData } from '../services/ocr/ocr.service';

// ---------------------------------------------------------------------------
// Helper to create a minimal Buffer
// ---------------------------------------------------------------------------
const fakeImage = Buffer.from('fake-image-data');

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env['GOOGLE_VISION_API_KEY'];
});

// ===========================================================================
// extractOcrData — Google Vision path (lines 140-165)
// ===========================================================================

describe('extractOcrData — Google Vision path', () => {
  it('extracts all fields from Google Vision text response', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    const visionText =
      'Cửa hàng: Siêu thị ABC\n' +
      'MST: 0123456789\n' +
      'Ngày: 15/03/2026\n' +
      'Tổng cộng: 500000';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          responses: [{ fullTextAnnotation: { text: visionText } }],
        }),
      }),
    );

    const result = await extractOcrData(fakeImage);

    expect(result.rawText).toContain('Siêu thị ABC');
    expect(result.vendor).toBeTruthy();
    expect(result.taxCode).toBe('0123456789');
    expect(result.date).toBeInstanceOf(Date);
    expect(result.amount).toBe(500000);
    expect(result.confidence).toBe(95); // all 4 fields found
    expect(result.needsManualReview).toBe(false);
  });

  it('returns needsManualReview=true when only one field is extracted', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          responses: [{ fullTextAnnotation: { text: 'MST: 0987654321' } }],
        }),
      }),
    );

    const result = await extractOcrData(fakeImage);

    expect(result.taxCode).toBe('0987654321');
    expect(result.vendor).toBeNull();
    expect(result.date).toBeNull();
    expect(result.amount).toBeNull();
    expect(result.confidence).toBe(30);
    expect(result.needsManualReview).toBe(true);
  });

  it('handles Vision API HTTP error and falls back to Tesseract', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    // Vision fails with non-ok response
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
      }),
    );

    // Tesseract.js is not installed in test env, so runTesseract returns ''
    // Result should have empty text but not throw
    const result = await extractOcrData(fakeImage);

    expect(result.rawText).toBe('');
    expect(result.vendor).toBeNull();
    expect(result.confidence).toBe(10);
    expect(result.needsManualReview).toBe(true);
  });

  it('handles Vision API application-level error and falls back', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          responses: [{ error: { message: 'RESOURCE_EXHAUSTED' } }],
        }),
      }),
    );

    const result = await extractOcrData(fakeImage);

    expect(result.rawText).toBe('');
    expect(result.confidence).toBe(10);
    expect(result.needsManualReview).toBe(true);
  });

  it('handles Vision API returning no fullTextAnnotation', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          responses: [{}],
        }),
      }),
    );

    const result = await extractOcrData(fakeImage);
    expect(result.rawText).toBe('');
  });
});

// ===========================================================================
// extractOcrData — Tesseract fallback path (lines 119-138)
// ===========================================================================

describe('extractOcrData — Tesseract fallback path', () => {
  it('uses Tesseract when GOOGLE_VISION_API_KEY is not set', async () => {
    // No API key → runGoogleVision throws → runTesseract called
    delete process.env['GOOGLE_VISION_API_KEY'];

    // Tesseract.js not installed → returns '' — verify no crash
    const result = await extractOcrData(fakeImage);

    expect(result).toHaveProperty('rawText');
    expect(result).toHaveProperty('confidence');
    expect(result).toHaveProperty('needsManualReview');
  });

  it('falls back to empty string when both Vision and Tesseract fail', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network error')));

    // Tesseract.js not installed, returns '' — should not throw
    const result = await extractOcrData(fakeImage);

    expect(result.rawText).toBe('');
    expect(result.confidence).toBe(10);
  });
});

// ===========================================================================
// extractOcrData — field extraction integration
// ===========================================================================

describe('extractOcrData — field extraction integration', () => {
  it('extracts Vietnamese date format (ngày/tháng/năm)', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          responses: [
            {
              fullTextAnnotation: {
                text: 'ngày 01 tháng 03 năm 2026\nThành tiền: 1.234.567 VNĐ',
              },
            },
          ],
        }),
      }),
    );

    const result = await extractOcrData(fakeImage);

    expect(result.date).toBeInstanceOf(Date);
    expect(result.date?.getFullYear()).toBe(2026);
    expect(result.date?.getMonth()).toBe(2); // March = 2
    expect(result.amount).toBe(1234567);
  });

  it('returns confidence=50 when exactly 2 fields found', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          responses: [
            {
              fullTextAnnotation: {
                text: 'MST: 0123456789\n15/03/2026',
              },
            },
          ],
        }),
      }),
    );

    const result = await extractOcrData(fakeImage);

    expect(result.taxCode).toBe('0123456789');
    expect(result.date).toBeInstanceOf(Date);
    expect(result.confidence).toBe(50);
    expect(result.needsManualReview).toBe(true); // 50 < 70
  });

  it('sets needsManualReview=false when confidence >= 70 (3 fields)', async () => {
    process.env['GOOGLE_VISION_API_KEY'] = 'test-api-key';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          responses: [
            {
              fullTextAnnotation: {
                text: 'Cửa hàng: Tạp hóa Lan\nMST: 0123456789\nTổng cộng: 100000',
              },
            },
          ],
        }),
      }),
    );

    const result = await extractOcrData(fakeImage);

    expect(result.confidence).toBe(75);
    expect(result.needsManualReview).toBe(false); // 75 >= 70
  });
});
