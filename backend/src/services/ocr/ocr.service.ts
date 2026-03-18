/**
 * OCR Service — Epic F (DEE-56)
 *
 * Extracts structured fields from receipt / invoice images.
 * Primary: Google Cloud Vision API
 * Fallback: Tesseract.js (in-process, no network)
 *
 * Returns: OcrResult with extracted vendor, date, amount, taxCode, confidence
 */

export interface OcrResult {
  rawText: string;
  vendor: string | null;
  date: Date | null;
  amount: number | null;
  taxCode: string | null;
  confidence: number; // 0-100
  needsManualReview: boolean;
}

// ---------------------------------------------------------------------------
// Text extraction helpers
// ---------------------------------------------------------------------------

/**
 * Extract Vietnamese tax code (MST): 10 or 13 digits, optionally hyphenated
 * e.g. "0123456789" or "0123456789-001"
 */
function extractTaxCode(text: string): string | null {
  const match = text.match(/\b(\d{10}(?:-\d{3})?)\b/);
  return match ? match[1] : null;
}

/**
 * Extract total amount from OCR text.
 * Looks for Vietnamese currency patterns: "Tổng cộng", "Thành tiền", "TOTAL", etc.
 * Handles VND formatting: 1.234.567 or 1,234,567
 */
function extractAmount(text: string): number | null {
  // Look for total-like keywords followed by a number
  const patterns = [
    /(?:tổng\s*(?:cộng|tiền)|thành\s*tiền|total|amount|số\s*tiền)[:\s]*([0-9][0-9,.]+)/gi,
    /([0-9]{1,3}(?:[.,][0-9]{3})+)\s*(?:vnđ|vnd|đồng|₫)/gi,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      const raw = match[1].replace(/[,.]/g, '');
      const val = parseInt(raw, 10);
      if (!isNaN(val) && val > 0) return val;
    }
  }
  return null;
}

/**
 * Extract date from OCR text.
 * Handles common Vietnamese date formats:
 *   - DD/MM/YYYY or DD-MM-YYYY
 *   - Ngày DD tháng MM năm YYYY
 */
function extractDate(text: string): Date | null {
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
  if (dmy) {
    const [, d, m, y] = dmy;
    const dt = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
    if (!isNaN(dt.getTime())) return dt;
  }

  // Ngày DD tháng MM năm YYYY
  const vn = text.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
  if (vn) {
    const [, d, m, y] = vn;
    const dt = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
    if (!isNaN(dt.getTime())) return dt;
  }

  return null;
}

/**
 * Extract vendor/seller name from OCR text.
 * Looks for "Cửa hàng:", "Tên đơn vị:", "Seller:", company name patterns.
 */
function extractVendor(text: string): string | null {
  const patterns = [
    /(?:cửa\s*hàng|tên\s*(?:đơn\s*vị|cty|công\s*ty)|seller|vendor|từ)[:\s]+([^\n\r,]{3,60})/gi,
    /(?:công\s*ty|cty\s*tnhh|cty\s*cp|doanh\s*nghiệp)\s+([^\n\r,]{3,60})/gi,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      return match[1].trim().replace(/\s+/g, ' ');
    }
  }
  return null;
}

/**
 * Compute confidence score based on how many fields were successfully extracted.
 * Full set (vendor + date + amount + taxCode) → 95
 * 3 fields → 75, 2 fields → 50, 1 field → 30, 0 → 10
 */
function computeConfidence(result: Omit<OcrResult, 'confidence' | 'needsManualReview'>): number {
  const fields = [result.vendor, result.date, result.amount, result.taxCode];
  const found = fields.filter(Boolean).length;
  const scores: Record<number, number> = { 4: 95, 3: 75, 2: 50, 1: 30, 0: 10 };
  return scores[found] ?? 10;
}

// ---------------------------------------------------------------------------
// Tesseract fallback (in-process, no external deps at runtime if not installed)
// ---------------------------------------------------------------------------

async function runTesseract(imageBuffer: Buffer): Promise<string> {
  try {
    // Dynamic import so that build doesn't fail if tesseract.js is absent
    // @ts-ignore – optional peer dependency, absence handled by catch block below
    const Tesseract = await import('tesseract.js');
    const worker = await Tesseract.createWorker('vie+eng');
    const { data } = await worker.recognize(imageBuffer);
    await worker.terminate();
    return data.text;
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// Google Vision adapter
// ---------------------------------------------------------------------------

async function runGoogleVision(imageBuffer: Buffer): Promise<string> {
  const apiKey = process.env.GOOGLE_VISION_API_KEY;
  if (!apiKey) throw new Error('GOOGLE_VISION_API_KEY not set');

  const base64 = imageBuffer.toString('base64');
  const body = {
    requests: [
      {
        image: { content: base64 },
        features: [{ type: 'TEXT_DETECTION', maxResults: 1 }],
      },
    ],
  };

  const resp = await fetch(
    `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  );

  if (!resp.ok) {
    throw new Error(`Google Vision API error: ${resp.status} ${resp.statusText}`);
  }

  const json = (await resp.json()) as {
    responses: Array<{ fullTextAnnotation?: { text: string }; error?: { message: string } }>;
  };

  const response = json.responses[0];
  if (response.error) throw new Error(`Vision API: ${response.error.message}`);
  return response.fullTextAnnotation?.text ?? '';
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function extractOcrData(imageBuffer: Buffer): Promise<OcrResult> {
  let rawText = '';

  // Try Google Vision first; fall back to Tesseract
  try {
    rawText = await runGoogleVision(imageBuffer);
  } catch {
    rawText = await runTesseract(imageBuffer);
  }

  const partialResult = {
    rawText,
    vendor: extractVendor(rawText),
    date: extractDate(rawText),
    amount: extractAmount(rawText),
    taxCode: extractTaxCode(rawText),
  };

  const confidence = computeConfidence(partialResult);

  return {
    ...partialResult,
    confidence,
    needsManualReview: confidence < 70,
  };
}

// Export helpers for unit testing
export { extractTaxCode, extractAmount, extractDate, extractVendor, computeConfidence };
