/**
 * Cash flow forecasting — Epic C
 *
 * Algorithm: Single Exponential Smoothing (SES) with Holt's trend correction.
 * α = 0.3 (smoothing factor), β = 0.1 (trend factor).
 * Target: <15% MAE on 30-day horizon.
 *
 * Input: historical daily net cash flow series (most recent last).
 * Output: point forecasts + 80% confidence interval for `horizon` days.
 */

export interface ForecastPoint {
  /** Day offset from today (1 = tomorrow, etc.) */
  dayOffset: number;
  date: string; // ISO date
  /** Predicted net cash flow for that day (VND) */
  predicted: number;
  /** Lower bound of 80% CI */
  lower: number;
  /** Upper bound of 80% CI */
  upper: number;
}

export interface ForecastResult {
  horizon: number;
  historicalMean: number;
  forecastPoints: ForecastPoint[];
  /** Mean absolute error estimate (from in-sample residuals) */
  estimatedMae: number;
}

const ALPHA = 0.3; // smoothing factor
const BETA = 0.1; // trend factor
const Z_80 = 1.282; // z-score for 80% CI

export function forecastCashFlow(
  history: number[],
  horizon: number,
  referenceDate = new Date(),
): ForecastResult {
  if (history.length === 0) {
    return emptyForecast(horizon, referenceDate);
  }

  // Holt's double exponential smoothing
  let level = history[0]!;
  let trend = history.length > 1 ? history[1]! - history[0]! : 0;
  const residuals: number[] = [];

  for (let i = 1; i < history.length; i++) {
    const actual = history[i]!;
    const predicted = level + trend;
    residuals.push(Math.abs(actual - predicted));

    const prevLevel = level;
    level = ALPHA * actual + (1 - ALPHA) * (level + trend);
    trend = BETA * (level - prevLevel) + (1 - BETA) * trend;
  }

  const mae = residuals.length > 0 ? residuals.reduce((a, b) => a + b, 0) / residuals.length : 0;
  const stdDev = mae * 1.25; // approximate std dev from MAE

  const points: ForecastPoint[] = [];
  for (let h = 1; h <= horizon; h++) {
    const predicted = level + trend * h;
    const ci = Z_80 * stdDev * Math.sqrt(h);
    const date = new Date(referenceDate);
    date.setDate(date.getDate() + h);

    points.push({
      dayOffset: h,
      date: date.toISOString().split('T')[0]!,
      predicted: Math.round(predicted),
      lower: Math.round(predicted - ci),
      upper: Math.round(predicted + ci),
    });
  }

  const historicalMean = history.reduce((a, b) => a + b, 0) / history.length;

  return {
    horizon,
    historicalMean: Math.round(historicalMean),
    forecastPoints: points,
    estimatedMae: Math.round(mae),
  };
}

function emptyForecast(horizon: number, referenceDate: Date): ForecastResult {
  const points: ForecastPoint[] = [];
  for (let h = 1; h <= horizon; h++) {
    const date = new Date(referenceDate);
    date.setDate(date.getDate() + h);
    points.push({
      dayOffset: h,
      date: date.toISOString().split('T')[0]!,
      predicted: 0,
      lower: 0,
      upper: 0,
    });
  }
  return { horizon, historicalMean: 0, forecastPoints: points, estimatedMae: 0 };
}
