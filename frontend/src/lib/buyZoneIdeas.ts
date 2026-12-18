// Great businesses trading in a buy or dip zone.
//
// Kept separate from the Screener and Dashboard on purpose: the profile menu
// is the only entry point. Three transparent tests decide a name:
//   1. Fundamental model says Buy/Strong Buy with score >= 60.
//   2. At least one buy/dip trigger is active:
//        - a bullish chart pattern whose price is inside its buy zone now
//        - price at least 10% below the model fair value
//        - RSI(14) at or below 35 (oversold dip)

import type { StockAnalysis } from '../types';
import type { TechRow } from './lenses';
import { planForMatch, type PatternMatch } from './chartPatterns';

export const BUY_ZONE_CRITERIA = {
  minFundamentalScore: 60,
  minMarginOfSafetyPct: 10,
  oversoldRsi: 35,
} as const;

export type BuyZoneSignalKind = 'pattern' | 'valuation' | 'rsi';

export interface BuyZoneSignal {
  kind: BuyZoneSignalKind;
  label: string;
  detail: string;
}

export interface BuyZoneIdea {
  symbol: string;
  name: string;
  sector: string;
  marketCap: number | null;
  price: number | null;
  changePct: number | null;
  fundamentalScore: number;
  fundamentalRating: string;
  fundamentalGrade: string;
  signals: BuyZoneSignal[];
}

export interface BuyZoneInput {
  fundamentals: Record<string, StockAnalysis>;
  techRows: TechRow[];
  patterns: PatternMatch[];
  livePrices?: Record<string, { price?: number; changePct?: number } | undefined>;
}

function inr(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

function rsiOf(tech: TechRow | undefined): number | null {
  const point = tech?.points?.find((item) => /^rsi\s*\(14\)/i.test(item.label));
  if (!point) return null;
  const value = Number.parseFloat(point.value);
  return Number.isFinite(value) ? value : null;
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function findBuyZoneIdeas({
  fundamentals,
  techRows,
  patterns,
  livePrices = {},
}: BuyZoneInput): BuyZoneIdea[] {
  const techBySymbol = new Map<string, TechRow>();
  for (const row of techRows) techBySymbol.set(row.symbol.toUpperCase(), row);

  const patternBySymbol = new Map<string, PatternMatch[]>();
  for (const match of patterns) {
    if (match.direction !== 'bullish') continue;
    const key = match.symbol.toUpperCase();
    const list = patternBySymbol.get(key) ?? [];
    list.push(match);
    patternBySymbol.set(key, list);
  }

  const ideas: BuyZoneIdea[] = [];
  const seen = new Set<string>();
  for (const [key, analysis] of Object.entries(fundamentals)) {
    if (!analysis) continue;
    const symbol = (analysis.symbol || key).trim().toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);

    const verdict = analysis.verdict;
    if (!verdict) continue;
    if (verdict.score < BUY_ZONE_CRITERIA.minFundamentalScore) continue;
    if (verdict.rating !== 'Buy' && verdict.rating !== 'Strong Buy') continue;

    const tech = techBySymbol.get(symbol);
    const live = livePrices[symbol];
    const price = (live?.price != null && live.price > 0 ? live.price : null)
      ?? tech?.price
      ?? analysis.price
      ?? null;
    const changePct = live?.changePct ?? tech?.changePct ?? null;

    const signals: BuyZoneSignal[] = [];

    // 1. Bullish chart pattern currently inside its buy zone.
    const matches = patternBySymbol.get(symbol) ?? [];
    let bestPattern: { match: PatternMatch; zoneLow: number; zoneHigh: number; target: number } | null = null;
    for (const match of matches) {
      const plan = planForMatch(match, price);
      if (plan.statusLabel !== 'In the buy zone now') continue;
      if (!bestPattern || match.confidence > bestPattern.match.confidence) {
        bestPattern = { match, zoneLow: plan.zoneLow, zoneHigh: plan.zoneHigh, target: plan.target };
      }
    }
    if (bestPattern) {
      signals.push({
        kind: 'pattern',
        label: 'Pattern buy zone',
        detail: `${bestPattern.match.pattern} ${bestPattern.match.confidence}% · zone ${inr(bestPattern.zoneLow)}–${inr(bestPattern.zoneHigh)} · target ${inr(bestPattern.target)}`,
      });
    }

    // 2. Price at a valuation discount to the model fair value. Compute the
    // discount from fair value and price when both exist so a stored margin
    // above 100% cannot display as "1352% below fair value".
    const fair = verdict.fairValueMid;
    const storedMos = typeof verdict.marginOfSafety === 'number' && Number.isFinite(verdict.marginOfSafety)
      ? verdict.marginOfSafety
      : null;
    const discountPct = fair != null && fair > 0 && price != null && price > 0
      ? Math.min(99, Math.round(((fair - price) / fair) * 100))
      : storedMos != null ? Math.min(99, Math.round(storedMos)) : null;
    if (discountPct != null && discountPct >= BUY_ZONE_CRITERIA.minMarginOfSafetyPct) {
      signals.push({
        kind: 'valuation',
        label: `${discountPct}% below fair value`,
        detail: fair != null ? `Fair value ${inr(fair)}${price != null ? ` vs price ${inr(price)}` : ''}` : 'Trading below the model fair value',
      });
    }

    // 3. Oversold technical dip.
    const rsi = rsiOf(tech);
    if (rsi != null && rsi <= BUY_ZONE_CRITERIA.oversoldRsi) {
      signals.push({
        kind: 'rsi',
        label: `RSI ${rsi.toFixed(0)} · oversold dip`,
        detail: 'RSI(14) at or below 35 — short-term selling may be stretched',
      });
    }

    if (!signals.length) continue;

    ideas.push({
      symbol,
      name: analysis.name ?? tech?.name ?? symbol,
      sector: analysis.sector ?? tech?.sector ?? '',
      marketCap: finite(analysis.marketCap) ?? finite(tech?.marketCap),
      price,
      changePct,
      fundamentalScore: verdict.score,
      fundamentalRating: verdict.rating,
      fundamentalGrade: verdict.grade,
      signals,
    });
  }

  ideas.sort((a, b) =>
    (b.marketCap ?? -1) - (a.marketCap ?? -1)
    || b.signals.length - a.signals.length
    || b.fundamentalScore - a.fundamentalScore
    || a.symbol.localeCompare(b.symbol));
  return ideas;
}
