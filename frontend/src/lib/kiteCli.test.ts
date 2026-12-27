import {
  KITE_WORKSPACES,
  completeKiteCommand,
  executeKiteCommand,
  formatKitePrice,
  parseKiteCommand,
  splitSymbolToken,
  tokenizeKiteInput,
  type KiteCliContext,
  type KiteCliState,
  type KitePaperData,
} from './kiteCli';
import type { MarketOverview, Snapshot, StockAnalysis } from '../types';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

function quote(symbol: string, price: number, changePct: number): Snapshot {
  const prevClose = price / (1 + changePct / 100);
  return {
    instrumentId: 0,
    symbol,
    price,
    prevClose,
    change: price - prevClose,
    changePct,
    dayOpen: prevClose,
    dayHigh: price * 1.01,
    dayLow: price * 0.99,
    dayVolume: 123456,
    ts: Date.UTC(2026, 11, 24, 10, 0, 0),
  };
}

const overview: MarketOverview = {
  index: { symbol: 'NIFTY 50', price: 24732.93, changePct: 0.13, timestamp: Date.UTC(2026, 11, 24, 10, 0, 0) },
  market: { advancers: 24, decliners: 27, unchanged: 0, total: 51 },
  sectorPerformance: [
    { sector: 'IT', changePct: 1.4, count: 8 },
    { sector: 'Banking', changePct: -0.6, count: 10 },
  ],
  gainers: [quote('INFY', 1547.3, 1.24)],
  losers: [quote('TCS', 3890.5, -0.85)],
  topVolume: [quote('RELIANCE', 2950, 0.2)],
  updatedAt: Date.UTC(2026, 11, 24, 10, 0, 0),
};

const analysis = {
  symbol: 'INFY',
  name: 'Infosys Ltd',
  sector: 'IT',
  industry: 'Software',
  description: null,
  price: 1547.3,
  marketCap: 6420000000000,
  metrics: {
    pe: 24.1,
    pb: 7.1,
    ps: 4.2,
    peg: 1.8,
    roe: 31.2,
    roce: 38.4,
    roa: 21,
    netMargin: 19,
    operatingMargin: 22,
    grossMargin: 30,
    revenueGrowth: 8,
    earningsGrowth: 10,
    growth: 10,
    debtToEquity: 0.1,
    currentRatio: 2.1,
    quickRatio: 2,
    dividendYield: 2.4,
    eps: 64,
    bookValue: 220,
    beta: 0.9,
    fiftyTwoWeekHigh: 1800,
    fiftyTwoWeekLow: 1200,
    avgVolume: 5000000,
    promoterHolding: 14.5,
    fiiHolding: 33,
    targetLow: 1450,
    targetMean: 1750,
    targetHigh: 1900,
    analysts: 30,
  },
  financials: null,
  screens: {
    buffett: { score: 72, grade: 'B', thesis: 'Strong balance sheet', flags: [] },
    lynch: { score: 64, grade: 'B', thesis: 'Steady growth', flags: [] },
    graham: { score: 58, grade: 'C', thesis: 'Fair valuation', flags: [] },
  },
  management: null,
  peers: [],
  reports: null,
  opinion: null,
  verdict: {
    score: 72,
    grade: 'B',
    rating: 'Buy',
    fairValueMid: 1650,
    fairValueLow: 1450,
    fairValueHigh: 1850,
    marginOfSafety: 6.6,
    targetMean: 1750,
    analysts: 30,
    summary: 'Reasonable quality at a fair price.',
  },
} as unknown as StockAnalysis;

const paper: KitePaperData = {
  latest: {
    account: 'Paper Lab',
    asOf: '2026-12-04',
    initialCapital: 100000,
    cash: 3796.61,
    equity: 54334.61,
    invested: 50538,
    realizedPnl: -45993.94,
    unrealizedPnl: 328.55,
    dayPnl: -156,
    totalReturnPct: -45.7,
    tradingDays: 100,
    strategies: [{ id: 'rsi_reversal', label: 'RSI Reversal' }],
    openPositions: [
      {
        strategy: 'rsi_reversal',
        label: 'RSI Reversal',
        symbol: 'HAL',
        qty: 9,
        entryPrice: 5412.7,
        lastPrice: 5452,
        unrealized: 353.66,
        unrealizedPct: 0.7,
        heldDays: 3,
      },
    ],
    transactions: [
      {
        day: '2026-12-01',
        strategy: 'rsi_reversal',
        symbol: 'HAL',
        side: 'BUY',
        qty: 9,
        price: 5412.7,
        pnl: 0,
        reason: 'deployment',
      },
    ],
  },
  daily: {
    today: { date: '2026-12-05', status: 'pre-open', dayPnl: 0, equity: 1000000, trades: [] },
  },
};

function mockState(overrides: Partial<KiteCliState> = {}): KiteCliState {
  return {
    mode: 'snapshot',
    quotes: { INFY: quote('INFY', 1547.3, 1.24), TCS: quote('TCS', 3890.5, -0.85) },
    overview,
    instruments: [
      { id: 0, symbol: 'INFY', name: 'Infosys Ltd', sector: 'IT', isin: 'INE009A01021', exchange: 'NSE', marketCap: 6420000000000, basePrice: 0 },
      { id: 7, symbol: 'TCS', name: 'Tata Consultancy Services Ltd', sector: 'IT', isin: 'INE467B01029', exchange: 'NSE', marketCap: 14000000000000, basePrice: 0 },
    ],
    universe: [
      { symbol: 'INFY', name: 'Infosys Ltd', exchange: 'NSE', series: 'EQ', isin: 'INE009A01021', cap: 'large', mktCap: 6420000000000 },
    ],
    fundamentals: { INFY: analysis },
    watchlist: ['INFY'],
    user: { id: 1, email: 'aman@example.com', displayName: 'Aman', authProvider: 'email', hasOnboarded: true, createdAt: 1, lastLoginAt: 1 },
    localProfile: true,
    ...overrides,
  };
}

function mockContext(
  stateRef: { current: KiteCliState },
  extras: Partial<KiteCliContext> = {},
): KiteCliContext {
  return {
    state: () => stateRef.current,
    refreshSymbols: async () => {},
    ensureFundamentals: async () => {},
    searchRemote: async () => [],
    fetchChart: async () => ({ symbol: 'INFY', range: '1mo', rows: [] }),
    loadPaper: async () => paper,
    toggleWatch: (symbol) => {
      const list = stateRef.current.watchlist;
      const had = list.includes(symbol);
      stateRef.current = {
        ...stateRef.current,
        watchlist: had ? list.filter((s) => s !== symbol) : [...list, symbol],
      };
      return !had;
    },
    ...extras,
  };
}

function textOf(result: { lines: { spans: { text: string }[] }[] }): string {
  return result.lines.map((l) => l.spans.map((s) => s.text).join('')).join('\n');
}

async function main(): Promise<void> {
  assert(KITE_WORKSPACES.length === 6, 'six workspaces');

  assert(parseKiteCommand('kite market ltp NSE:INFY --json').ok, 'parses a command');
  const parsed = parseKiteCommand('kite market history NSE:INFY --range 1y --limit 5');
  assert(parsed.ok && parsed.command.flags.range === '1y' && parsed.command.flags.limit === 5, 'parses range and limit');
  assert(parsed.ok && parsed.command.args.join(' ') === 'market history NSE:INFY', 'strips kite prefix');
  assert(!parseKiteCommand('kite market ltp INFY --nope').ok, 'rejects unknown flag');
  assert(!parseKiteCommand('kite market history INFY --range 3y').ok, 'rejects bad range');
  assert(!parseKiteCommand('kite market ltp INFY --json --csv').ok, 'rejects json+csv');
  assert(tokenizeKiteInput('kite market search "tata motors"').length === 4, 'quotes group words');

  const missingPrefix = parseKiteCommand('market ltp nse:infy');
  assert(missingPrefix.ok && missingPrefix.command.args[0] === 'market', 'prefix is optional');

  const split = splitSymbolToken('nse:infy');
  assert(!('error' in split) && split.symbol === 'INFY' && split.exchange === 'NSE', 'symbol parsing');
  assert('error' in splitSymbolToken('bad symbol!'), 'symbol validation');

  assert(completeKiteCommand('kite mark') === 'kite market ', 'tab completion');
  assert(completeKiteCommand('kite help') === null, 'no completion when complete');

  // ltp + --json
  const ref = { current: mockState() };
  const ctx = mockContext(ref);
  const ltp = await executeKiteCommand('kite market ltp NSE:INFY', ctx);
  assert(ltp.ok && textOf(ltp).includes('NSE:INFY') && textOf(ltp).includes('1,547.30'), 'ltp output');
  const ltpJson = await executeKiteCommand('kite market ltp NSE:INFY --json', ctx);
  assert(ltpJson.ok && (ltpJson.json as { ltp: number }).ltp === 1547.3, 'ltp json');

  // ltp refreshes a symbol that is not in the store yet
  const refreshed: string[] = [];
  const ref2 = { current: mockState({ quotes: {} }) };
  const ctx2 = mockContext(ref2, {
    refreshSymbols: async (symbols) => {
      refreshed.push(...symbols);
      ref2.current = { ...ref2.current, quotes: { INFY: quote('INFY', 1547.3, 1.24) } };
    },
  });
  const missingLtp = await executeKiteCommand('kite market ltp INFY', ctx2);
  assert(missingLtp.ok && refreshed.includes('INFY'), 'ltp asks the relay for a missing quote');

  // quote + resolve + search + movers
  const quoteRes = await executeKiteCommand('kite market quote NSE:INFY', ctx);
  assert(quoteRes.ok && textOf(quoteRes).includes('Previous close'), 'quote output');
  const resolveRes = await executeKiteCommand('kite market resolve NSE:TCS', ctx);
  assert(resolveRes.ok && textOf(resolveRes).includes('not assigned') === false, 'resolve output');
  const searchRes = await executeKiteCommand('kite market search infosys', ctx);
  assert(searchRes.ok && (searchRes.json === undefined ? textOf(searchRes).includes('INFY') : true), 'search output');
  const moversJson = await executeKiteCommand('kite market movers losers --json', ctx);
  assert(moversJson.ok && (moversJson.json as { rows: { symbol: string }[] }).rows[0].symbol === 'TCS', 'movers json');

  // history --csv and table
  const chartRows = [
    { t: Date.UTC(2026, 11, 23, 10, 0, 0) / 1000, o: 1500, h: 1550, l: 1495, c: 1540, v: 1000 },
    { t: Date.UTC(2026, 11, 24, 10, 0, 0) / 1000, o: 1540, h: 1560, l: 1530, c: 1547.3, v: 1200 },
  ];
  const chartCtx = mockContext(ref, {
    fetchChart: async (symbol, range) => ({
      symbol,
      range,
      interval: '60m',
      source: 'yahoo',
      currency: 'INR',
      rows: chartRows,
    }),
  });
  const csv = await executeKiteCommand('kite market history NSE:INFY --range 1mo --csv', chartCtx);
  assert(csv.ok && textOf(csv).startsWith('date,open,high,low,close,volume'), 'history csv');
  const table = await executeKiteCommand('kite market history NSE:INFY --limit 1', chartCtx);
  assert(table.ok && textOf(table).includes('2026-12-24') && !textOf(table).includes('2026-12-23'), 'history table limit');
  const ranged = await executeKiteCommand('kite market history NSE:INFY --range 3y', chartCtx);
  assert(!ranged.ok, 'bad range errors');

  // stock research
  const stockRes = await executeKiteCommand('kite stock INFY', ctx);
  assert(stockRes.ok && textOf(stockRes).includes('Rating') && textOf(stockRes).includes('Buy'), 'stock research');
  const stockJson = await executeKiteCommand('kite stock INFY --json', ctx);
  assert(stockJson.ok && (stockJson.json as { verdict: { rating: string } }).verdict.rating === 'Buy', 'stock json');

  // portfolio + orders
  const portfolio = await executeKiteCommand('kite portfolio summary', ctx);
  assert(portfolio.ok && textOf(portfolio).includes('Paper Lab') && textOf(portfolio).includes('-45.70%'), 'portfolio summary');
  const holdings = await executeKiteCommand('kite portfolio holdings --json', ctx);
  assert(holdings.ok && (holdings.json as { openPositions: unknown[] }).openPositions.length === 1, 'portfolio holdings json');
  const orders = await executeKiteCommand('kite orders list', ctx);
  assert(orders.ok && textOf(orders).includes('HAL') && textOf(orders).includes('BUY'), 'orders list');
  const today = await executeKiteCommand('kite orders today --json', ctx);
  assert(today.ok && (today.json as { status: string }).status === 'pre-open', 'orders today');

  // watchlist preview then confirm
  const preview = await executeKiteCommand('kite watchlist add NSE:TCS', ctx);
  assert(preview.ok && textOf(preview).includes('Would add') && !ref.current.watchlist.includes('TCS'), 'watchlist preview does not mutate');
  const confirmed = await executeKiteCommand('kite watchlist add NSE:TCS --confirm', ctx);
  assert(confirmed.ok && ref.current.watchlist.includes('TCS'), 'watchlist add confirm');
  const already = await executeKiteCommand('kite watchlist add NSE:TCS --confirm', ctx);
  assert(already.ok && textOf(already).includes('already'), 'watchlist add duplicate');
  const removed = await executeKiteCommand('kite watchlist remove NSE:TCS --confirm', ctx);
  assert(removed.ok && !ref.current.watchlist.includes('TCS'), 'watchlist remove confirm');
  const notThere = await executeKiteCommand('kite watchlist remove NSE:TCS --confirm', ctx);
  assert(!notThere.ok, 'watchlist remove missing errors');
  const wl = await executeKiteCommand('kite watchlist list', ctx);
  assert(wl.ok && textOf(wl).includes('INFY'), 'watchlist list');

  // profile + help + clear
  const who = await executeKiteCommand('kite whoami --json', ctx);
  assert(who.ok && (who.json as { displayName: string }).displayName === 'Aman', 'whoami json');
  const guest = await executeKiteCommand('kite whoami', mockContext({ current: mockState({ user: null }) }));
  assert(guest.ok && textOf(guest).includes('Not signed in'), 'guest whoami');
  const help = await executeKiteCommand('kite help', ctx);
  assert(help.ok && textOf(help).includes('kite market ltp'), 'help lists commands');
  const clear = await executeKiteCommand('kite clear', ctx);
  assert(clear.ok && clear.clear === true && clear.lines.length === 0, 'clear');
  const unknown = await executeKiteCommand('kite wat', ctx);
  assert(!unknown.ok && textOf(unknown).includes('Unknown command'), 'unknown command errors');

  assert(formatKitePrice(1547.3) === '1,547.30', 'price formatting');
  console.log('kiteCli tests passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
