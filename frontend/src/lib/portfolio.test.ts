import assert from 'node:assert/strict';
import {
  MAX_PORTFOLIO_HOLDINGS,
  MAX_PORTFOLIO_NOTES,
  buildPortfolioView,
  loadPortfolio,
  mergePortfolioHoldings,
  modelActionForScore,
  normalizePortfolioSymbol,
  portfolioStorageKey,
  removeHolding,
  savePortfolio,
  upsertHolding,
  validateHoldingInput,
  type PortfolioDataContext,
  type PortfolioHolding,
  type PortfolioStorage,
} from './portfolio.ts';
import type { Instrument, Snapshot, StockAnalysis } from '../types.ts';
import type { TechRow } from './lenses.ts';
import type { SectorAnalysis } from './sectorAnalysis.ts';

function memoryStorage(): PortfolioStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

// ---- validation ----------------------------------------------------------

const accepted = validateHoldingInput(
  {
    symbol: ' nse:reliance ',
    quantity: '10',
    avgBuyPrice: '2,450.50',
    buyDate: '2024-01-15',
    notes: '  Core holding  ',
  },
  { now: 1_000 },
);
assert.equal(accepted.ok, true, 'valid holding input is accepted');
assert.deepEqual(accepted.errors, {});
assert.equal(accepted.holding?.symbol, 'RELIANCE', 'symbols normalise to NSE/BSE-free uppercase');
assert.equal(accepted.holding?.quantity, 10);
assert.equal(accepted.holding?.avgBuyPrice, 2450.5, 'thousands separators and prices parse');
assert.equal(accepted.holding?.buyDate, '2024-01-15');
assert.equal(accepted.holding?.notes, 'Core holding', 'notes are trimmed');
assert.equal(accepted.holding?.addedAt, 1_000);
assert.equal(accepted.holding?.updatedAt, 1_000);

const edited = validateHoldingInput(
  { symbol: 'TCS', quantity: 4, avgBuyPrice: 3800 },
  { now: 2_000, previous: accepted.holding },
);
assert.equal(edited.ok, true);
assert.equal(edited.holding?.buyDate, undefined, 'optional fields are omitted when empty');
assert.equal(edited.holding?.notes, undefined);
assert.equal(edited.holding?.addedAt, 1_000, 'editing preserves the original addedAt');
assert.equal(edited.holding?.updatedAt, 2_000, 'editing bumps updatedAt');

const optional = validateHoldingInput(
  { symbol: 'INFY', quantity: 1, avgBuyPrice: 1500, buyDate: '   ', notes: '   ' },
  { now: 500 },
);
assert.equal(optional.ok, true);
assert.equal(optional.holding?.buyDate, undefined, 'blank buy date is not stored');
assert.equal(optional.holding?.notes, undefined, 'blank notes are not stored');

const cases: [Parameters<typeof validateHoldingInput>[0], string, string][] = [
  [{ symbol: '   ', quantity: 1, avgBuyPrice: 100 }, 'symbol', 'empty symbol'],
  [{ symbol: 'bad symbol', quantity: 1, avgBuyPrice: 100 }, 'symbol', 'invalid symbol'],
  [{ symbol: 'RELIANCE;DROP', quantity: 1, avgBuyPrice: 100 }, 'symbol', 'symbol injection'],
  [{ symbol: 'RELIANCE', quantity: 0, avgBuyPrice: 100 }, 'quantity', 'zero quantity'],
  [{ symbol: 'RELIANCE', quantity: -4, avgBuyPrice: 100 }, 'quantity', 'negative quantity'],
  [{ symbol: 'RELIANCE', quantity: 1.5, avgBuyPrice: 100 }, 'quantity', 'fractional quantity'],
  [{ symbol: 'RELIANCE', quantity: 'abc', avgBuyPrice: 100 }, 'quantity', 'non-numeric quantity'],
  [{ symbol: 'RELIANCE', quantity: 1, avgBuyPrice: 0 }, 'avgBuyPrice', 'zero buy price'],
  [{ symbol: 'RELIANCE', quantity: 1, avgBuyPrice: -5 }, 'avgBuyPrice', 'negative buy price'],
  [{ symbol: 'RELIANCE', quantity: 1, avgBuyPrice: 'abc' }, 'avgBuyPrice', 'non-numeric buy price'],
  [{ symbol: 'RELIANCE', quantity: 1, avgBuyPrice: 100, buyDate: '2024-02-30' }, 'buyDate', 'impossible date'],
  [{ symbol: 'RELIANCE', quantity: 1, avgBuyPrice: 100, buyDate: '15-01-2024' }, 'buyDate', 'non-ISO date'],
  [
    { symbol: 'RELIANCE', quantity: 1, avgBuyPrice: 100, notes: 'x'.repeat(MAX_PORTFOLIO_NOTES + 1) },
    'notes',
    'overlong notes',
  ],
];
for (const [input, field, label] of cases) {
  const result = validateHoldingInput(input);
  assert.equal(result.ok, false, `${label} is rejected`);
  assert.ok(result.errors[field as keyof typeof result.errors], `${label} reports the ${field} field`);
  assert.equal(result.holding, undefined);
}

assert.equal(normalizePortfolioSymbol('bse:m&m'), 'M&M');
assert.equal(normalizePortfolioSymbol('  tcs  '), 'TCS');

// ---- persistence ---------------------------------------------------------

assert.equal(portfolioStorageKey(null), 'tradealgo.portfolio.v1.guest');
assert.equal(portfolioStorageKey(7), 'tradealgo.portfolio.v1.u7');

const store = memoryStorage();
const guestHolding = validateHoldingInput(
  { symbol: 'RELIANCE', quantity: 2, avgBuyPrice: 2400 },
  { now: 10 },
).holding as PortfolioHolding;
const userHolding = validateHoldingInput(
  { symbol: 'TCS', quantity: 3, avgBuyPrice: 3700, buyDate: '2023-06-01' },
  { now: 11 },
).holding as PortfolioHolding;

assert.equal(savePortfolio(null, [guestHolding], store, 20), true);
assert.equal(savePortfolio(7, [userHolding], store, 21), true);
assert.deepEqual(loadPortfolio(null, store), [guestHolding], 'guest portfolio loads separately');
assert.deepEqual(loadPortfolio(7, store), [userHolding], 'profile portfolio loads separately');
assert.deepEqual(loadPortfolio(8, store), [], 'another profile starts empty');
assert.equal(
  JSON.parse(store.data.get('tradealgo.portfolio.v1.u7') ?? '{}').version,
  1,
  'stored payload carries a version',
);

const corrupt = memoryStorage();
corrupt.setItem('tradealgo.portfolio.v1.guest', '{not json');
assert.deepEqual(loadPortfolio(null, corrupt), [], 'corrupt storage yields an empty list');

const mixed = memoryStorage();
mixed.setItem(
  'tradealgo.portfolio.v1.guest',
  JSON.stringify({
    holdings: [
      { symbol: 'INFY', quantity: 2, avgBuyPrice: 1400, addedAt: 1, updatedAt: 1 },
      { symbol: 'INFY', quantity: 5, avgBuyPrice: 1450, addedAt: 2, updatedAt: 3 },
      { symbol: 'bad symbol', quantity: 1, avgBuyPrice: 10 },
      { symbol: 'ZERO', quantity: 0, avgBuyPrice: 10 },
      'nonsense',
    ],
  }),
);
const loaded = loadPortfolio(null, mixed);
assert.equal(loaded.length, 1, 'invalid stored rows are dropped');
assert.equal(loaded[0]?.quantity, 5, 'duplicate symbols keep the last valid row');

const legacyArray = memoryStorage();
legacyArray.setItem(
  'tradealgo.portfolio.v1.guest',
  JSON.stringify([{ symbol: 'ITC', quantity: 10, avgBuyPrice: 420 }]),
);
assert.equal(loadPortfolio(null, legacyArray)[0]?.symbol, 'ITC', 'bare array payloads load');

const many = Array.from({ length: MAX_PORTFOLIO_HOLDINGS + 10 }, (_, index) =>
  validateHoldingInput(
    { symbol: `S${index}`, quantity: 1, avgBuyPrice: 100 },
    { now: index + 1 },
  ).holding as PortfolioHolding,
);
savePortfolio(null, many, store, 50);
assert.equal(loadPortfolio(null, store).length, MAX_PORTFOLIO_HOLDINGS, 'holdings are capped');

const failing: PortfolioStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};
assert.deepEqual(loadPortfolio(null, failing), [], 'blocked storage reads as empty');
assert.equal(savePortfolio(null, [guestHolding], failing), false, 'blocked storage reports failure');
assert.deepEqual(loadPortfolio(null, null), []);
assert.equal(savePortfolio(null, [guestHolding], null), false);

// upsert / remove / merge
const listed = upsertHolding([guestHolding, userHolding], {
  ...guestHolding,
  quantity: 9,
  updatedAt: 99,
});
assert.equal(listed.length, 2, 'upsert replaces the same symbol instead of duplicating');
assert.equal(listed.find((item) => item.symbol === 'RELIANCE')?.quantity, 9);
assert.equal(removeHolding(listed, 'reliance').length, 1);
assert.equal(removeHolding(listed, 'RELIANCE')[0]?.symbol, 'TCS');

const merged = mergePortfolioHoldings([userHolding], [guestHolding, { ...userHolding, quantity: 99 }]);
assert.deepEqual(
  merged.map((item) => item.symbol).sort(),
  ['RELIANCE', 'TCS'],
  'merge carries guest symbols the profile does not have yet',
);
assert.equal(
  merged.find((item) => item.symbol === 'TCS')?.quantity,
  3,
  'merge never overwrites an existing profile holding',
);

// ---- valuation and scoring ----------------------------------------------

const holding = (symbol: string, quantity: number, avgBuyPrice: number): PortfolioHolding => ({
  symbol,
  quantity,
  avgBuyPrice,
  addedAt: 1,
  updatedAt: 1,
});

function analysisOf(
  symbol: string,
  verdictScore: number | null,
  extra: Record<string, unknown> = {},
): StockAnalysis {
  return {
    symbol,
    name: `${symbol} Ltd`,
    sector: 'Industrials',
    price: 100,
    marketCap: null,
    metrics: {},
    financials: null,
    screens: {},
    management: null,
    peers: [],
    reports: null,
    opinion: null,
    verdict:
      verdictScore == null
        ? null
        : { score: verdictScore, grade: 'B', rating: 'Hold', summary: '' },
    ...extra,
  } as unknown as StockAnalysis;
}

function techOf(symbol: string, techScore: number | null, extra: Record<string, unknown> = {}): TechRow {
  return {
    symbol,
    name: `${symbol} Ltd`,
    sector: 'Industrials',
    price: 100,
    changePct: null,
    techScore,
    ...extra,
  } as TechRow;
}

const context: PortfolioDataContext = {
  fundamentals: {
    AAA: analysisOf('AAA', 80, { name: 'Alpha &amp; Co', sector: 'Software', price: 100 }),
    BBB: analysisOf('BBB', 40, { name: 'Beta Ltd', sector: 'Metals', price: 40 }),
  },
  techRows: [techOf('BBB', 60, { price: 40, changePct: -10 })],
  sectorAnalysis: null,
  newsBySymbol: {},
  snapshots: {
    AAA: {
      symbol: 'AAA',
      price: 120,
      changePct: 25,
    } as Snapshot,
  },
  instruments: [{ symbol: 'AAA', name: 'Alpha', sector: 'Software', basePrice: 999 } as Instrument],
};

const view = buildPortfolioView(
  [holding('AAA', 10, 90), holding('BBB', 20, 50), holding('CCC', 5, 20)],
  context,
);

assert.equal(view.holdings.length, 3);
const aaa = view.holdings.find((row) => row.symbol === 'AAA')!;
const bbb = view.holdings.find((row) => row.symbol === 'BBB')!;
const ccc = view.holdings.find((row) => row.symbol === 'CCC')!;

assert.equal(aaa.name, 'Alpha & Co', 'entity-encoded names decode');
assert.equal(aaa.sector, 'Software');
assert.equal(aaa.price, 120, 'live snapshot price wins');
assert.equal(aaa.priceIsLive, true);
assert.equal(aaa.invested, 900);
assert.equal(aaa.currentValue, 1200);
assert.equal(aaa.pnl, 300);
assert(Math.abs(aaa.pnlPct - 33.3333) < 0.01);
assert.equal(aaa.dayChange, 240, 'day change backs out the change percent');
assert.equal(aaa.overall, 80);
assert.equal(aaa.overallLabel, 'Strong Buy');
assert.equal(aaa.shortTerm, null, 'no technical row leaves short-term unread');
assert.equal(aaa.shortTermLabel, 'No read');
assert.equal(aaa.longTerm, 80);
assert.equal(aaa.longTermLabel, 'Strong Buy');
assert.equal(aaa.action, 'Buy');
assert.equal(aaa.hasModelScore, true);

assert.equal(bbb.price, 40, 'analysis price fills in when there is no snapshot');
assert.equal(bbb.priceIsLive, false);
assert.equal(bbb.pricedAtCost, false);
assert.equal(bbb.invested, 1000);
assert.equal(bbb.currentValue, 800);
assert.equal(bbb.pnl, -200);
assert(Math.abs(bbb.pnlPct + 20) < 1e-9);
assert.equal(bbb.shortTerm, 60);
assert.equal(bbb.shortTermLabel, 'Buy');
assert.equal(bbb.longTerm, 40);
assert.equal(bbb.longTermLabel, 'Sell');
assert.equal(bbb.overall, 49, 'technical 20% + fundamental 25% reweighted over available inputs');
assert.equal(bbb.overallLabel, 'Hold');
assert.equal(bbb.action, 'Hold');

assert.equal(ccc.price, null, 'a holding with no quote is marked unpriced');
assert.equal(ccc.pricedAtCost, true);
assert.equal(ccc.currentValue, 100, 'unpriced holdings are valued at cost');
assert.equal(ccc.pnl, 0);
assert.equal(ccc.changePct, null);
assert.equal(ccc.dayChange, null);
assert.equal(ccc.overall, null);
assert.equal(ccc.overallLabel, 'No read');
assert.equal(ccc.action, 'Hold');
assert.equal(ccc.hasModelScore, false);
assert.match(ccc.actionReason, /No model score yet/);

assert.equal(view.invested, 2000);
assert.equal(view.currentValue, 2100);
assert.equal(view.pnl, 100);
assert.equal(view.pnlPct, 5);
// AAA day change 240 + BBB day change (800 - 800/0.9 = -88.89)
assert(Math.abs((view.dayChange ?? 0) - 151.1111) < 0.01);
assert(Math.abs((view.dayChangePct ?? 0) - 7.7536) < 0.01);
assert.equal(view.overall, 68, 'portfolio overall is weighted by current value across scored holdings');
assert.equal(view.overallLabel, 'Buy');
assert.equal(view.shortTerm, 60);
assert.equal(view.longTerm, 64);
assert.equal(view.scoredHoldings, 2);
assert.deepEqual(view.actionCounts, { buy: 1, hold: 2, sell: 0 });
assert.equal(view.components.technical, 60);
assert.equal(view.components.fundamental, 64);
assert.equal(view.components.credit, null);
assert.equal(view.components.news, null);
assert.equal(view.components.guidance, null);
assert.equal(view.components.sector, null);
assert.equal(view.componentCoverage.fundamental, 2);
assert.equal(view.componentCoverage.technical, 1);

// AAA = 1200 / 2100 (57.14%), BBB = 800 / 2100 (38.10%), CCC = 100 / 2100 (4.76%)
assert.deepEqual(
  view.sectors.map((row) => row.sector),
  ['Software', 'Metals', 'Other'],
);
assert(Math.abs(view.sectors[0]!.weightPct - (1200 / 2100) * 100) < 0.01);
assert(Math.abs(view.holdings.find((row) => row.symbol === 'AAA')!.weightPct - (1200 / 2100) * 100) < 0.01);

// Price precedence and sector naming.
const sectorAnalysis = {
  sectors: [{ slug: 'software', name: 'Software services', rotationScore: 40 }],
  symbolSectors: { AAA: 'software' },
} as unknown as SectorAnalysis;
const priced = buildPortfolioView(
  [holding('AAA', 1, 100), holding('TECH', 1, 100), holding('BASE', 1, 100), holding('FUND', 1, 100)],
  {
    fundamentals: {
      AAA: analysisOf('AAA', 70, { price: 70 }),
      TECH: analysisOf('TECH', 70, { price: 65 }),
    },
    techRows: [techOf('TECH', 50, { price: 60 }), techOf('BASE', 50, { price: 60 })],
    sectorAnalysis,
    newsBySymbol: {},
    instruments: [
      { symbol: 'BASE', name: 'Base', sector: '', basePrice: 50 } as Instrument,
      { symbol: 'FUND', name: 'Fund Co', sector: '', basePrice: 50 } as Instrument,
    ],
  },
);
const bySymbol = Object.fromEntries(priced.holdings.map((row) => [row.symbol, row]));
assert.equal(bySymbol.AAA?.price, 70);
assert.equal(bySymbol.AAA?.sector, 'Software services', 'sector name comes from the sector map');
assert.equal(bySymbol.AAA?.breakdown.sectorScore, 70, 'sector rotation feeds the same breakdown');
assert.equal(bySymbol.AAA?.action, 'Buy', 'a 70 model verdict maps to Buy');
assert.equal(bySymbol.TECH?.price, 65, 'analysis price beats the technical scan price');
assert.equal(bySymbol.BASE?.price, 60, 'technical scan price beats the instrument base price');
assert.equal(bySymbol.FUND?.price, 50, 'instrument base price is the last market-price fallback');
assert.equal(bySymbol.FUND?.priceIsLive, false);
assert.equal(bySymbol.FUND?.pricedAtCost, false);

// Snapshot price must beat every fallback even when fundamentals are present.
const snap = buildPortfolioView([holding('AAA', 1, 100)], {
  ...context,
  snapshots: { AAA: { symbol: 'AAA', price: 88, changePct: 0 } as Snapshot },
});
assert.equal(snap.holdings[0]?.price, 88);

// Empty portfolio.
const empty = buildPortfolioView([], context);
assert.equal(empty.currentValue, 0);
assert.equal(empty.invested, 0);
assert.equal(empty.pnl, 0);
assert.equal(empty.dayChange, null);
assert.equal(empty.overall, null);
assert.equal(empty.overallLabel, 'No read');
assert.equal(empty.scoredHoldings, 0);
assert.deepEqual(empty.sectors, []);

// Action thresholds.
assert.equal(modelActionForScore(null), 'Hold');
assert.equal(modelActionForScore(70), 'Buy');
assert.equal(modelActionForScore(58), 'Buy');
assert.equal(modelActionForScore(57), 'Hold');
assert.equal(modelActionForScore(45), 'Hold');
assert.equal(modelActionForScore(44), 'Sell');
assert.equal(modelActionForScore(10), 'Sell');

const sellView = buildPortfolioView([holding('LOW', 1, 100)], {
  fundamentals: { LOW: analysisOf('LOW', 35, { name: 'Low Ltd' }) },
  techRows: [],
  sectorAnalysis: null,
  newsBySymbol: {},
});
assert.equal(sellView.holdings[0]?.action, 'Sell');
assert.equal(sellView.holdings[0]?.overallLabel, 'Sell');
assert.equal(sellView.actionCounts.sell, 1);
