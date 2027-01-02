import assert from 'node:assert/strict';
import {
  buildPortfolioAnalysis,
  sectorGroup,
  type PortfolioAnalysisContext,
} from './portfolioAnalysis.ts';
import { buildPortfolioView, type PortfolioHolding } from './portfolio.ts';
import { SAMPLE_PORTFOLIOS } from './samplePortfolios.ts';
import { overallScoreLabel } from './insightScore.ts';
import type { StockAnalysis } from '../types.ts';
import type { TechRow } from './lenses.ts';
import type { SectorAnalysis } from './sectorAnalysis.ts';
import type { LongTermShiftStock } from './longTermShifts.ts';

const holding = (symbol: string, quantity: number, avgBuyPrice: number): PortfolioHolding => ({
  symbol,
  quantity,
  avgBuyPrice,
  addedAt: 1,
  updatedAt: 1,
});

function analysisOf(
  symbol: string,
  verdictScore: number,
  extra: Record<string, unknown> = {},
): StockAnalysis {
  return {
    symbol,
    name: `${symbol} Ltd`,
    sector: 'Industrials',
    price: 100,
    marketCap: 50_000_000_000,
    metrics: {},
    financials: null,
    screens: {},
    management: null,
    peers: [],
    reports: null,
    opinion: null,
    verdict: {
      score: verdictScore,
      grade: verdictScore >= 70 ? 'A' : verdictScore >= 50 ? 'B' : 'C',
      rating: overallScoreLabel(verdictScore),
      fairValueMid: null,
      fairValueLow: null,
      fairValueHigh: null,
      marginOfSafety: 0,
      targetMean: null,
      analysts: null,
      summary: '',
    },
    ...extra,
  } as unknown as StockAnalysis;
}

function techOf(symbol: string, techScore: number, extra: Record<string, unknown> = {}): TechRow {
  return {
    symbol,
    name: `${symbol} Ltd`,
    sector: 'Industrials',
    price: 100,
    changePct: null,
    techScore,
    rating: techScore >= 70 ? 'Strong Buy' : techScore >= 58 ? 'Buy' : techScore >= 45 ? 'Neutral' : 'Sell',
    buy: 8,
    neutral: 5,
    sell: 4,
    ...extra,
  } as TechRow;
}

// ---- permanent sample portfolio 1 ---------------------------------------

assert.equal(SAMPLE_PORTFOLIOS.length, 1);
const sample = SAMPLE_PORTFOLIOS[0]!;
assert.equal(sample.id, 'sample-1');
assert.equal(sample.name, 'Sample portfolio 1');
assert.equal(sample.holdings.length, 21, 'sample portfolio 1 holds all 21 stocks from the review');
const expected: [string, number, number][] = [
  ['MAHABANK', 2596, 75.58],
  ['JSWENERGY', 231, 491.56],
  ['MUTHOOTFIN', 41, 2948.65],
  ['SHRIRAMFIN', 119, 916.04],
  ['HCLTECH', 56, 1431.01],
  ['WAAREEENER', 40, 2785.27],
  ['ICICIBANK', 43, 1279.94],
  ['COFORGE', 30, 1833.1],
  ['SONACOMS', 62, 1028.7],
  ['MGL', 53, 1372.27],
  ['COALINDIA', 146, 430.06],
  ['ACE', 42, 1218.9],
  ['ADANIPOWER', 250, 136.28],
  ['HAL', 8, 4500.88],
  ['LUPIN', 20, 2400.8],
  ['GODFRYPHLP', 22, 2274.87],
  ['AXISBANK', 22, 1160.7],
  ['BDL', 21, 1325],
  ['RELIANCE', 12, 1510.95],
  ['TMCV', 32, 295.92],
  ['INFY', 1, 1695.35],
];
assert.equal(new Set(sample.holdings.map((row) => row.symbol)).size, 21, 'sample symbols are unique');
for (const [symbol, quantity, avgBuyPrice] of expected) {
  const row = sample.holdings.find((item) => item.symbol === symbol);
  assert.ok(row, `${symbol} is saved in sample portfolio 1`);
  assert.equal(row.quantity, quantity, `${symbol} quantity matches the saved portfolio`);
  assert.equal(row.avgBuyPrice, avgBuyPrice, `${symbol} average buy price matches the saved portfolio`);
  assert.ok(row.name && row.sector, `${symbol} keeps a fallback name and sector`);
}

// ---- analyzer fixtures ----------------------------------------------------

const sectorAnalysis = {
  asOf: '2027-01-02',
  generatedAt: '2027-01-02',
  sectors: [
    { slug: 'psu-banks', name: 'PSU Banks', rotationScore: 0, rsScore: 0, quadrant: 'Improving' },
    { slug: 'power', name: 'Power', rotationScore: 30, rsScore: 1, quadrant: 'Leading' },
    { slug: 'pharma', name: 'Pharma', rotationScore: 0, rsScore: 0, quadrant: 'Improving' },
    { slug: 'it', name: 'IT', rotationScore: 0, rsScore: 0, quadrant: 'Improving' },
    { slug: 'special', name: 'Special', rotationScore: 100, rsScore: 3, quadrant: 'Leading' },
  ],
  symbolSectors: {
    MAHA: 'psu-banks',
    ALT1: 'psu-banks',
    ALT1B: 'psu-banks',
    POWER: 'power',
    ALT2: 'power',
    LOSS: 'pharma',
    ALT4: 'pharma',
    TINY: 'it',
    ALT3: 'it',
    TOP: 'special',
    ALT5: 'special',
  },
} as unknown as SectorAnalysis;

const baseFundamentals: Record<string, StockAnalysis> = {
  MAHA: analysisOf('MAHA', 30, {
    name: 'Maha Bank',
    sector: 'PSU Banks',
    price: 120,
    metrics: { roe: 4, debtToEquity: 2, pe: 8, netMargin: 9 },
  }),
  POWER: analysisOf('POWER', 75, {
    name: 'Power Co',
    sector: 'Power',
    price: 400,
    metrics: { roe: 18, debtToEquity: 0.8, pe: 20, netMargin: 16 },
  }),
  LOSS: analysisOf('LOSS', 45, {
    name: 'Loss Pharma',
    sector: 'Pharma',
    price: 500,
    metrics: { roe: 10, debtToEquity: 0.5, pe: 30, netMargin: 8 },
  }),
  TINY: analysisOf('TINY', 80, { name: 'Tiny IT', sector: 'IT', price: 100 }),
  ALT1: analysisOf('ALT1', 85, { name: 'Alt Bank', sector: 'PSU Banks', price: 200 }),
  ALT1B: analysisOf('ALT1B', 75, { name: 'Alt Bank B', sector: 'PSU Banks', price: 150 }),
  ALT2: analysisOf('ALT2', 90, { name: 'Alt Power', sector: 'Power', price: 300 }),
  ALT3: analysisOf('ALT3', 90, { name: 'Alt IT', sector: 'IT', price: 200 }),
  ALT4: analysisOf('ALT4', 72, { name: 'Alt Pharma', sector: 'Pharma', price: 250 }),
};

const baseTech: TechRow[] = [
  techOf('MAHA', 30),
  techOf('POWER', 70),
  techOf('LOSS', 40),
  techOf('TINY', 85),
  techOf('ALT1', 80),
  techOf('ALT2', 85),
  techOf('ALT3', 85),
];

function trendOf(
  symbol: string,
  score: number,
  extra: Record<string, unknown> = {},
): LongTermShiftStock {
  return {
    symbol,
    name: `${symbol} Ltd`,
    sector: 'Industrials',
    sectorSlug: 'industrials',
    marketCap: null,
    longTermShiftScore: score,
    earningPotential: 80,
    earningsRead: 'Strong growth',
    sectorCycleScore: 60,
    newsImpactScore: 55,
    managementScore: 70,
    managementGrade: 'A',
    managementPenalty: 0,
    managementIssues: [],
    ratings: { quality: 80, growth: 75, valuation: 50, overall: 80 },
    reasons: ['Sector cycle supportive'],
    risks: ['Valuation is not cheap'],
    ...extra,
  } as unknown as LongTermShiftStock;
}

const context: PortfolioAnalysisContext = {
  fundamentals: baseFundamentals,
  techRows: baseTech,
  sectorAnalysis,
  newsBySymbol: {},
  creditRatings: null,
  instruments: [],
  universe: [],
  longTermShifts: {
    MAHA: trendOf('MAHA', 42, {
      earningsRead: 'Strong growth · quality 100 · valuation 72',
      risks: ['Management: 9 criminal-flagged headlines'],
    }),
    POWER: trendOf('POWER', 78),
    LOSS: trendOf('LOSS', 35),
    TINY: trendOf('TINY', 70),
  },
};

const view = buildPortfolioView(
  [holding('MAHA', 100, 100), holding('POWER', 10, 500), holding('LOSS', 5, 1000), holding('TINY', 1, 100)],
  { ...context },
);
const analysis = buildPortfolioAnalysis(view, context);

assert.equal(analysis.holdings.length, 4, 'analysis covers every holding');
assert.ok(analysis.overview.length >= 3, 'portfolio overview has multiple paragraphs');
assert.match(analysis.overview[0] ?? '', /4 stocks/, 'overview describes the book');
assert.match(analysis.overview.join(' '), /model score/, 'overview explains the weighted model score');
assert.match(analysis.overview.join(' '), /MAHA/, 'overview calls out the largest holding');
assert.match(analysis.overview.join(' '), /Long-term trend read/, 'overview includes the long-term trend read');

const mahaView = view.holdings.find((row) => row.symbol === 'MAHA')!;
assert.equal(mahaView.action, 'Sell');
const mahaAnalysis = analysis.holdings.find((item) => item.symbol === 'MAHA')!;
assert.equal(mahaAnalysis.action, 'Sell');
assert.equal(mahaAnalysis.components.length, 6, 'every holding shows all six score inputs');
assert.match(mahaAnalysis.summary, /overall model score/i);
assert.match(mahaAnalysis.summary, /Long-term trend reads 42\/100/);
assert.match(mahaAnalysis.summary, /You hold 100 shares/);
assert.match(mahaAnalysis.actionDetail, /Sell/);
assert.equal(mahaAnalysis.longTermTrend?.score, 42);
assert.equal(mahaAnalysis.longTermTrend?.label, 'Mixed');
assert.ok(mahaAnalysis.watchouts.some((point) => /criminal-flagged/.test(point)), 'trend risk appears in watch-outs');
assert.ok(mahaAnalysis.strengths.length + mahaAnalysis.watchouts.length > 0);
assert.ok(mahaAnalysis.alternative, 'a weak holding gets a better alternative');
assert.equal(mahaAnalysis.alternative?.symbol, 'ALT1', 'same-sector higher-scoring peer wins');
assert.equal(mahaAnalysis.alternative?.sameSector, true);
assert.equal(mahaAnalysis.alternative?.better, true);
assert.equal(mahaAnalysis.alternative?.action, 'Buy');
assert.match(mahaAnalysis.alternative?.reason ?? '', /Higher overall score/);
assert.match(mahaAnalysis.alternative?.reason ?? '', /long-term trend/);
assert.equal(mahaAnalysis.weightPct, view.holdings.find((row) => row.symbol === 'MAHA')!.weightPct);

const powerAnalysis = analysis.holdings.find((item) => item.symbol === 'POWER')!;
assert.equal(powerAnalysis.action, 'Buy');
assert.equal(powerAnalysis.alternative, null, 'a genuinely good holding is not given a forced alternative');
assert.match(powerAnalysis.alternativeNote, /No switch needed/);
assert.equal(powerAnalysis.longTermTrend?.score, 78);
assert.equal(powerAnalysis.longTermTrend?.label, 'Strong tailwind');

const tinyAnalysis = analysis.holdings.find((item) => item.symbol === 'TINY')!;
assert.equal(tinyAnalysis.alternative, null, 'a strong Buy holding is not replaced for the sake of it');
assert.match(tinyAnalysis.alternativeNote, /No switch needed/);
assert.match(tinyAnalysis.summary, /overall model score/i);

const lossAnalysis = analysis.holdings.find((item) => item.symbol === 'LOSS')!;
assert.ok(lossAnalysis.watchouts.some((point) => /Position down/.test(point)), 'deep loss is a watch-out');
assert.equal(lossAnalysis.alternative?.symbol, 'ALT4');
assert.equal(lossAnalysis.longTermTrend?.score, 35);

// Suggestions are populated for every holding and include portfolio-level items.
assert.ok(analysis.suggestions.length > view.holdings.length);
for (const row of view.holdings) {
  assert.ok(
    analysis.suggestions.some((suggestion) => suggestion.symbol === row.symbol),
    `${row.symbol} has an action suggestion`,
  );
}
assert.ok(
  analysis.suggestions.some((suggestion) => suggestion.symbol === 'MAHA' && suggestion.kind === 'sell'),
  'sell suggestions are tagged',
);
assert.ok(
  analysis.suggestions.some((suggestion) => suggestion.symbol === 'POWER' && suggestion.kind === 'buy'),
  'buy suggestions are tagged',
);
assert.ok(
  analysis.suggestions.some((suggestion) => suggestion.kind === 'rebalance' && /Largest position/.test(suggestion.title)),
  'largest position triggers a rebalance suggestion',
);
assert.ok(
  analysis.suggestions.some((suggestion) => suggestion.kind === 'review' && /down over 25%/.test(suggestion.title)),
  'deep loss triggers a thesis-check suggestion',
);
assert.ok(
  analysis.suggestions.some((suggestion) => suggestion.id === 'portfolio-weak-long-term-trend'),
  'weak long-term trends trigger a review suggestion',
);
assert.ok(
  analysis.suggestions.find((suggestion) => suggestion.symbol === 'MAHA')?.detail.includes('Alternative: ALT1'),
  'holding suggestion includes the alternative',
);
assert.match(
  analysis.suggestions.find((suggestion) => suggestion.symbol === 'POWER')?.detail ?? '',
  /No switch needed/,
  'strong-holding suggestion says no switch is needed',
);

// Held symbols are never returned as alternatives.
const excludedContext: PortfolioAnalysisContext = {
  ...context,
  fundamentals: {
    ...baseFundamentals,
    TOP: analysisOf('TOP', 100, { name: 'Top Corp', sector: 'Special', price: 100 }),
  },
  techRows: [...baseTech, techOf('TOP', 100)],
};
const excludedView = buildPortfolioView(
  [holding('MAHA', 100, 100), holding('ALT1', 10, 100)],
  { ...excludedContext },
);
const excludedAnalysis = buildPortfolioAnalysis(excludedView, excludedContext);
const excludedMaha = excludedAnalysis.holdings.find((item) => item.symbol === 'MAHA')!;
assert.notEqual(excludedMaha.alternative?.symbol, 'ALT1', 'held symbols are excluded from alternatives');
assert.equal(excludedMaha.alternative?.symbol, 'ALT1B', 'next same-sector peer is used');

// A top-scoring quality stock gets no forced alternative; it explains why no switch is needed.
const topView = buildPortfolioView([holding('TOP', 10, 100)], { ...excludedContext });
const topAnalysis = buildPortfolioAnalysis(topView, excludedContext);
const topRow = topAnalysis.holdings[0]!;
assert.equal(topRow.action, 'Buy');
assert.equal(topRow.alternative, null, 'top-scoring stock gets no forced alternative');
assert.match(topRow.alternativeNote, /No switch needed/);

// Weak holding with only lower-scoring same-sector/no related candidate gets an honest no-switch note.
const weakFundamentals: PortfolioAnalysisContext = {
  fundamentals: {
    WEAK: analysisOf('WEAK', 30, { name: 'Weak Ltd', sector: 'Paper', price: 100 }),
    SAME: analysisOf('SAME', 48, { name: 'Same Sector', sector: 'Paper', price: 100 }),
    STRONG: analysisOf('STRONG', 95, { name: 'Strong Tech', sector: 'IT', price: 100 }),
  },
  techRows: [techOf('WEAK', 30), techOf('STRONG', 90)],
  sectorAnalysis: null,
  newsBySymbol: {},
  creditRatings: null,
  instruments: [],
  universe: [],
};
const weakView = buildPortfolioView([holding('WEAK', 10, 100)], weakFundamentals);
const weakAnalysis = buildPortfolioAnalysis(weakView, weakFundamentals);
assert.equal(weakAnalysis.holdings[0]?.alternative, null);
assert.match(weakAnalysis.holdings[0]?.alternativeNote ?? '', /No clearly better alternative/);

// A one-stock universe with no other covered names has no alternative and says so.
const singleTech = [techOf('TOP', 100)];
const singleView = buildPortfolioView([holding('TOP', 10, 100)], {
  fundamentals: { TOP: analysisOf('TOP', 100, { name: 'Top Corp', sector: 'Special', price: 100 }) },
  techRows: singleTech,
  sectorAnalysis,
  newsBySymbol: {},
});
const singleAnalysis = buildPortfolioAnalysis(singleView, {
  fundamentals: { TOP: analysisOf('TOP', 100, { name: 'Top Corp', sector: 'Special', price: 100 }) },
  techRows: singleTech,
  sectorAnalysis,
  newsBySymbol: {},
});
assert.equal(singleAnalysis.holdings[0]?.alternative, null, 'no covered candidate yields a null alternative');
assert.match(singleAnalysis.holdings[0]?.alternativeNote ?? '', /No switch needed/);

assert.equal(sectorGroup('PSU Banks'), 'banks');
assert.equal(sectorGroup('Private Banks'), 'banks');
assert.equal(sectorGroup('NBFC'), 'financials');
assert.equal(sectorGroup('IT'), 'technology');
assert.equal(sectorGroup('Oil & Gas'), 'oil-gas');
assert.equal(sectorGroup('Renewables'), 'power');
assert.equal(sectorGroup('Power'), 'power');
assert.equal(sectorGroup('Auto Ancillary'), 'auto');
assert.equal(sectorGroup('Consumer Defensive'), 'consumer');
