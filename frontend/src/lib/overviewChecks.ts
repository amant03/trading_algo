import { scoreReadout } from './insightScore';

/** Pure row formatting for the Stock Overview Model checks rail. */

export type ScoreHorizonKind = 'overall' | 'short' | 'long';

export interface ModelCheckRow {
  kind: ScoreHorizonKind;
  label: string;
  /** Explicit lens / horizon caption explaining what the score measures. */
  lens: string;
  score: number | null;
  value: string;
  rating: string;
}

export const OVERALL_BLEND_NOTE =
  'Overall blends technical, fundamental, credit, news, guidance and sector inputs; missing inputs are reweighted.';

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function buildModelCheckRows(input: {
  overall: number | null;
  shortTermScore: number | null;
  longTermScore: number | null;
}): ModelCheckRow[] {
  const overall = finiteOrNull(input.overall);
  const shortTerm = finiteOrNull(input.shortTermScore);
  const longTerm = finiteOrNull(input.longTermScore);
  const overallRead = scoreReadout(overall);
  const shortRead = scoreReadout(shortTerm);
  const longRead = scoreReadout(longTerm);

  return [
    {
      kind: 'overall',
      label: 'Overall model check',
      lens: 'Six weighted inputs combined',
      score: overall,
      value: overallRead.value,
      rating: overallRead.label,
    },
    {
      kind: 'short',
      label: 'Short term',
      lens: 'Price and technical indicators',
      score: shortTerm,
      value: shortRead.value,
      rating: shortRead.label,
    },
    {
      kind: 'long',
      label: 'Long term',
      lens: 'Quality, growth and valuation screens',
      score: longTerm,
      value: longRead.value,
      rating: longRead.label,
    },
  ];
}

/** Implied percentage move from last price to mean target (`(target / price - 1) * 100`). */
export function impliedMove(target: number | null | undefined, price: number | null | undefined): number | null {
  const t = finiteOrNull(target);
  const p = finiteOrNull(price);
  if (t == null || p == null || t <= 0 || p <= 0) return null;
  return Math.round(((t / p - 1) * 100) * 100) / 100;
}

export function formatSignedPct(value: number | null | undefined, digits = 2): string {
  const v = finiteOrNull(value);
  if (v == null) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;
}

export function grahamGapLabel(
  price: number | null | undefined,
  graham: number | null | undefined,
): string {
  const g = finiteOrNull(graham);
  if (g == null || g <= 0) return 'EPS or book value missing';
  const p = finiteOrNull(price);
  if (p == null || p <= 0) return 'Price not on file';
  const gap = (p / g - 1) * 100;
  if (Math.abs(gap) < 0.05) return 'Price near Graham number';
  return `Price ${Math.abs(gap).toFixed(1)}% ${gap > 0 ? 'above' : 'below'}`;
}
