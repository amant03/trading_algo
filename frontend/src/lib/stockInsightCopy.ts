import { fmt } from '../format';

/**
 * Customer-facing Stock Insights framing (CONTEXT.md):
 * observations of Strengths, Watch-outs and Model checks — never buy/sell
 * recommendations, trade timing instructions or an "AI verdict".
 */

export type StanceTone = 'positive' | 'caution' | 'mixed' | 'neutral';

export interface EvidenceStance {
  label: string;
  tone: StanceTone;
  why: string;
}

export interface EvidenceStanceInput {
  /** Normalised technical score in [-1, 1]; null when technical coverage is missing. */
  technical: number | null;
  /** Normalised fundamental / target-gap score in [-1, 1]; null when missing. */
  fundamental: number | null;
  companyName?: string;
}

export const STOCK_INSIGHTS_FRAMING =
  'Based on current fundamentals, valuation and price checks. For education, not a recommendation to trade.';

export function evidenceStanceOf({ technical, fundamental, companyName }: EvidenceStanceInput): EvidenceStance {
  const t = typeof technical === 'number' && Number.isFinite(technical) ? technical : null;
  const a = typeof fundamental === 'number' && Number.isFinite(fundamental) ? fundamental : null;
  const name = companyName?.trim() || 'this company';

  if (t == null && a == null) {
    return {
      label: 'Not enough evidence yet',
      tone: 'neutral',
      why: `Price history and published company checks are not both on file for ${name} yet, so the model checks are incomplete.`,
    };
  }

  if (t != null && a != null) {
    const combined = t * 0.45 + a * 0.55;
    if (combined >= 0.4) {
      return {
        label: 'Evidence leans favourable',
        tone: 'positive',
        why: 'Price trend and business valuation checks both read positive on current data. Individual model assumptions are listed below.',
      };
    }
    if (combined <= -0.4) {
      return {
        label: 'Evidence leans weak',
        tone: 'caution',
        why: 'Price trend and business valuation checks both read weak on current data. The watch-outs below come from the same underlying checks.',
      };
    }
    if (t >= 0.2 && a >= 0.2) {
      return {
        label: 'Checks are moderately favourable',
        tone: 'positive',
        why: 'Both the price and business checks sit above neutral, though the combined read is not strong. Valuation and earnings detail are on the Fundamentals tab.',
      };
    }
    if (t <= -0.2 && a <= -0.2) {
      return {
        label: 'Several checks need caution',
        tone: 'caution',
        why: 'Both price indicators and business checks read below neutral. The watch-outs below group the main risk flags on file.',
      };
    }
    return {
      label: 'Evidence is mixed',
      tone: 'mixed',
      why: 'Price checks and fundamental checks point in different directions, so neither horizon confirms the other.',
    };
  }

  if (t != null) {
    if (t >= 0.45) {
      return {
        label: 'Price checks are favourable',
        tone: 'positive',
        why: 'Technical indicators read positive on recent prices, but there is no published fundamental score to compare them with.',
      };
    }
    if (t <= -0.45) {
      return {
        label: 'Price checks are weak',
        tone: 'caution',
        why: 'Technical indicators read negative on recent prices, and no published fundamental score is on file for comparison.',
      };
    }
    return {
      label: 'Price checks are mixed',
      tone: 'mixed',
      why: 'Technical indicators are evenly split, and no published fundamental score is available yet.',
    };
  }

  if (a != null) {
    if (a >= 0.45) {
      return {
        label: 'Business checks are favourable',
        tone: 'positive',
        why: 'Business quality and valuation checks read positive, but price history is not sufficient for a technical read.',
      };
    }
    if (a <= -0.45) {
      return {
        label: 'Business checks are weak',
        tone: 'caution',
        why: 'Business quality and valuation checks read weak on current figures, and no technical read is available yet.',
      };
    }
    return {
      label: 'Business checks are mixed',
      tone: 'mixed',
      why: 'Business and valuation checks sit near neutral, and recent price history is not sufficient for a technical read.',
    };
  }

  return {
    label: 'Not enough evidence yet',
    tone: 'neutral',
    why: `The checks needed to summarise ${name} are not available yet.`,
  };
}

export interface PatternLevelInput {
  pattern: string;
  direction: string;
  confidence: number;
  /** Pattern breakout/breakdown trigger price from the scan. */
  trigger: number;
  /** Pattern measured-move target from the scan. */
  target: number;
  /** Price at which the chart pattern geometry is no longer valid. */
  stop: number;
}

/** Descriptive pattern geometry from the nightly scan — no entry/stop advice. */
export function patternLevelObservation(input: PatternLevelInput): string {
  const dir = input.direction === 'bullish' ? 'bullish' : input.direction === 'bearish' ? 'bearish' : input.direction;
  return `Chart pattern: ${input.pattern} (${dir} geometry, ${input.confidence}% match). Trigger level ${fmt(input.trigger)}, measured target ${fmt(input.target)}, invalidation level ${fmt(input.stop)}.`;
}

/** Indicator vote counts explicitly attributed to technical indicator outputs. */
export function indicatorVoteSummary(votes: { buy: number; neutral: number; sell: number }): string {
  return `${votes.buy} buy · ${votes.neutral} neutral · ${votes.sell} sell indicator signals`;
}
