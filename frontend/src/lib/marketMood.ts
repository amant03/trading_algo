// One plain-language market mood for the Insights page.
//
// The read is deliberately small and explainable: price action, breadth and
// news tone. Fund flows, global context and sector detail stay in the
// disclosures below — they are evidence, not the headline. Missing inputs are
// dropped and the remaining weights are renormalised, so a missing quote never
// silently reads as neutral.

export type MarketMood =
  | 'positive'
  | 'leaning-positive'
  | 'mixed'
  | 'leaning-cautious'
  | 'cautious'
  | 'unknown';

export type MoodFactorKey = 'index' | 'breadth' | 'news';

export interface MarketMoodInput {
  indexChangePct: number | null;
  advancers: number;
  decliners: number;
  newsPositive: number;
  newsNegative: number;
  newsNeutral?: number;
}

export interface MoodFactor {
  key: MoodFactorKey;
  label: string;
  detail: string;
  /** 0–100, or null when the input is missing. */
  score: number | null;
  /** Relative weight before missing inputs are dropped. */
  weight: number;
}

export interface MarketMoodResult {
  mood: MarketMood;
  label: string;
  headline: string;
  /** Weighted 0–100 mood, or null when nothing usable has arrived. */
  score: number | null;
  factors: MoodFactor[];
  /** Share of the original weight that had usable inputs, 0–1. */
  weightUsed: number;
}

export const MOOD_WEIGHTS: Record<MoodFactorKey, number> = {
  index: 0.35,
  breadth: 0.45,
  news: 0.2,
};

const LABEL: Record<MarketMood, string> = {
  positive: 'Positive',
  'leaning-positive': 'Leaning positive',
  mixed: 'Mixed',
  'leaning-cautious': 'Leaning cautious',
  cautious: 'Cautious',
  unknown: 'Waiting for data',
};

const HEADLINE: Record<MarketMood, string> = {
  positive: 'Markets are having a good day',
  'leaning-positive': 'Markets are leaning positive',
  mixed: 'Markets are mixed today',
  'leaning-cautious': 'Markets are leaning weak',
  cautious: 'Markets are having a tough day',
  unknown: 'Reading today’s market',
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** ±0.9% maps to roughly ±35 points, so ordinary days stay away from 0/100. */
export function indexScore(changePct: number | null | undefined): number | null {
  if (changePct == null || !Number.isFinite(changePct)) return null;
  return clamp(50 + 50 * Math.tanh(changePct / 0.9), 0, 100);
}

/** Share of directional names that are advancing. */
export function breadthScore(advancers: number, decliners: number): number | null {
  const total = Math.max(0, advancers) + Math.max(0, decliners);
  if (total <= 0) return null;
  return clamp((Math.max(0, advancers) / total) * 100, 0, 100);
}

/** Net tone across every headline; neutral stories dilute rather than cancel. */
export function newsScore(
  positive: number,
  negative: number,
  neutral: number | undefined = 0,
): number | null {
  const pos = Math.max(0, positive);
  const neg = Math.max(0, negative);
  const neu = Math.max(0, neutral ?? 0);
  const total = pos + neg + neu;
  if (total <= 0) return null;
  return clamp(50 + 50 * ((pos - neg) / total), 0, 100);
}

export function moodOf(score: number | null): MarketMood {
  if (score == null || !Number.isFinite(score)) return 'unknown';
  if (score >= 65) return 'positive';
  if (score >= 56) return 'leaning-positive';
  if (score >= 44) return 'mixed';
  if (score >= 36) return 'leaning-cautious';
  return 'cautious';
}

function pctText(changePct: number | null): string {
  if (changePct == null || !Number.isFinite(changePct)) return 'Waiting for the index quote';
  return `${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}% today`;
}

export function marketMood(input: MarketMoodInput): MarketMoodResult {
  const adv = Math.max(0, input.advancers);
  const dec = Math.max(0, input.decliners);
  const directional = adv + dec;

  const factors: MoodFactor[] = [
    {
      key: 'index',
      label: 'Nifty 50 day move',
      detail: pctText(input.indexChangePct),
      score: indexScore(input.indexChangePct),
      weight: MOOD_WEIGHTS.index,
    },
    {
      key: 'breadth',
      label: 'Market breadth',
      detail: directional > 0 ? `${adv} up · ${dec} down` : 'Waiting for the live tape',
      score: breadthScore(adv, dec),
      weight: MOOD_WEIGHTS.breadth,
    },
    {
      key: 'news',
      label: 'News tone',
      detail:
        (input.newsPositive ?? 0) + (input.newsNegative ?? 0) + (input.newsNeutral ?? 0) > 0
          ? `${input.newsPositive} good · ${input.newsNegative} bad · ${input.newsNeutral ?? 0} neutral`
          : 'Waiting for headlines',
      score: newsScore(input.newsPositive, input.newsNegative, input.newsNeutral),
      weight: MOOD_WEIGHTS.news,
    },
  ];

  const available = factors.filter((factor) => factor.score != null);
  const weightUsed = available.reduce((sum, factor) => sum + factor.weight, 0);
  const score =
    weightUsed > 0
      ? available.reduce((sum, factor) => sum + (factor.score as number) * factor.weight, 0) / weightUsed
      : null;

  const mood = moodOf(score);
  return { mood, label: LABEL[mood], headline: HEADLINE[mood], score, factors, weightUsed };
}
