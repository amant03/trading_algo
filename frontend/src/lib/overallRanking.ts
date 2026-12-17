// Overall score ranking for the Screener.
//
// Mirrors the six inputs and weights behind the Insights overall gauge
// (OverallScore.tsx): technical 20, fundamental 25, credit 10, news 15,
// guidance 10, sector trend 20, with missing inputs reweighted.
//
// The stock page pulls agency credit ratings live one symbol at a time; the
// all-stock ranking uses the same balance-sheet credit fallback the gauge
// starts with, so a full ranking does not fire a thousand API requests.

import type { NewsArticle, StockAnalysis } from '../types';
import type { TechRow } from './lenses';
import type { SectorAnalysis } from './sectorAnalysis';
import {
  balanceSheetCredit,
  guidanceFromAnalysis,
  OVERALL_WEIGHTS,
  overallScoreLabel,
  stableNewsTone,
  weightedOverallScore,
} from './insightScore';

export interface OverallRankRow {
  symbol: string;
  name: string;
  sector: string;
  price: number | null;
  changePct: number | null;
  overall: number;
  label: string;
  technical: number | null;
  fundamental: number | null;
  credit: number | null;
  news: number | null;
  guidance: number | null;
  sectorScore: number | null;
}

export interface OverallRankingInput {
  fundamentals: Record<string, StockAnalysis>;
  techRows: TechRow[];
  sectorAnalysis: SectorAnalysis | null;
  newsBySymbol: Record<string, NewsArticle[]>;
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function buildOverallRanking({
  fundamentals,
  techRows,
  sectorAnalysis,
  newsBySymbol,
}: OverallRankingInput): OverallRankRow[] {
  const techBySymbol = new Map<string, TechRow>();
  for (const row of techRows) techBySymbol.set(row.symbol.toUpperCase(), row);

  const sectorBySlug = new Map<string, number>();
  for (const row of sectorAnalysis?.sectors ?? []) {
    const score = finite(row.rotationScore);
    if (score != null) sectorBySlug.set(row.slug, Math.round(50 + score / 2));
  }

  const out: OverallRankRow[] = [];
  const seen = new Set<string>();
  for (const [key, analysis] of Object.entries(fundamentals)) {
    if (!analysis) continue;
    const symbol = (analysis.symbol || key).trim().toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);

    const tech = techBySymbol.get(symbol);
    const technical = finite(tech?.techScore);
    const fundamental = finite(analysis.verdict?.score);
    const credit = balanceSheetCredit(
      analysis.metrics?.debtToEquity ?? null,
      analysis.metrics?.currentRatio ?? null,
    )?.score ?? null;
    const news = stableNewsTone(symbol, newsBySymbol[symbol] ?? [], null);
    const guidance = finite(guidanceFromAnalysis(analysis).score);
    const slug = sectorAnalysis?.symbolSectors?.[symbol];
    const sectorScore = slug ? (sectorBySlug.get(slug) ?? null) : null;

    const { score } = weightedOverallScore([
      { score: technical, weight: OVERALL_WEIGHTS.technical },
      { score: fundamental, weight: OVERALL_WEIGHTS.fundamental },
      { score: credit, weight: OVERALL_WEIGHTS.credit },
      { score: news, weight: OVERALL_WEIGHTS.news },
      { score: guidance, weight: OVERALL_WEIGHTS.guidance },
      { score: sectorScore, weight: OVERALL_WEIGHTS.sector },
    ]);
    if (score == null) continue;

    out.push({
      symbol,
      name: analysis.name ?? tech?.name ?? symbol,
      sector: analysis.sector ?? tech?.sector ?? '',
      price: finite(tech?.price) ?? finite(analysis.price),
      changePct: finite(tech?.changePct),
      overall: score,
      label: overallScoreLabel(score),
      technical,
      fundamental,
      credit,
      news,
      guidance,
      sectorScore,
    });
  }

  out.sort((a, b) =>
    b.overall - a.overall
    || (b.fundamental ?? -1) - (a.fundamental ?? -1)
    || (b.technical ?? -1) - (a.technical ?? -1)
    || a.symbol.localeCompare(b.symbol));
  return out;
}
