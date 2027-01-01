// Statement-basis (consolidated vs standalone) helpers shared by the UI and
// the audit scripts. All numbers for a stock come from ONE view: the selected
// basis decides the displayed ratios, the fundamental screen scores and the
// overall score. Nothing mixes a consolidated Finology card into a standalone
// model.

import type { ConsolidationView, ScreenerFundamentals, StockAnalysis } from '../types';
import {
  buildEntry,
  emptyMetrics,
  metricsFromScreenerView,
  resolveBasisView,
  sectorBasisPolicy,
  type Metrics,
  type SectorBasisPolicy,
} from './funda';

export type { ConsolidationView, SectorBasisPolicy };
export { resolveBasisView, sectorBasisPolicy };

export interface BasisResolution {
  policy: SectorBasisPolicy;
  available: ConsolidationView[];
  preferred: ConsolidationView;
  selected: ConsolidationView;
  fallbackUsed: boolean;
  hasBoth: boolean;
}

export function availableBasisViews(financials: ScreenerFundamentals | null | undefined): ConsolidationView[] {
  const views = financials?.views ?? {};
  return (['consolidated', 'standalone'] as ConsolidationView[]).filter((view) => Boolean(views[view]));
}

export function policyForAnalysis(analysis: StockAnalysis | null | undefined): SectorBasisPolicy {
  const fin = analysis?.financials;
  return sectorBasisPolicy(
    fin?.broadSector ?? fin?.sector ?? analysis?.sector ?? null,
    fin?.industry ?? analysis?.industry ?? null,
    fin?.sectorKind ?? null,
  );
}

export function resolveBasisForAnalysis(analysis: StockAnalysis | null | undefined): BasisResolution {
  const policy = policyForAnalysis(analysis);
  const available = availableBasisViews(analysis?.financials);
  if (!available.length) {
    return {
      policy,
      available,
      preferred: policy.view,
      selected: policy.view,
      fallbackUsed: false,
      hasBoth: false,
    };
  }
  const resolved = resolveBasisView(available, policy);
  return { policy, ...resolved, available, hasBoth: available.length > 1 };
}

function baseMetrics(analysis: StockAnalysis): Metrics {
  const m = emptyMetrics(analysis.symbol, {
    name: analysis.name,
    sector: analysis.sector,
    industry: analysis.industry,
    price: analysis.price,
  });
  for (const [key, value] of Object.entries(analysis.metrics ?? {})) {
    if (value != null && typeof value === 'number' && Number.isFinite(value)) {
      (m as unknown as Record<string, unknown>)[key] = value;
    }
  }
  m.price = analysis.price;
  m.marketCap = analysis.marketCap ?? m.marketCap;
  m.targetMean = analysis.verdict?.targetMean ?? m.targetMean;
  m.analysts = analysis.verdict?.analysts ?? m.analysts;
  return m;
}

/**
 * Recompute metrics, discipline screens, verdict and opinion for a chosen
 * statement view. The published entry is returned unchanged when it has no
 * statements for that view, so callers never lose data.
 */
export function analysisForView(
  analysis: StockAnalysis | null | undefined,
  view: ConsolidationView,
): StockAnalysis | null | undefined {
  if (!analysis) return analysis;
  const financials = analysis.financials;
  const selectedView = financials?.views?.[view];
  if (!financials || !selectedView) return analysis;
  const base = baseMetrics(analysis);
  const metrics = metricsFromScreenerView(base, selectedView);
  const entry = buildEntry({
    symbol: analysis.symbol,
    name: analysis.name,
    m: metrics,
    price: analysis.price,
    peers: analysis.peers ?? [],
    reports: analysis.reports ?? null,
    financials,
  });
  return {
    ...analysis,
    metrics: { ...analysis.metrics, ...entry.metrics } as StockAnalysis['metrics'],
    screens: entry.screens,
    verdict: entry.verdict,
    opinion: entry.opinion,
  };
}

/** The published/default view of an entry, recomputed so every screen that
 *  reads `verdict.score` agrees with the ratios shown for that view. */
export function analysisForDefaultView(analysis: StockAnalysis | null | undefined): StockAnalysis | null | undefined {
  if (!analysis?.financials) return analysis;
  const resolution = resolveBasisForAnalysis(analysis);
  const view = analysis.financials.defaultView ?? resolution.selected;
  return analysisForView(analysis, view);
}
