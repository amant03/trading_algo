import assert from 'node:assert/strict';
import {
  agencyCreditNote,
  balanceSheetCredit,
  grahamNumberFrom,
  guidanceFromAnalysis,
  insightComparisonUrl,
  mergeAnalysisEntry,
  overallScoreLabel,
  scoreReadout,
  OVERALL_WEIGHTS,
  weightedOverallScore,
  newsTonePercent,
  stableNewsTone,
  type KeyValueStore,
} from './insightScore.ts';
import type { StockAnalysis } from '../types.ts';

function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

const bull = { title: 'Reliance profit jumps on record refining' };
const bear = { title: 'Reliance shares plunge after guidance warning' };

assert.equal(newsTonePercent([bull, bear, bull]), newsTonePercent([bear, bull]));
assert.equal(newsTonePercent([]), null);

const store = memoryStore();
const first = stableNewsTone('ETERNAL', [bull, bull, bear], store, 1_000);
const second = stableNewsTone('ETERNAL', [bear, bear, bear, bear], store, 2_000);
assert.equal(second, first, 'a reload with a different headline set must not move the tone');
assert.equal(stableNewsTone('ETERNAL', [bull], store, 1_000 + 13 * 60 * 60 * 1000), newsTonePercent([bull]));

assert.equal(balanceSheetCredit(0.01, null)?.score, 70);
assert.match(balanceSheetCredit(0.01, null)?.note ?? '', /Balance-sheet credit proxy/);
assert.equal(balanceSheetCredit(null, null), null);
assert.match(agencyCreditNote([{ agency: 'ICRA', rating: 'AAA', outlook: 'Stable' }]), /ICRA AAA · Stable/);
assert.match(agencyCreditNote([{ agency: 'CARE', rating: 'AA+', outlook: null }]), /outlook not in the filing/);

const scanned = guidanceFromAnalysis({
  management: {
    score: 41,
    grade: 'B-',
    thesis: '',
    founders: [],
    checks: [],
    cases: [],
    updatedAt: '',
  },
  metrics: { promoterHolding: 0 } as StockAnalysis['metrics'],
});
assert.equal(scanned.score, 41);
assert.match(scanned.note, /Management scan B-/);

const promoterOnly = guidanceFromAnalysis({
  management: null,
  metrics: { promoterHolding: 62 } as StockAnalysis['metrics'],
});
assert.equal(promoterOnly.score, 62);
assert.match(promoterOnly.note, /litigation scan not on file/);
assert.equal(
  guidanceFromAnalysis({ management: null, metrics: { promoterHolding: 0 } as StockAnalysis['metrics'] }).score,
  null,
);

const published = {
  management: { score: 41, grade: 'B-' },
  verdict: { score: 50, grade: 'B', rating: 'Hold' as const },
  peers: [{ symbol: 'CIPLA', name: 'Cipla', industry: 'Pharmaceuticals', sector: 'Healthcare' }],
};
const rebuilt = mergeAnalysisEntry(published, {
  management: null,
  verdict: { score: 52, grade: 'B', rating: 'Hold' as const },
  peers: [],
});
assert.equal(rebuilt.management?.score, 41, 'a live rebuild must not wipe the management scan');
assert.equal(rebuilt.verdict.score, 50, 'a one or two point model wobble must not change the published score');
assert.equal(rebuilt.peers[0]?.symbol, 'CIPLA', 'a live rebuild with no peers must keep the published peers');

const rerated = mergeAnalysisEntry(published, {
  management: { score: 41, grade: 'B-' },
  verdict: { score: 76, grade: 'A', rating: 'Strong Buy' as const },
  peers: [{ symbol: 'SUNPHARMA', name: null, industry: 'Pharmaceuticals', sector: 'Healthcare' }],
});
assert.equal(rerated.verdict.score, 76);
assert.equal(rerated.peers[0]?.symbol, 'SUNPHARMA', 'fresh peers win over published peers');

const degradedPeers = mergeAnalysisEntry(published, {
  management: null,
  verdict: { score: 52, grade: 'B', rating: 'Hold' as const },
  peers: [{ symbol: 'SUNPHARMA', name: null, industry: null, sector: 'large' }],
});
assert.equal(degradedPeers.peers[0]?.symbol, 'CIPLA', 'industry-less live peers must not replace published peers');

// Background fill keeps the published model even when the relay's numbers move.
const filled = mergeAnalysisEntry(
  {
    ...published,
    screens: { buffett: { score: 60 } },
    opinion: { horizon: 'lt', stance: 'HOLD', conviction: 50, thesis: 'Published', risks: [] },
  },
  {
    management: { score: 20, grade: 'D' },
    verdict: { score: 78, grade: 'A', rating: 'Strong Buy' as const },
    peers: [{ symbol: 'TCS', name: 'TCS', industry: 'IT', sector: 'IT' }],
    screens: { buffett: { score: 20 } },
    opinion: { horizon: 'lt', stance: 'BUY', conviction: 90, thesis: 'Live', risks: [] },
  },
  { preserveVerdict: true },
);
assert.equal(filled.verdict.score, 50, 'background fill keeps the published score');
assert.equal(filled.management?.score, 41, 'background fill keeps the published management scan');
assert.equal(filled.peers[0]?.symbol, 'CIPLA', 'background fill keeps published peers');
assert.equal(filled.screens?.buffett.score, 60, 'background fill keeps published screens');
assert.equal(filled.opinion?.thesis, 'Published', 'background fill keeps the published opinion');

// A background fill that brings real ROE/debt for an entry that flagged them
// missing must replace the stale screens, verdict and opinion.
const incomplete = {
  ...published,
  metrics: { roe: null, debtToEquity: null },
  verdict: { score: 50, grade: 'B', rating: 'Hold' as const },
  screens: {
    buffett: { score: 50, grade: 'C', thesis: 'Missing inputs', flags: ['ROE data missing', 'debt data missing'] },
  } as never,
  opinion: { horizon: 'lt' as const, stance: 'HOLD' as const, conviction: 40, thesis: 'Stale', risks: [] },
};
const healed = mergeAnalysisEntry(
  incomplete,
  {
    ...incomplete,
    metrics: { roe: 24.5, debtToEquity: 0.04 },
    verdict: { score: 72, grade: 'A', rating: 'Buy' as const },
    screens: {
      buffett: { score: 80, grade: 'A', thesis: 'Quality', flags: ['ROE 24.5% — exceptional', 'D/E 0.04 — low leverage'] },
    } as never,
    opinion: { horizon: 'lt' as const, stance: 'BUY' as const, conviction: 70, thesis: 'Fresh', risks: [] },
  },
  { preserveVerdict: true },
);
assert.equal(healed.screens?.buffett?.score, 80, 'resolved missing-data screens replace stale ones');
assert.equal(healed.verdict.score, 72, 'resolved verdict replaces the stale missing-data verdict');
assert.equal(healed.opinion?.thesis, 'Fresh');
assert.equal(healed.management?.score, 41, 'management scan still survives the fill');

// A background relay built from Yahoo (zeros/nulls, standalone/partial
// statements) must not wipe or zero the published consolidated ratios.
const preserved = mergeAnalysisEntry(
  {
    ...published,
    price: 3183.7,
    marketCap: 1113200000000,
    metrics: { pe: 72.9, roe: 50.5, roce: 67.8, eps: 30.89, dividendYield: 0.13, revenueGrowth: 39.3 },
    financials: {
      defaultView: 'standalone',
      views: { standalone: { pl: { years: ['2025-09-30'], rows: [] } } },
      finology: null,
    } as never,
  },
  {
    ...published,
    price: 3307.9,
    marketCap: 1178011041792,
    metrics: { pe: null, roe: 0, roce: 0, eps: 50.01, dividendYield: 0, revenueGrowth: 30.9, bookValue: 0 },
    financials: {
      defaultView: 'consolidated',
      views: { consolidated: { pl: { years: [], rows: [] } } },
      finology: null,
    } as never,
  },
  { preserveVerdict: true },
);
const preservedMetrics = (preserved as { metrics?: Record<string, number | null> }).metrics;
assert.equal(preservedMetrics?.pe, 72.9, 'published P/E survives a relay null');
assert.equal(preservedMetrics?.roe, 50.5, 'published ROE survives a relay zero');
assert.equal(preservedMetrics?.roce, 67.8, 'published ROCE survives a relay zero');
assert.equal(preservedMetrics?.dividendYield, 0.13, 'published yield survives a relay zero');
assert.equal(preservedMetrics?.eps, 30.89, 'published EPS survives a relay override');
assert.equal((preserved as { price?: number }).price, 3183.7, 'published price survives a background fill');
assert.equal(
  (preserved as { financials?: { views?: Record<string, unknown> } }).financials?.views?.standalone != null,
  true,
  'published statements survive a partial relay row',
);

assert.equal(overallScoreLabel(37), 'Sell');
assert.equal(overallScoreLabel(58), 'Buy');
assert.equal(overallScoreLabel(20), 'Strong Sell');

// Missing inputs are reweighted instead of pulling the mean toward zero.
const fullOverall = weightedOverallScore([
  { score: 80, weight: OVERALL_WEIGHTS.technical },
  { score: 60, weight: OVERALL_WEIGHTS.fundamental },
  { score: 50, weight: OVERALL_WEIGHTS.credit },
  { score: 70, weight: OVERALL_WEIGHTS.news },
  { score: 40, weight: OVERALL_WEIGHTS.guidance },
  { score: 65, weight: OVERALL_WEIGHTS.sector },
]);
assert.equal(fullOverall.weight, 100);
assert.equal(fullOverall.score, 64);
const partialOverall = weightedOverallScore([
  { score: 80, weight: OVERALL_WEIGHTS.technical },
  { score: 60, weight: OVERALL_WEIGHTS.fundamental },
  { score: null, weight: OVERALL_WEIGHTS.credit },
]);
assert.equal(partialOverall.weight, 45);
assert.equal(partialOverall.score, 69);
assert.deepEqual(weightedOverallScore([{ score: null, weight: 20 }]), { score: null, weight: 0 });

assert.deepEqual(scoreReadout(64.4), { value: '64', label: 'Buy' });
assert.deepEqual(scoreReadout(null), { value: '—', label: 'No read' });
assert.equal(grahamNumberFrom({ eps: 10, bookValue: 40 }), Math.sqrt(22.5 * 10 * 40));
assert.equal(grahamNumberFrom({ eps: -1, bookValue: 40 }), null);
assert.equal(grahamNumberFrom({ eps: 10, bookValue: null }), null);
assert.equal(insightComparisonUrl('overall'), '/screener?view=insights');
assert.equal(insightComparisonUrl('long'), '/screener?view=insights&horizon=long');
assert.equal(insightComparisonUrl('short'), '/screener?view=insights&horizon=short');

console.log('insightScore: ok');
