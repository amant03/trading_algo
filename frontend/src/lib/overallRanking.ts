// Overall score ranking for the Screener.
//
// Mirrors the six inputs and weights behind the Insights overall gauge
// (OverallScore.tsx): technical 20, fundamental 25, credit 10, news 15,
// guidance 10, sector trend 20, with missing inputs reweighted.
//
// The stock page pulls agency credit ratings live one symbol at a time; the
// all-stock ranking uses the same balance-sheet credit fallback the gauge
// starts with, so a full ranking does not fire a thousand API requests. The
// stock Insights page calls the same breakdown with the same inputs so a row
// never changes value when opened.

import type { NewsArticle, StockAnalysis } from '../types';
import { decodeEntities } from '../format';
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
import { analysisForDefaultView } from './consolidation';

export interface OverallRankRow {
  symbol: string;
  name: string;
  sector: string;
  price: number | null;
  changePct: number | null;
  marketCap: number | null;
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
  /** Optional rupee market-cap fallback keyed by symbol (e.g. from universe). */
  marketCapBySymbol?: Record<string, number>;
}

export interface OverallBreakdownInput {
  symbol: string;
  analysis: StockAnalysis | null | undefined;
  techRow: TechRow | null | undefined;
  sectorAnalysis: SectorAnalysis | null;
  newsArticles: NewsArticle[];
  /** Local chart-derived 0-100 technical score used only on a stock page
   *  when the published technical scan has no row for this symbol yet. */
  fallbackTechnicalScore?: number | null;
}

export interface OverallBreakdown {
  technical: number | null;
  fundamental: number | null;
  credit: number | null;
  creditNote: string;
  news: number | null;
  guidance: number | null;
  guidanceNote: string;
  sectorScore: number | null;
  sectorNote: string;
  overall: number | null;
  label: string | null;
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sectorDetail(
  symbol: string,
  sectorAnalysis: SectorAnalysis | null,
): { score: number | null; note: string } {
  const slug = sectorAnalysis?.symbolSectors?.[symbol];
  const row = slug ? sectorAnalysis?.sectors?.find((item) => item.slug === slug) : undefined;
  if (!row) return { score: null, note: 'Sector basket not covered' };
  const rotation = finite(row.rotationScore);
  return {
    score: rotation == null ? null : Math.round(50 + rotation / 2),
    note: `${row.name} · ${row.quadrant} · RS ${row.rsScore > 0 ? '+' : ''}${row.rsScore}`,
  };
}

/** The single scoring path used by both the Screener Insights table and the
 *  stock Insights page. Keeping it in one function is what prevents the value
 *  from changing when a row is clicked. */
export function buildOverallBreakdown({
  symbol,
  analysis,
  techRow,
  sectorAnalysis,
  newsArticles,
  fallbackTechnicalScore,
}: OverallBreakdownInput): OverallBreakdown {
  const sym = symbol.trim().toUpperCase();
  const technical = finite(techRow?.techScore) ?? finite(fallbackTechnicalScore);
  const fundamental = finite(analysis?.verdict?.score);
  const credit = balanceSheetCredit(
    analysis?.metrics?.debtToEquity ?? null,
    analysis?.metrics?.currentRatio ?? null,
  );
  const news = stableNewsTone(sym, newsArticles);
  const guidance = guidanceFromAnalysis(analysis);
  const sector = sectorDetail(sym, sectorAnalysis);

  const { score } = weightedOverallScore([
    { score: technical, weight: OVERALL_WEIGHTS.technical },
    { score: fundamental, weight: OVERALL_WEIGHTS.fundamental },
    { score: credit?.score ?? null, weight: OVERALL_WEIGHTS.credit },
    { score: news, weight: OVERALL_WEIGHTS.news },
    { score: guidance.score, weight: OVERALL_WEIGHTS.guidance },
    { score: sector.score, weight: OVERALL_WEIGHTS.sector },
  ]);

  return {
    technical,
    fundamental,
    credit: credit?.score ?? null,
    creditNote: credit?.note ?? 'No balance-sheet credit inputs',
    news,
    guidance: guidance.score,
    guidanceNote: guidance.note,
    sectorScore: sector.score,
    sectorNote: sector.note,
    overall: score,
    label: score == null ? null : overallScoreLabel(score),
  };
}

export function buildOverallRanking({
  fundamentals,
  techRows,
  sectorAnalysis,
  newsBySymbol,
  marketCapBySymbol,
}: OverallRankingInput): OverallRankRow[] {
  const techBySymbol = new Map<string, TechRow>();
  for (const row of techRows) techBySymbol.set(row.symbol.toUpperCase(), row);

  const out: OverallRankRow[] = [];
  const seen = new Set<string>();
  for (const [key, rawAnalysis] of Object.entries(fundamentals)) {
    if (!rawAnalysis) continue;
    const analysis = analysisForDefaultView(rawAnalysis) ?? rawAnalysis;
    const symbol = (analysis.symbol || key).trim().toUpperCase();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);

    const tech = techBySymbol.get(symbol);
    const breakdown = buildOverallBreakdown({
      symbol,
      analysis,
      techRow: tech,
      sectorAnalysis,
      newsArticles: newsBySymbol[symbol] ?? [],
    });
    if (breakdown.overall == null) continue;

    out.push({
      symbol,
      name: decodeEntities(analysis.name ?? tech?.name ?? symbol),
      sector: decodeEntities(analysis.sector ?? tech?.sector ?? ''),
      price: finite(tech?.price) ?? finite(analysis.price),
      changePct: finite(tech?.changePct),
      marketCap:
        finite(analysis.marketCap) ??
        finite(tech?.marketCap) ??
        finite(marketCapBySymbol?.[symbol]),
      overall: breakdown.overall,
      label: breakdown.label ?? overallScoreLabel(breakdown.overall),
      technical: breakdown.technical,
      fundamental: breakdown.fundamental,
      credit: breakdown.credit,
      news: breakdown.news,
      guidance: breakdown.guidance,
      sectorScore: breakdown.sectorScore,
    });
  }

  out.sort((a, b) =>
    b.overall - a.overall
    || (b.fundamental ?? -1) - (a.fundamental ?? -1)
    || (b.technical ?? -1) - (a.technical ?? -1)
    || a.symbol.localeCompare(b.symbol));
  return out;
}
