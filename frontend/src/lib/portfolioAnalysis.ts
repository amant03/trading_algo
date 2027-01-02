// Portfolio analyzer: detailed portfolio read, actionable suggestions and
// per-holding explanations with a better-scoring alternative from the
// published scoring inputs. Pure functions so the page and tests share one path.

import { fmt, fmtPct } from '../format';
import type { Instrument, NewsArticle, StockAnalysis, UniverseStock } from '../types';
import type { TechRow } from './lenses';
import type { SectorAnalysis } from './sectorAnalysis';
import type { CreditRatingRecord } from './creditRatings';
import {
  PORTFOLIO_COMPONENTS,
  modelActionForScore,
  type PortfolioAction,
  type PortfolioComponentKey,
  type PortfolioHoldingView,
  type PortfolioView,
} from './portfolio';
import { buildOverallRanking, type OverallRankRow } from './overallRanking';
import { technicalRatingFromRow } from './ratings';

export type PortfolioSuggestionKind = 'buy' | 'hold' | 'sell' | 'rebalance' | 'review';

export interface PortfolioSuggestion {
  id: string;
  kind: PortfolioSuggestionKind;
  symbol?: string;
  title: string;
  detail: string;
}

export interface PortfolioAlternative {
  symbol: string;
  name: string;
  sector: string;
  overall: number;
  label: string;
  shortTerm: number | null;
  longTerm: number | null;
  action: PortfolioAction;
  sameSector: boolean;
  better: boolean;
  reason: string;
}

export interface PortfolioComponentNote {
  key: PortfolioComponentKey;
  label: string;
  weight: number;
  score: number | null;
  note: string;
}

export interface PortfolioHoldingAnalysis {
  symbol: string;
  name: string;
  sector: string;
  action: PortfolioAction;
  overall: number | null;
  overallLabel: string;
  weightPct: number;
  summary: string;
  strengths: string[];
  watchouts: string[];
  actionDetail: string;
  components: PortfolioComponentNote[];
  alternative: PortfolioAlternative | null;
}

export interface PortfolioAnalysis {
  overview: string[];
  suggestions: PortfolioSuggestion[];
  holdings: PortfolioHoldingAnalysis[];
}

export interface PortfolioAnalysisContext {
  fundamentals: Record<string, StockAnalysis>;
  techRows: readonly TechRow[];
  sectorAnalysis: SectorAnalysis | null;
  newsBySymbol: Record<string, NewsArticle[]>;
  creditRatings?: Record<string, CreditRatingRecord> | null;
  instruments?: readonly Instrument[];
  universe?: readonly UniverseStock[];
  /** Precomputed ranking over the same inputs; built locally when omitted. */
  ranking?: OverallRankRow[];
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function rounded(value: number | null | undefined): number | null {
  return value == null || !Number.isFinite(value) ? null : Math.round(value);
}

function scoreText(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? '—' : String(Math.round(value));
}

function signedMoney(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}₹${fmt(Math.abs(value), 0)}`;
}

function money(value: number, digits = 0): string {
  return `₹${fmt(value, digits)}`;
}

/** Broad sector groups so a PSU bank can be compared with a private bank. */
export function sectorGroup(sector: string): string {
  const value = sector.trim().toLowerCase();
  if (!value) return 'other';
  if (/bank/.test(value)) return 'banks';
  if (/nbfc|finance|financial|insurance|holding/.test(value)) return 'financials';
  if (/\bit\b|software|technology|tech services|information tech/.test(value)) return 'technology';
  if (/auto/.test(value)) return 'auto';
  if (/pharma|health|hospital|diagnostic|biotech/.test(value)) return 'healthcare';
  if (/power|renewable|energy|oil|gas|petroleum|coal|utility/.test(value)) return 'energy';
  if (/defence|defense|industrial|capital goods|construction|engineering|infra/.test(value)) {
    return 'industrials';
  }
  if (/consumer|fmcg|retail|food|beverage|tobacco|textile|personal/.test(value)) return 'consumer';
  if (/metal|steel|mining|cement|chemical/.test(value)) return 'materials';
  if (/realty|real estate|housing/.test(value)) return 'realestate';
  if (/telecom|media|communication|entertainment/.test(value)) return 'communication';
  return value;
}

function sectorNameFor(symbol: string, sectorAnalysis: SectorAnalysis | null): string {
  const slug = sectorAnalysis?.symbolSectors?.[symbol];
  if (!slug) return '';
  const row = sectorAnalysis?.sectors?.find((item) => item.slug === slug);
  return row?.name ?? '';
}

function buildCandidates(
  context: PortfolioAnalysisContext,
  heldSymbols: Set<string>,
): (OverallRankRow & { viewSector: string })[] {
  const marketCapBySymbol: Record<string, number> = {};
  for (const item of context.universe ?? []) {
    if (typeof item.mktCap === 'number' && Number.isFinite(item.mktCap)) {
      marketCapBySymbol[item.symbol.toUpperCase()] = item.mktCap;
    }
  }
  for (const item of context.instruments ?? []) {
    if (typeof item.marketCap === 'number' && Number.isFinite(item.marketCap)) {
      marketCapBySymbol[item.symbol.toUpperCase()] = item.marketCap;
    }
  }
  const ranking =
    context.ranking && context.ranking.length
      ? context.ranking
      : buildOverallRanking({
          fundamentals: context.fundamentals,
          techRows: [...context.techRows],
          sectorAnalysis: context.sectorAnalysis,
          newsBySymbol: context.newsBySymbol,
          creditRatings: context.creditRatings ?? null,
          marketCapBySymbol,
        });
  return ranking
    .filter((row) => !heldSymbols.has(row.symbol))
    .map((row) => ({
      ...row,
      viewSector: sectorNameFor(row.symbol, context.sectorAnalysis) || row.sector || 'Other',
    }))
    .sort(
      (a, b) =>
        b.overall - a.overall ||
        (b.fundamental ?? -1) - (a.fundamental ?? -1) ||
        (b.technical ?? -1) - (a.technical ?? -1) ||
        (b.marketCap ?? 0) - (a.marketCap ?? 0) ||
        a.symbol.localeCompare(b.symbol),
    );
}

function pickAlternative(
  row: PortfolioHoldingView,
  candidates: (OverallRankRow & { viewSector: string })[],
): PortfolioAlternative | null {
  if (!candidates.length) return null;
  const rowSector = row.sector.trim().toLowerCase();
  const group = sectorGroup(row.sector);
  const rowOverall = rounded(row.overall);
  const isExact = (item: OverallRankRow & { viewSector: string }) =>
    item.viewSector.trim().toLowerCase() === rowSector;
  const isGroup = (item: OverallRankRow & { viewSector: string }) =>
    sectorGroup(item.viewSector) === group;
  const isBetter = (item: OverallRankRow) =>
    rowOverall == null || Math.round(item.overall) > rowOverall;

  const choices: { item: OverallRankRow & { viewSector: string }; better: boolean }[] = [];
  const addFirst = (
    list: (OverallRankRow & { viewSector: string })[],
    better: boolean,
  ): void => {
    if (list[0]) choices.push({ item: list[0], better });
  };
  addFirst(candidates.filter((item) => isExact(item) && isBetter(item)), true);
  addFirst(candidates.filter((item) => isGroup(item) && !isExact(item) && isBetter(item)), true);
  addFirst(candidates.filter((item) => isBetter(item)), true);
  addFirst(candidates.filter((item) => isExact(item)), false);
  addFirst(candidates.filter((item) => isGroup(item) && !isExact(item)), false);
  addFirst(candidates, false);

  const picked = choices[0];
  if (!picked) return null;
  const { item, better } = picked;
  const overall = Math.round(item.overall);
  const sameSector = isExact(item);
  const sectorLabel = item.viewSector || row.sector;
  const relation = sameSector
    ? `same sector (${sectorLabel})`
    : sectorGroup(sectorLabel) === group
      ? `related sector (${sectorLabel})`
      : `different sector (${sectorLabel})`;
  const reason = [
    `${better ? 'Higher overall score' : 'Closest covered alternative'} (${overall} vs ${scoreText(rowOverall)})`,
    `short-term ${scoreText(item.technical)} vs ${scoreText(row.shortTerm)}`,
    `long-term ${scoreText(item.fundamental)} vs ${scoreText(row.longTerm)}`,
    relation,
  ].join(' · ');

  return {
    symbol: item.symbol,
    name: item.name,
    sector: sectorLabel,
    overall,
    label: item.label,
    shortTerm: rounded(item.technical),
    longTerm: rounded(item.fundamental),
    action: modelActionForScore(overall),
    sameSector,
    better,
    reason,
  };
}

function componentNotes(
  row: PortfolioHoldingView,
  analysis: StockAnalysis | undefined,
  techRow: TechRow | undefined,
  news: NewsArticle[],
): PortfolioComponentNote[] {
  return PORTFOLIO_COMPONENTS.map((component) => {
    let note = '';
    if (component.key === 'technical') {
      if (techRow) {
        const rating = technicalRatingFromRow(techRow);
        note = `${rating.label} · ${techRow.buy} buy / ${techRow.neutral} neutral / ${techRow.sell} sell votes`;
      } else {
        note = 'No technical scan coverage';
      }
    } else if (component.key === 'fundamental') {
      note = analysis?.verdict
        ? `${analysis.verdict.rating} · grade ${analysis.verdict.grade} · verdict ${Math.round(analysis.verdict.score)}/100`
        : 'No fundamental verdict';
    } else if (component.key === 'credit') {
      note = row.breakdown.creditNote;
    } else if (component.key === 'news') {
      const count = news.length;
      note = count
        ? `${count} recent ${count === 1 ? 'story' : 'stories'}`
        : 'No recent stories';
    } else if (component.key === 'guidance') {
      note = row.breakdown.guidanceNote;
    } else {
      note = row.breakdown.sectorNote;
    }
    const score =
      component.key === 'sector'
        ? row.breakdown.sectorScore
        : row.breakdown[component.key as Exclude<PortfolioComponentKey, 'sector'>];
    return {
      key: component.key,
      label: component.label,
      weight: component.weight,
      score: rounded(score),
      note,
    };
  });
}

function metricBits(analysis: StockAnalysis | undefined): string[] {
  const metrics = analysis?.metrics;
  if (!metrics) return [];
  const bits: string[] = [];
  const add = (label: string, value: number | null | undefined, suffix = '') => {
    const n = finite(value);
    if (n != null) bits.push(`${label} ${fmt(n, n >= 100 ? 1 : 2)}${suffix}`);
  };
  add('P/E', metrics.pe, 'x');
  add('ROE', metrics.roe, '%');
  add('debt/equity', metrics.debtToEquity, '');
  add('net margin', metrics.netMargin, '%');
  add('revenue growth', metrics.revenueGrowth, '%');
  add('earnings growth', metrics.earningsGrowth, '%');
  return bits;
}

function positionSummary(row: PortfolioHoldingView, analysis: StockAnalysis | undefined): string {
  const qty = row.holding.quantity.toLocaleString('en-IN');
  const cost = money(row.holding.avgBuyPrice, 2);
  const valueText =
    row.price != null
      ? `at ${money(row.price, 2)} the position is worth ${money(row.currentValue)}`
      : `no market price is available, so the position is valued at cost at ${money(row.currentValue)}`;
  const result =
    row.pnl >= 0
      ? `a gain of ${money(row.pnl)} (${fmtPct(row.pnlPct)})`
      : `a loss of ${money(Math.abs(row.pnl))} (${fmtPct(row.pnlPct)})`;
  const weight = `${row.weightPct.toFixed(1)}% of portfolio value`;
  let tail = '';
  if (analysis?.verdict && row.price != null) {
    const fair = finite(analysis.verdict.fairValueMid);
    if (fair != null && fair > 0) {
      const gap = (row.price / fair - 1) * 100;
      tail = ` The price is ${Math.abs(gap).toFixed(1)}% ${gap >= 0 ? 'above' : 'below'} the model fair value of ${money(fair)}.`;
    }
  }
  return `You hold ${qty} shares at an average cost of ${cost}; ${valueText}, with ${result} and ${weight}.${tail}`;
}

function buildSummary(
  row: PortfolioHoldingView,
  analysis: StockAnalysis | undefined,
  techRow: TechRow | undefined,
  news: NewsArticle[],
): string {
  const sentences: string[] = [];
  sentences.push(positionSummary(row, analysis));

  if (row.overall == null) {
    sentences.push(
      'No overall model score is available yet because the published inputs do not cover this stock.',
    );
  } else {
    sentences.push(
      `The overall model score is ${scoreText(row.overall)}/100 (${row.overallLabel}), blending technical ${scoreText(row.shortTerm)} (short-term), fundamental ${scoreText(row.longTerm)} (long-term), credit ${scoreText(row.breakdown.credit)}, news tone ${scoreText(row.breakdown.news)}, management guidance ${scoreText(row.breakdown.guidance)} and sector trend ${scoreText(row.breakdown.sectorScore)}.`,
    );
  }

  if (analysis?.verdict) {
    const verdict = analysis.verdict;
    const bits = [`Long-term fundamentals read ${scoreText(row.longTerm)}/100 with a ${verdict.rating} verdict (grade ${verdict.grade}, verdict score ${Math.round(verdict.score)}/100)`];
    const metrics = metricBits(analysis);
    if (metrics.length) bits.push(`Key ratios: ${metrics.join(', ')}`);
    sentences.push(`${bits.join('. ')}.`);
  } else {
    sentences.push('A fundamental verdict is not on file for this stock.');
  }

  if (techRow) {
    const rating = technicalRatingFromRow(techRow);
    sentences.push(
      `Short-term technicals read ${rating.label} at ${scoreText(row.shortTerm)}/100, with ${techRow.buy} buy, ${techRow.neutral} neutral and ${techRow.sell} sell votes in the published scan.`,
    );
  } else if (row.shortTerm != null) {
    sentences.push(
      `Short-term technicals read ${row.shortTermLabel} at ${scoreText(row.shortTerm)}/100, with no detailed vote split on file.`,
    );
  }

  const contextBits = [
    `Credit: ${row.breakdown.creditNote} (${scoreText(row.breakdown.credit)})`,
    `Sector: ${row.breakdown.sectorNote} (${scoreText(row.breakdown.sectorScore)})`,
    `Management guidance: ${row.breakdown.guidanceNote} (${scoreText(row.breakdown.guidance)})`,
  ];
  const storyCount = news.length;
  contextBits.push(
    `News tone: ${scoreText(row.breakdown.news)} from ${storyCount} recent ${storyCount === 1 ? 'story' : 'stories'}`,
  );
  sentences.push(`${contextBits.join('. ')}.`);
  return sentences.join(' ');
}

function buildStrengthsAndWatchouts(
  row: PortfolioHoldingView,
  analysis: StockAnalysis | undefined,
  components: PortfolioComponentNote[],
): { strengths: string[]; watchouts: string[] } {
  const strengths: string[] = [];
  const watchouts: string[] = [];
  for (const component of components) {
    if (component.score == null) {
      watchouts.push(`Missing ${component.label.toLowerCase()} input`);
    } else if (component.score >= 65) {
      strengths.push(`${component.label} ${component.score}/100`);
    } else if (component.score < 45) {
      watchouts.push(`${component.label} ${component.score}/100`);
    }
  }

  const metrics = analysis?.metrics;
  const roe = finite(metrics?.roe);
  if (roe != null) {
    if (roe >= 15) strengths.push(`ROE ${fmt(roe, 1)}%`);
    else if (roe < 5) watchouts.push(`Low ROE ${fmt(roe, 1)}%`);
  }
  const debt = finite(metrics?.debtToEquity);
  if (debt != null) {
    if (debt <= 0.3) strengths.push(`Low debt (D/E ${fmt(debt, 2)})`);
    else if (debt > 1.5) watchouts.push(`High debt (D/E ${fmt(debt, 2)})`);
  }
  const margin = finite(metrics?.netMargin);
  if (margin != null) {
    if (margin < 0) watchouts.push(`Negative net margin ${fmt(margin, 1)}%`);
    else if (margin >= 15) strengths.push(`Net margin ${fmt(margin, 1)}%`);
  }
  const pe = finite(metrics?.pe);
  if (pe != null && pe > 60) watchouts.push(`Rich valuation (P/E ${fmt(pe, 1)}x)`);

  const fair = finite(analysis?.verdict?.fairValueMid);
  if (fair != null && fair > 0 && row.price != null) {
    const gap = (row.price / fair - 1) * 100;
    if (gap >= 10) watchouts.push(`Price ${gap.toFixed(1)}% above model fair value`);
    else if (gap <= -10) strengths.push(`Price ${Math.abs(gap).toFixed(1)}% below model fair value`);
  }

  if (row.pnlPct >= 20) strengths.push(`Position up ${fmtPct(row.pnlPct)}`);
  if (row.pnlPct <= -20) watchouts.push(`Position down ${fmtPct(row.pnlPct)}`);
  if (row.weightPct >= 10) watchouts.push(`Concentrated weight ${row.weightPct.toFixed(1)}%`);

  return {
    strengths: [...new Set(strengths)].slice(0, 5),
    watchouts: [...new Set(watchouts)].slice(0, 5),
  };
}

function buildActionDetail(row: PortfolioHoldingView): string {
  const overall = rounded(row.overall);
  if (overall == null) {
    return 'Hold — no model score yet. Wait for published coverage before adding to or trimming this position.';
  }
  const short = rounded(row.shortTerm);
  const long = rounded(row.longTerm);
  let detail = '';
  if (row.action === 'Buy') {
    detail =
      overall >= 70
        ? `Buy / accumulate — the model reads ${row.overallLabel} at ${overall}/100 (long-term ${scoreText(long)}, short-term ${scoreText(short)}). Staggered buying is supported while the thesis holds.`
        : `Buy — the model reads ${row.overallLabel} at ${overall}/100 (long-term ${scoreText(long)}, short-term ${scoreText(short)}). The score clears the 58 buy threshold; prefer staggered accumulation over a single large purchase.`;
  } else if (row.action === 'Hold') {
    detail = `Hold — the model reads ${row.overallLabel} at ${overall}/100 (long-term ${scoreText(long)}, short-term ${scoreText(short)}). The score sits in the 45–57 neutral band; maintain the position and avoid fresh buying until the overall score clears 58.`;
  } else if (overall <= 31) {
    detail = `Sell — the model reads ${row.overallLabel} at ${overall}/100 (long-term ${scoreText(long)}, short-term ${scoreText(short)}). The score is in the weakest band; prioritise exit or reduction and avoid averaging down.`;
  } else {
    detail = `Sell — the model reads ${row.overallLabel} at ${overall}/100 (long-term ${scoreText(long)}, short-term ${scoreText(short)}). The score is below the 45 hold threshold; review the position, avoid averaging down and consider trimming or exiting on strength.`;
  }

  if (short != null && long != null) {
    if (short < 45 && long >= 65) {
      detail += ` Short-term momentum is weak (${short}) while long-term fundamentals remain strong (${long}); do not add until the short-term score recovers above 45, and note the blended score still sits in the ${row.overallLabel} band.`;
    } else if (short >= 60 && long < 50) {
      detail += ` Momentum is strong (${short}) but long-term fundamentals are soft (${long}); treat the strength as tactical and keep position size controlled.`;
    }
  }
  if (row.weightPct >= 10) {
    detail += ` This is a concentrated position at ${row.weightPct.toFixed(1)}% of portfolio value; ${row.action === 'Buy' ? 'cap additions' : 'consider trimming size'}.`;
  }
  if (row.pnlPct <= -25) {
    detail += ` The position is down ${Math.abs(row.pnlPct).toFixed(1)}% on cost; review the original thesis before adding.`;
  } else if (row.pnlPct >= 25) {
    detail += ` The position is up ${row.pnlPct.toFixed(1)}%; protect part of the gain${row.action === 'Buy' ? ' while the model remains Buy' : ' if the score weakens further'}.`;
  }
  if (row.action === 'Buy' && row.pnlPct <= -10) {
    detail += ` The model still says Buy while the position is down ${Math.abs(row.pnlPct).toFixed(1)}% — add only in small tranches if position size is modest.`;
  }
  if (row.pricedAtCost) {
    detail += ' No market price is available, so valuation is at cost.';
  }
  return detail;
}

function conciseHoldingSuggestion(
  row: PortfolioHoldingView,
  alternative: PortfolioAlternative | null,
): PortfolioSuggestion {
  const overall = rounded(row.overall);
  const altText = alternative
    ? ` Alternative: ${alternative.symbol} (${alternative.overall}/100, ${alternative.label})${alternative.better ? ' — higher overall score' : ' — closest covered peer'}.`
    : '';
  let detail = '';
  if (overall == null) {
    detail = 'No model score yet — treated as Hold. Wait for published coverage.';
  } else if (row.action === 'Buy') {
    detail = `Overall ${overall}/100 (${row.overallLabel}); long-term ${scoreText(row.longTerm)}, short-term ${scoreText(row.shortTerm)}. Prefer staggered accumulation.`;
    if (row.weightPct >= 10) detail += ` Largest position at ${row.weightPct.toFixed(1)}% — cap additions.`;
    if (row.pnlPct <= -10) detail += ` Down ${Math.abs(row.pnlPct).toFixed(1)}% on cost; add only small tranches.`;
  } else if (row.action === 'Hold') {
    detail = `Overall ${overall}/100 (${row.overallLabel}); long-term ${scoreText(row.longTerm)}, short-term ${scoreText(row.shortTerm)}. Maintain the position; avoid fresh buying until the score clears 58.`;
    if (row.shortTerm != null && row.longTerm != null && row.shortTerm < 45 && row.longTerm >= 65) {
      detail += ` Long-term is strong (${rounded(row.longTerm)}) but momentum is weak (${rounded(row.shortTerm)}).`;
    }
    if (row.pnlPct >= 25) detail += ` Up ${row.pnlPct.toFixed(1)}% — consider protecting part of the gain.`;
    if (row.pnlPct <= -25) detail += ` Down ${Math.abs(row.pnlPct).toFixed(1)}% — review the thesis before averaging down.`;
  } else {
    detail = `Overall ${overall}/100 (${row.overallLabel}); long-term ${scoreText(row.longTerm)}, short-term ${scoreText(row.shortTerm)}. Review or trim the position and avoid averaging down.`;
    if (row.pnlPct >= 20) detail += ` Up ${row.pnlPct.toFixed(1)}% — consider protecting gains on strength.`;
    if (row.pnlPct <= -20) detail += ` Down ${Math.abs(row.pnlPct).toFixed(1)}% — check the thesis for an exit plan.`;
  }
  return {
    id: `holding-${row.symbol}`,
    kind: row.action === 'Buy' ? 'buy' : row.action === 'Sell' ? 'sell' : 'hold',
    symbol: row.symbol,
    title: `${row.symbol} — ${row.name}`,
    detail: `${detail}${altText}`,
  };
}

function portfolioSuggestions(
  view: PortfolioView,
  rowAlternatives: Map<string, PortfolioAlternative | null>,
): PortfolioSuggestion[] {
  const suggestions: PortfolioSuggestion[] = [];
  const combined = view.holdings
    .map((row) => ({ row, suggestion: conciseHoldingSuggestion(row, rowAlternatives.get(row.symbol) ?? null) }))
    .sort((a, b) => {
      const priority: Record<PortfolioAction, number> = { Sell: 0, Hold: 1, Buy: 2 };
      const diff = priority[a.row.action] - priority[b.row.action];
      if (diff !== 0) return diff;
      if (a.row.action === 'Buy') return (b.row.overall ?? -1) - (a.row.overall ?? -1);
      return (a.row.overall ?? 999) - (b.row.overall ?? 999);
    });
  for (const item of combined) suggestions.push(item.suggestion);

  const sortedByWeight = [...view.holdings].sort((a, b) => b.weightPct - a.weightPct);
  const top = sortedByWeight[0];
  if (top && top.weightPct >= 10) {
    suggestions.push({
      id: 'portfolio-largest-position',
      kind: 'rebalance',
      symbol: top.symbol,
      title: `Largest position is ${top.symbol} at ${top.weightPct.toFixed(1)}% of value`,
      detail: `${top.name} is the biggest holding and the model check is ${top.action} (${scoreText(top.overall)}/100). Review position size before adding more and cap fresh money to it.`,
    });
  }
  const topFiveWeight = sortedByWeight.slice(0, 5).reduce((sum, row) => sum + row.weightPct, 0);
  if (sortedByWeight.length >= 5 && topFiveWeight >= 40) {
    suggestions.push({
      id: 'portfolio-top-five',
      kind: 'rebalance',
      title: `Top 5 holdings make up ${topFiveWeight.toFixed(1)}% of value`,
      detail: `${sortedByWeight
        .slice(0, 5)
        .map((row) => row.symbol)
        .join(', ')} dominate the portfolio. Keep an eye on single-stock concentration when deploying fresh money.`,
    });
  }
  const sector = view.sectors[0];
  if (sector && sector.weightPct >= 25) {
    suggestions.push({
      id: 'portfolio-sector-concentration',
      kind: 'rebalance',
      title: `${sector.sector} is ${sector.weightPct.toFixed(1)}% of the portfolio`,
      detail: `The largest sector bets are ${view.sectors
        .slice(0, 3)
        .map((item) => `${item.sector} ${item.weightPct.toFixed(1)}%`)
        .join(', ')}. Diversify across sectors if this weight is unintended.`,
    });
  }

  const deepLosses = view.holdings.filter((row) => row.pnlPct <= -25);
  if (deepLosses.length) {
    suggestions.push({
      id: 'portfolio-deep-losses',
      kind: 'review',
      title: `Thesis check on ${deepLosses.length} position${deepLosses.length === 1 ? '' : 's'} down over 25%`,
      detail: `${deepLosses
        .map(
          (row) =>
            `${row.symbol} (${fmtPct(row.pnlPct)}, ${row.action} ${scoreText(row.overall)})`,
        )
        .join('; ')} are deep in loss. Review the original reason for owning them; avoid averaging down unless the model check is Buy and the position size is modest.`,
    });
  }

  const profitableNonBuys = view.holdings.filter(
    (row) => row.pnlPct >= 25 && row.action !== 'Buy',
  );
  if (profitableNonBuys.length) {
    suggestions.push({
      id: 'portfolio-protect-gains',
      kind: 'review',
      title: `Protect gains in ${profitableNonBuys.length} profitable Hold/Sell position${profitableNonBuys.length === 1 ? '' : 's'}`,
      detail: `${profitableNonBuys
        .map((row) => `${row.symbol} (${fmtPct(row.pnlPct)}, ${row.action})`)
        .join('; ')} are up 25% or more but are not in the Buy band. Consider booking part of the gain or using a trailing stop while momentum cools.`,
    });
  }

  const missing = view.holdings.filter((row) => !row.hasModelScore || row.pricedAtCost);
  if (missing.length) {
    suggestions.push({
      id: 'portfolio-missing-data',
      kind: 'review',
      title: `${missing.length} holding${missing.length === 1 ? '' : 's'} with incomplete market data`,
      detail: `${missing
        .map((row) => `${row.symbol}${!row.hasModelScore ? ' (no score)' : ''}${row.pricedAtCost ? ' (valued at cost)' : ''}`)
        .join(', ')}. Review after live quotes and published scores cover them.`,
    });
  }
  return suggestions;
}

function buildOverview(view: PortfolioView, analysisRows: PortfolioHoldingAnalysis[]): string[] {
  const n = view.holdings.length;
  const paragraphs: string[] = [];
  const topByWeight = [...view.holdings].sort((a, b) => b.weightPct - a.weightPct);
  const topThreeWeight = topByWeight.slice(0, 3).reduce((sum, row) => sum + row.weightPct, 0);
  const topSector = view.sectors[0];
  const priced = view.holdings.filter((row) => row.price != null);
  const best = priced.length ? priced.reduce((a, b) => (b.pnlPct > a.pnlPct ? b : a)) : null;
  const worst = priced.length ? priced.reduce((a, b) => (b.pnlPct < a.pnlPct ? b : a)) : null;

  paragraphs.push(
    `This portfolio holds ${n} ${n === 1 ? 'stock' : 'stocks'} worth ${money(view.currentValue)} against ${money(view.invested)} invested — an unrealised ${view.pnl >= 0 ? 'gain' : 'loss'} of ${money(Math.abs(view.pnl))} (${fmtPct(view.pnlPct)})${view.dayChange != null ? `, with today’s move at ${signedMoney(view.dayChange)} (${view.dayChangePct == null ? '—' : fmtPct(view.dayChangePct)})` : ''}.${best && worst ? ` Best performer: ${best.symbol} ${fmtPct(best.pnlPct)}; weakest: ${worst.symbol} ${fmtPct(worst.pnlPct)}.` : ''}`,
  );

  paragraphs.push(
    `The value-weighted model score is ${scoreText(view.overall)}/100 (${view.overallLabel}), with short-term technical ${scoreText(view.shortTerm)}/100 (${view.shortTermLabel}) and long-term fundamental ${scoreText(view.longTerm)}/100 (${view.longTermLabel}). Across the book the model reads ${view.actionCounts.buy} Buy, ${view.actionCounts.hold} Hold and ${view.actionCounts.sell} Sell${view.scoredHoldings < n ? `; ${view.scoredHoldings} of ${n} holdings have a complete model score` : ''}.`,
  );

  if (topByWeight[0]) {
    paragraphs.push(
      `Concentration: ${topByWeight[0].symbol} is the largest holding at ${topByWeight[0].weightPct.toFixed(1)}% of value and the top three are ${topThreeWeight.toFixed(1)}%${topSector ? `; the largest sector is ${topSector.sector} at ${topSector.weightPct.toFixed(1)}%` : ''}.${view.sectors.length > 1 ? ` The top sectors are ${view.sectors
        .slice(0, 3)
        .map((item) => `${item.sector} ${item.weightPct.toFixed(1)}%`)
        .join(', ')}.` : ''}`,
    );
  }

  if (view.shortTerm != null && view.longTerm != null) {
    const diff = view.longTerm - view.shortTerm;
    const weakMomentum = analysisRows.filter(
      (item) =>
        item.components.find((c) => c.key === 'fundamental')?.score != null &&
        item.components.find((c) => c.key === 'technical')?.score != null &&
        (item.components.find((c) => c.key === 'fundamental')?.score ?? 0) >= 60 &&
        (item.components.find((c) => c.key === 'technical')?.score ?? 100) < 45,
    );
    if (diff >= 10) {
      paragraphs.push(
        `Horizon read: long-term quality (${scoreText(view.longTerm)}) is stronger than short-term momentum (${scoreText(view.shortTerm)}). This is a long-term book with near-term technical weakness${weakMomentum.length ? `; ${weakMomentum
          .map((item) => item.symbol)
          .join(', ')} combine a long-term score of 60+ with short-term momentum below 45` : ''}.`,
      );
    } else if (diff <= -10) {
      paragraphs.push(
        `Horizon read: short-term momentum (${scoreText(view.shortTerm)}) is stronger than long-term fundamentals (${scoreText(view.longTerm)}). Treat the book as tactical until long-term scores improve.`,
      );
    } else {
      paragraphs.push(
        `Horizon read: short-term momentum (${scoreText(view.shortTerm)}) and long-term fundamentals (${scoreText(view.longTerm)}) are broadly balanced.`,
      );
    }
  }

  const sellRows = view.holdings.filter((row) => row.action === 'Sell');
  if (sellRows.length) {
    const sellWeight = sellRows.reduce((sum, row) => sum + row.weightPct, 0);
    paragraphs.push(
      `Sell-rated holdings: ${sellRows
        .map((row) => `${row.symbol} (${scoreText(row.overall)}/100)`)
        .join(', ')} — ${sellWeight.toFixed(1)}% of portfolio value. These are the first candidates for trimming or replacement.`,
    );
  }
  const missingInputs = analysisRows.filter((item) => item.overall == null).map((item) => item.symbol);
  if (missingInputs.length) {
    paragraphs.push(
      `Data gaps: ${missingInputs.join(', ')} ${missingInputs.length === 1 ? 'does' : 'do'} not have a complete model score yet; ${missingInputs.length === 1 ? 'it is' : 'they are'} treated as Hold until inputs arrive.`,
    );
  }
  return paragraphs;
}

export function buildPortfolioAnalysis(
  view: PortfolioView,
  context: PortfolioAnalysisContext,
): PortfolioAnalysis {
  const heldSymbols = new Set(view.holdings.map((row) => row.symbol));
  const candidates = buildCandidates(context, heldSymbols);
  const techBySymbol = new Map<string, TechRow>();
  for (const row of context.techRows) {
    const symbol = row.symbol.trim().toUpperCase();
    if (symbol) techBySymbol.set(symbol, row);
  }
  const rowAlternatives = new Map<string, PortfolioAlternative | null>();
  const holdings: PortfolioHoldingAnalysis[] = view.holdings.map((row) => {
    const analysis = context.fundamentals[row.symbol];
    const techRow = techBySymbol.get(row.symbol);
    const news = context.newsBySymbol[row.symbol] ?? [];
    const components = componentNotes(row, analysis, techRow, news);
    const alternative = pickAlternative(row, candidates);
    rowAlternatives.set(row.symbol, alternative);
    const { strengths, watchouts } = buildStrengthsAndWatchouts(row, analysis, components);
    return {
      symbol: row.symbol,
      name: row.name,
      sector: row.sector,
      action: row.action,
      overall: rounded(row.overall),
      overallLabel: row.overallLabel,
      weightPct: row.weightPct,
      summary: buildSummary(row, analysis, techRow, news),
      strengths,
      watchouts,
      actionDetail: buildActionDetail(row),
      components,
      alternative,
    };
  });

  return {
    overview: buildOverview(view, holdings),
    suggestions: portfolioSuggestions(view, rowAlternatives),
    holdings,
  };
}
