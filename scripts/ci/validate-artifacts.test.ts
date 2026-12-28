import assert from 'node:assert/strict';
import { validateDocument, type Issue } from './validate-artifacts.ts';

function errors(issues: Issue[]): Issue[] {
  return issues.filter((issue) => issue.severity === 'error');
}

const now = new Date().toISOString();

const snapshot = {
  generatedAt: now,
  report: { instruments: 1, candles: 10, signals: 0, orders: 0, trades: 0, openPositions: 0, news: 0 },
  overview: {
    index: { symbol: 'NIFTY50', price: 24700 },
    gainers: [],
    losers: [],
    mostActive: [],
    sectorPerformance: [],
  },
  instruments: [{ symbol: 'RELIANCE', price: 2950 }],
  signals: [],
  news: [],
};

assert.equal(errors(validateDocument('snapshot.json', snapshot)).length, 0, 'valid snapshot passes');

const nanPrice = structuredClone(snapshot);
nanPrice.instruments[0].price = Number.NaN;
assert(errors(validateDocument('snapshot.json', nanPrice)).length > 0, 'NaN price fails');

const zeroPrice = structuredClone(snapshot);
zeroPrice.instruments[0].price = 0;
assert(errors(validateDocument('snapshot.json', zeroPrice)).length > 0, 'zero price fails');

const missingTimestamp = structuredClone(snapshot);
delete (missingTimestamp as { generatedAt?: string }).generatedAt;
assert(errors(validateDocument('snapshot.json', missingTimestamp)).length > 0, 'missing generatedAt fails');

const news = {
  generatedAt: now,
  items: {
    TCS: [
      {
        title: 'TCS wins a deal',
        source: 'Example',
        url: 'https://example.com/tcs',
        publishedAt: now,
      },
    ],
  },
};
assert.equal(errors(validateDocument('news.json', news)).length, 0, 'valid news passes');

const badUrl = structuredClone(news);
badUrl.items.TCS[0].url = 'javascript:alert(1)';
assert(errors(validateDocument('news.json', badUrl)).length > 0, 'non-http news url fails');

const futureNews = structuredClone(news);
futureNews.items.TCS[0].publishedAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
assert(errors(validateDocument('news.json', futureNews)).length > 0, 'future news date fails');

const xNews = {
  generatedAt: now,
  source: 'x',
  handles: [{ handle: 'CNBCTV18Live', name: 'CNBC-TV18' }],
  items: [
    {
      id: '123',
      title: 'HDFC Bank names new independent directors',
      source: 'X · CNBC-TV18 (@CNBCTV18Live)',
      url: 'https://x.com/CNBCTV18Live/status/123',
      publishedAt: now,
      via: 'x',
      handle: 'CNBCTV18Live',
      symbols: ['HDFCBANK'],
    },
  ],
};
assert.equal(errors(validateDocument('x-news.json', xNews)).length, 0, 'valid x-news passes');
const badXVia = structuredClone(xNews);
(badXVia.items[0] as { via: string }).via = 'somewhere-else';
assert(errors(validateDocument('x-news.json', badXVia)).length > 0, 'non-x via fails');
const badXUrl = structuredClone(xNews);
badXUrl.items[0].url = 'not a url';
assert(errors(validateDocument('x-news.json', badXUrl)).length > 0, 'non-http x-news url fails');

const universe = {
  generatedAt: now,
  count: 2,
  stocks: [
    { symbol: 'TCS', name: 'Tata Consultancy Services' },
    { symbol: 'INFY', name: 'Infosys' },
  ],
};
assert.equal(errors(validateDocument('universe.json', universe)).length, 0, 'valid universe passes');

const wrongCount = structuredClone(universe);
wrongCount.count = 3;
assert(errors(validateDocument('universe.json', wrongCount)).length > 0, 'universe count mismatch fails');

const dependencies = {
  generatedAt: now,
  data: {
    TCS: { suppliers: [], customers: [], checkedAt: '' },
    INFY: { suppliers: [], customers: [], checkedAt: now },
  },
};
assert.equal(errors(validateDocument('dependencies.json', dependencies)).length, 0, 'empty checkedAt is allowed');

const analysis = {
  generatedAt: now,
  stocks: { TCS: { symbol: 'TCS', price: 100 } },
  sparklines: { TCS: [[Date.now(), 100]] },
};
assert.equal(errors(validateDocument('analysis.json', analysis)).length, 0, 'valid analysis passes');
const badAnalysis = structuredClone(analysis);
badAnalysis.sparklines.TCS[0][1] = 0;
assert(errors(validateDocument('analysis.json', badAnalysis)).length > 0, 'zero sparkline price fails');

const signals = {
  generatedAt: now,
  data: { TCS: [{ symbol: 'TCS', strategy: 'ma_cross', direction: 'BUY', price: 100, strength: 50 }] },
};
assert.equal(errors(validateDocument('signals.json', signals)).length, 0, 'valid signals pass');
const badSignal = structuredClone(signals);
badSignal.data.TCS[0].direction = 'HOLD';
assert(errors(validateDocument('signals.json', badSignal)).length > 0, 'invalid direction fails');
const badStrength = structuredClone(signals);
badStrength.data.TCS[0].strength = 101;
assert(errors(validateDocument('signals.json', badStrength)).length > 0, 'strength outside 0..100 fails');

const coverage = {
  generatedAt: now,
  universe: 10,
  totals: { quote: 10, intraday: 5 },
  gaps: { quote: [], intraday: ['X'] },
};
assert.equal(errors(validateDocument('coverage.json', coverage)).length, 0, 'valid coverage passes');
const badCoverage = structuredClone(coverage);
badCoverage.totals.quote = 11;
assert(errors(validateDocument('coverage.json', badCoverage)).length > 0, 'total above universe fails');

const concalls = {
  generatedAt: now,
  data: {
    INFY: { symbol: 'INFY', latest: { summary: 'Guidance held.', url: 'https://example.com/cc' }, calls: [] },
  },
};
assert.equal(errors(validateDocument('concalls.json', concalls)).length, 0, 'valid concalls pass');
const badConcalls = structuredClone(concalls);
badConcalls.data.INFY.latest.summary = '';
assert(errors(validateDocument('concalls.json', badConcalls)).length > 0, 'empty concall summary fails');

const shareholding = {
  generatedAt: now,
  data: {
    TCS: {
      symbol: 'TCS',
      asOf: 'Sep 2026',
      promoter: 71.77,
      fii: 9.01,
      dii: 13.57,
      government: 0,
      public: 5.66,
      pledge: 0,
      sources: { shareholding: 'https://screener.in', pledge: 'https://finology.in' },
    },
  },
};
assert.equal(errors(validateDocument('shareholding.json', shareholding)).length, 0, 'valid shareholding passes');
const badShareholding = structuredClone(shareholding);
badShareholding.data.TCS.promoter = 171;
assert(errors(validateDocument('shareholding.json', badShareholding)).length > 0, 'promoter > 100 fails');

const paperLatest = { ts: now, initialCapital: 100000, cash: 50000, equity: 51000 };
assert.equal(errors(validateDocument('paper/latest.json', paperLatest)).length, 0, 'valid paper latest passes');
const badPaper = structuredClone(paperLatest);
badPaper.equity = Number.NaN;
assert(errors(validateDocument('paper/latest.json', badPaper)).length > 0, 'NaN equity fails');

const paperState = { initialCapital: 100000, cash: 50000, trades: [] };
assert.equal(errors(validateDocument('paper/state.json', paperState)).length, 0, 'valid paper state passes');
const paperDaily = { today: { date: '2026-12-05', capital: 100000, equity: 100500 }, days: [] };
assert.equal(errors(validateDocument('paper/daily.json', paperDaily)).length, 0, 'valid paper daily passes');
const paperWeek = { ts: now, in: [], us: [] };
assert.equal(errors(validateDocument('paper/week.json', paperWeek)).length, 0, 'valid paper week passes');
const paperLearning = { updatedAt: now, strategies: { ma_cross: {} }, lessons: [] };
assert.equal(errors(validateDocument('paper/learning.json', paperLearning)).length, 0, 'valid paper learning passes');

const paperLongterm = {
  ts: now,
  bots: [{ id: 'longterm-breakout', name: 'Pattern Breakout', allocated: 10000, cash: 9000, equity: 9050, totalPnl: -950 }],
  open: [],
  watchlist: [],
  closed: [],
  summary: { equity: 9050, totalPnl: -950, openPositions: 0, watching: 0, closedTrades: 0 },
};
assert.equal(errors(validateDocument('paper/longterm.json', paperLongterm)).length, 0, 'valid long-term book passes');
const badLongterm = structuredClone(paperLongterm);
badLongterm.bots[0].equity = Number.NaN;
assert(errors(validateDocument('paper/longterm.json', badLongterm)).length > 0, 'NaN long-term equity fails');

const commodityMap = {
  generatedAt: now,
  schemaVersion: 1,
  symbols: {
    RELIANCE: {
      symbol: 'RELIANCE',
      name: 'Reliance Industries Ltd',
      links: [
        {
          id: 'brent',
          name: 'Brent crude oil',
          ticker: 'BZ=F',
          role: 'cost',
          note: 'Crude drives refining.',
          basis: 'symbol',
        },
      ],
      costSplit: [{ label: 'Raw materials', pct: 65 }],
      rawMaterialPct: 65,
      factorLabels: ['Crude oil prices'],
    },
    TCS: {
      symbol: 'TCS',
      name: 'Tata Consultancy Services Ltd',
      links: [],
      costSplit: null,
      rawMaterialPct: null,
      factorLabels: [],
    },
  },
};
assert.equal(errors(validateDocument('commodity-map.json', commodityMap)).length, 0, 'valid commodity map passes');
const badCommodity = structuredClone(commodityMap);
(badCommodity.symbols.RELIANCE.links[0] as { ticker: string }).ticker = '';
assert(errors(validateDocument('commodity-map.json', badCommodity)).length > 0, 'empty link ticker fails');
const badCost = structuredClone(commodityMap);
badCost.symbols.RELIANCE.rawMaterialPct = 150;
assert(errors(validateDocument('commodity-map.json', badCost)).length > 0, 'rawMaterialPct > 100 fails');
const futureCommodity = structuredClone(commodityMap);
futureCommodity.generatedAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
assert(errors(validateDocument('commodity-map.json', futureCommodity)).length > 0, 'future commodity map fails');

console.log('validate-artifacts: ok');
