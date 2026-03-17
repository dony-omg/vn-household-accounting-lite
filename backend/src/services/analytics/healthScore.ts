/**
 * Business health score — Epic C
 *
 * Composite score 0–100 from three components:
 *   - Liquidity ratio (33pts): current revenue / current expenses
 *   - Profit margin (33pts): net income / revenue %
 *   - Growth rate (34pts): current period vs prior period revenue
 */

export interface HealthScoreInput {
  currentRevenue: number;
  currentExpenses: number;
  priorRevenue: number;
  priorExpenses: number;
}

export interface HealthScoreResult {
  score: number; // 0-100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  components: {
    liquidity: { value: number; score: number; label: string };
    margin: { value: number; score: number; label: string };
    growth: { value: number; score: number; label: string };
  };
}

export function computeHealthScore(input: HealthScoreInput): HealthScoreResult {
  const { currentRevenue, currentExpenses, priorRevenue } = input;

  // Liquidity: revenue / expenses ratio (ideal ≥ 1.5 = full 33pts)
  const liquidityRatio = currentExpenses > 0 ? currentRevenue / currentExpenses : 0;
  const liquidityScore = Math.min(33, Math.round((Math.min(liquidityRatio, 2) / 2) * 33));

  // Margin: net income / revenue % (ideal ≥ 20% = full 33pts)
  const margin =
    currentRevenue > 0
      ? ((currentRevenue - currentExpenses) / currentRevenue) * 100
      : 0;
  const marginScore = Math.min(33, Math.max(0, Math.round((margin / 20) * 33)));

  // Growth: current vs prior period revenue % (ideal ≥ 10% growth = full 34pts)
  const growthRate =
    priorRevenue > 0 ? ((currentRevenue - priorRevenue) / priorRevenue) * 100 : 0;
  const growthScore = Math.min(34, Math.max(0, Math.round(((growthRate + 10) / 20) * 34)));

  const score = Math.min(100, liquidityScore + marginScore + growthScore);

  return {
    score,
    grade: scoreToGrade(score),
    components: {
      liquidity: {
        value: Math.round(liquidityRatio * 100) / 100,
        score: liquidityScore,
        label: `Revenue/Expense ratio: ${liquidityRatio.toFixed(2)}`,
      },
      margin: {
        value: Math.round(margin * 100) / 100,
        score: marginScore,
        label: `Profit margin: ${margin.toFixed(1)}%`,
      },
      growth: {
        value: Math.round(growthRate * 100) / 100,
        score: growthScore,
        label: `Revenue growth: ${growthRate.toFixed(1)}%`,
      },
    },
  };
}

function scoreToGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 80) return 'A';
  if (score >= 65) return 'B';
  if (score >= 50) return 'C';
  if (score >= 35) return 'D';
  return 'F';
}
