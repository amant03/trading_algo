import {
  KITE_WORKSPACES,
  completeKiteCommand,
  executeKiteCommand,
  formatKitePrice,
  parseKiteCommand,
  splitSymbolToken,
  tokenizeKiteInput,
  type KiteBidsResponse,
  type KiteCliContext,
  type KiteCliState,
  type KiteMfNavResponse,
  type KiteOptionsResponse,
} from './kiteCli';
import { defaultKitePaper, portfolioSnapshot, type KitePaperState } from './kitePaper';
import { KITE_THEMES } from './kiteThemes';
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
    pe: 24.1, pb: 7.1, ps: 4.2, peg: 1.8, roe: 31.2, roce: 38.4, roa: 21,
    netMargin: 19, operatingMargin: 22, grossMargin: 30, revenueGrowth: 8, earningsGrowth: 10,
    growth: 10, debtToEquity: 0.1, currentRatio: 2.1, quickRatio: 2, dividendYield: 2.4, eps: 64,
    bookValue: 220, beta: 0.9, fiftyTwoWeekHigh: 1800, fiftyTwoWeekLow: 1200, avgVolume: 5000000,
    promoterHolding: 14.5, fiiHolding: 33, targetLow: 1450, targetMean: 1750, targetHigh: 1900, analysts: 30,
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
    score: 72, grade: 'B', rating: 'Buy', fairValueMid: 1650, fairValueLow: 1450, fairValueHigh: 1850,
    marginOfSafety: 6.6, targetMean: 1750, analysts: 30, summary: 'Reasonable quality at a fair price.',
  },
} as unknown as StockAnalysis;

const optionsFixture: KiteOptionsResponse = {
  symbol: 'INFY',
  type: 'Equity',
  expiry: '29-Dec-2026',
  expiries: ['29-Dec-2026', '25-Jan-2027'],
  underlyingValue: 1083.5,
  pcr: 1.2,
  totalCeOi: 1000,
  totalPeOi: 1200,
  fetchedAt: '2026-12-28T10:00:00.000Z',
  source: 'NSE option chain',
  rows: [
    {
      strike: 1080,
      ce: { identifier: 'CE1080', ltp: 9.7, change: -16.3, changePct: -62.7, oi: 1871, oiChange: 737, oiChangePct: 65, volume: 8983, iv: 16.21, bid: 9.15, ask: 9.75, bidQty: 1200, askQty: 2000, totalBuyQty: 1000, totalSellQty: 500 },
      pe: { identifier: 'PE1080', ltp: 9.4, change: 5.15, changePct: 121, oi: 1987, oiChange: -101, oiChangePct: -4.8, volume: 19447, iv: 25.34, bid: 9.35, ask: 9.75, bidQty: 1600, askQty: 800, totalBuyQty: 2000, totalSellQty: 600 },
    },
    {
      strike: 1100,
      ce: { identifier: 'CE1100', ltp: 5.2, change: -2, changePct: -27, oi: 1400, oiChange: 50, oiChangePct: 3, volume: 4000, iv: 18.4, bid: 5.1, ask: 5.3, bidQty: 100, askQty: 200, totalBuyQty: 0, totalSellQty: 0 },
      pe: null,
    },
  ],
};

const bidsFixture: KiteBidsResponse = {
  fetchedAt: '2026-12-28T10:00:00.000Z',
  source: 'NSE public pages',
  ipos: [
    {
      symbol: 'OSWALCABLE',
      name: 'Oswal Cables Limited',
      startDate: '28-Dec-2026',
      endDate: '30-Dec-2026',
      price: 'Rs.100 to Rs.106',
      issueSize: '29685953',
      issueType: 'Offer for Sale + Fresh Issue',
      segment: 'Equity',
      series: 'EQ',
      status: 'Active',
    },
  ],
  corporateActions: [
    { symbol: 'CANFINHOME', company: 'Can Fin Homes Limited', series: 'EQ', purpose: 'Interim Dividend - Rs 8.50 Per Share', faceValue: '2', exDate: '29-Dec-2026', recordDate: '29-Dec-2026' },
  ],
  gsec: [
    { symbol: '83GS2042', company: 'GOVERNMENT OF INDIA', series: 'GS', purpose: 'Interest Payment', faceValue: '100', exDate: '30-Dec-2026', recordDate: '30-Dec-2026' },
  ],
  auctions: [],
  links: [{ label: 'NSE current IPOs', url: 'https://www.nseindia.in/ipo/current-issues' }],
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
  paperRef: { current: KitePaperState },
  extras: Partial<KiteCliContext> = {},
): KiteCliContext {
  return {
    state: () => stateRef.current,
    refreshSymbols: async () => {},
    ensureFundamentals: async () => {},
    searchRemote: async () => [],
    fetchChart: async () => ({ symbol: 'INFY', range: '1mo', rows: [] }),
    toggleWatch: (symbol) => {
      const list = stateRef.current.watchlist;
      const had = list.includes(symbol);
      stateRef.current = { ...stateRef.current, watchlist: had ? list.filter((s) => s !== symbol) : [...list, symbol] };
      return !had;
    },
    paper: () => paperRef.current,
    setPaper: (next) => {
      paperRef.current = next;
    },
    fetchOptions: async () => optionsFixture,
    fetchBids: async () => bidsFixture,
    fetchMf: async (query) => {
      if (query.search) {
        return {
          query: query.search,
          hits: [{ schemeCode: 118989, schemeName: 'HDFC Mid-Cap Opportunities Fund - Direct Plan - Growth' }],
          source: 'AMFI / mfapi.in',
        };
      }
      const nav: KiteMfNavResponse = {
        schemeCode: Number(query.code ?? 0),
        schemeName: 'HDFC Mid-Cap Opportunities Fund - Direct Plan - Growth',
        fundHouse: 'HDFC Mutual Fund',
        category: 'Equity Scheme - Mid Cap Fund',
        type: 'Open Ended Schemes',
        nav: 112.34,
        navDate: '27 Dec 2026',
        changePct: 0.4,
        source: 'AMFI via mfapi.in',
      };
      return nav;
    },
    ...extras,
  };
}

function textOf(result: { lines: { spans: { text: string }[] }[] }): string {
  return result.lines.map((l) => l.spans.map((s) => s.text).join('')).join('\n');
}

async function main(): Promise<void> {
  assert(KITE_WORKSPACES.map((w) => w.id).join(',') === 'overview,trading,portfolio,optionchain,orders,bids', 'six Kite workspaces');
  assert(KITE_THEMES.length === 22, '22 themes');

  const parsed = parseKiteCommand('kite order place BUY INFY 10 --type LIMIT --price 1050 --product CNC --confirm');
  assert(parsed.ok && parsed.command.flags.confirm && parsed.command.flags.options.type === 'LIMIT' && parsed.command.flags.options.price === '1050', 'parses trading options');
  assert(!parseKiteCommand('kite order place BUY INFY 10 --nope').ok, 'rejects unknown flag');
  assert(!parseKiteCommand('kite market history INFY --range 4y').ok, 'rejects bad range');
  assert(tokenizeKiteInput('kite note add "watch breakout"').length === 4, 'quotes group words');
  assert(completeKiteCommand('kite opt') === 'kite option ', 'tab completion');
  const split = splitSymbolToken('nse:infy');
  assert(!('error' in split) && split.symbol === 'INFY' && split.exchange === 'NSE', 'symbol parsing');
  assert(formatKitePrice(1547.3) === '1,547.30', 'price formatting');

  const stateRef = { current: mockState() };
  const paperRef = { current: defaultKitePaper() };
  const ctx = mockContext(stateRef, paperRef);

  // Market commands
  const ltp = await executeKiteCommand('kite market ltp NSE:INFY --json', ctx);
  assert(ltp.ok && (ltp.json as { ltp: number }).ltp === 1547.3, 'ltp json');
  const movers = await executeKiteCommand('kite market movers losers --json', ctx);
  assert(movers.ok && (movers.json as { rows: { symbol: string }[] }).rows[0].symbol === 'TCS', 'movers');
  const depth = await executeKiteCommand('kite market depth INFY', ctx);
  assert(depth.ok && textOf(depth).includes('five-level'), 'depth honest notice');
  const stock = await executeKiteCommand('kite stock INFY', ctx);
  assert(stock.ok && textOf(stock).includes('Rating') && textOf(stock).includes('Buy'), 'stock research');

  // Option chain
  const chain = await executeKiteCommand('kite option chain INFY --expiry 2026-12-29', ctx);
  assert(chain.ok && textOf(chain).includes('PCR 1.20') && textOf(chain).includes('1,080.00'), 'option chain output');
  const chainJson = await executeKiteCommand('kite option chain NIFTY --json', ctx);
  assert(chainJson.ok && (chainJson.json as KiteOptionsResponse).rows.length === 2, 'option chain json');
  const expiries = await executeKiteCommand('kite option expiries INFY', ctx);
  assert(expiries.ok && textOf(expiries).includes('29-Dec-2026'), 'expiries');

  // Paper order preview, confirm, modify, cancel, fill
  const preview = await executeKiteCommand('kite order place BUY INFY 10 --type LIMIT --price 1500', ctx);
  assert(preview.ok && textOf(preview).includes('Paper order preview') && paperRef.current.orders.length === 0, 'order preview does not mutate');
  const openOrder = await executeKiteCommand('kite order place BUY INFY 10 --type LIMIT --price 1500 --confirm', ctx);
  assert(openOrder.ok && paperRef.current.orders.length === 1 && paperRef.current.orders[0].status === 'OPEN', 'limit order open');
  const orderId = paperRef.current.orders[0].id;
  const modified = await executeKiteCommand(`kite order modify ${orderId} --price 1500 --qty 5 --confirm`, ctx);
  assert(modified.ok && paperRef.current.orders[0].qty === 5, 'modify order');
  const cancelPreview = await executeKiteCommand(`kite order cancel ${orderId}`, ctx);
  assert(cancelPreview.ok && textOf(cancelPreview).includes('preview') && paperRef.current.orders[0].status === 'OPEN', 'cancel preview');
  const cancelled = await executeKiteCommand(`kite order cancel ${orderId} --confirm`, ctx);
  assert(cancelled.ok && paperRef.current.orders[0].status === 'CANCELLED', 'cancel order');
  const marketOrder = await executeKiteCommand('kite order place BUY INFY 2 --confirm', ctx);
  assert(marketOrder.ok && paperRef.current.orders[0].status === 'COMPLETE', 'market order fills');
  assert(paperRef.current.holdings.INFY?.qty === 2, 'holding recorded');
  const trades = await executeKiteCommand('kite trades list', ctx);
  assert(trades.ok && textOf(trades).includes('INFY'), 'trades list');
  const ordersList = await executeKiteCommand('kite orders list --json', ctx);
  assert(ordersList.ok && (ordersList.json as { orders: unknown[] }).orders.length === 2, 'orders json');

  // GTT + alerts + notes
  const gtt = await executeKiteCommand('kite gtt create BUY INFY 1 --trigger 1200 --confirm', ctx);
  assert(gtt.ok && paperRef.current.gtts.length === 1 && paperRef.current.gtts[0].status === 'ACTIVE', 'gtt create');
  const gttList = await executeKiteCommand('kite gtt list --json', ctx);
  assert(gttList.ok && (gttList.json as { gtts: unknown[] }).gtts.length === 1, 'gtt list');
  const alertPreview = await executeKiteCommand('kite alert create INFY above 1600 --ato --side SELL --qty 1', ctx);
  assert(alertPreview.ok && paperRef.current.alerts.length === 0, 'alert preview');
  const alert = await executeKiteCommand('kite alert create INFY above 1600 --ato --side SELL --qty 1 --confirm', ctx);
  assert(alert.ok && paperRef.current.alerts.length === 1 && paperRef.current.alerts[0].orderSide === 'SELL', 'alert create');
  const noteAdd = await executeKiteCommand('kite note add watch results after budget', ctx);
  assert(noteAdd.ok && paperRef.current.notes.length === 1 && paperRef.current.notes[0].text.includes('budget'), 'note add');
  const noteList = await executeKiteCommand('kite note list', ctx);
  assert(noteList.ok && textOf(noteList).includes('budget'), 'note list');

  // Portfolio + margins
  const pSummary = await executeKiteCommand('kite portfolio summary --json', ctx);
  const pSnap = pSummary.json as { holdings: unknown[]; cash: number; marginsAvailable: number };
  assert(pSummary.ok && pSnap.holdings.length === 1 && pSnap.cash < 1_000_000, 'paper portfolio summary');
  const holdings = await executeKiteCommand('kite portfolio holdings', ctx);
  assert(holdings.ok && textOf(holdings).includes('INFY'), 'holdings output');
  const margins = await executeKiteCommand('kite portfolio margins --json', ctx);
  assert(margins.ok && (margins.json as { marginsAvailable: number }).marginsAvailable > 0, 'margins json');

  // SIP / MF
  const mfSearch = await executeKiteCommand('kite mf search hdfc', ctx);
  assert(mfSearch.ok && textOf(mfSearch).includes('118989'), 'mf search');
  const mfNav = await executeKiteCommand('kite mf nav 118989 --json', ctx);
  assert(mfNav.ok && (mfNav.json as KiteMfNavResponse).nav === 112.34, 'mf nav');
  const sipAdd = await executeKiteCommand('kite sip add 118989 5000 --day 5 --confirm', ctx);
  assert(sipAdd.ok && paperRef.current.sips.length === 1, 'sip add');
  const sipJson = await executeKiteCommand('kite sip list --json', ctx);
  assert(sipJson.ok && (sipJson.json as { sips: { nav: number }[] }).sips[0].nav === 112.34, 'sip list with nav');

  // Bids
  const ipos = await executeKiteCommand('kite bids ipos --json', ctx);
  assert(ipos.ok && (ipos.json as { ipos: { symbol: string }[] }).ipos[0].symbol === 'OSWALCABLE', 'bids ipos');
  const actions = await executeKiteCommand('kite bids actions', ctx);
  assert(actions.ok && textOf(actions).includes('CANFINHOME'), 'bids actions');
  const gsec = await executeKiteCommand('kite bids gsec --json', ctx);
  assert(gsec.ok && (gsec.json as { gsec: { symbol: string }[] }).gsec[0].symbol === '83GS2042', 'bids gsec');
  const auctions = await executeKiteCommand('kite bids auctions', ctx);
  assert(auctions.ok && textOf(auctions).includes('NSE current IPOs'), 'bids auctions links');

  // Watchlists + theme + profile
  const wlLists = await executeKiteCommand('kite watchlist lists --json', ctx);
  assert(wlLists.ok && (wlLists.json as { lists: { name: string }[] }).lists[0].name === 'default', 'watchlist lists');
  const wlCreate = await executeKiteCommand('kite watchlist create swings', ctx);
  assert(wlCreate.ok && paperRef.current.watchlists.swings?.length === 0, 'watchlist create');
  const wlUse = await executeKiteCommand('kite watchlist use swings', ctx);
  assert(wlUse.ok && paperRef.current.activeWatchlist === 'swings', 'watchlist use');
  const wlAdd = await executeKiteCommand('kite watchlist add NSE:TCS --confirm', ctx);
  assert(wlAdd.ok && paperRef.current.watchlists.swings?.includes('TCS'), 'local watchlist add');
  const wlRem = await executeKiteCommand('kite watchlist remove NSE:TCS --confirm', ctx);
  assert(wlRem.ok && !paperRef.current.watchlists.swings?.includes('TCS'), 'local watchlist remove');
  await executeKiteCommand('kite watchlist use default --confirm', ctx);
  const theme = await executeKiteCommand('kite theme midnight', ctx);
  assert(theme.ok && paperRef.current.theme === 'midnight', 'theme set');
  const themeList = await executeKiteCommand('kite theme list', ctx);
  assert(themeList.ok && textOf(themeList).includes('22 built-in'), 'theme list');
  const who = await executeKiteCommand('kite whoami --json', ctx);
  assert(who.ok && (who.json as { displayName: string }).displayName === 'Aman', 'whoami');
  const guest = await executeKiteCommand('kite whoami', mockContext({ current: mockState({ user: null }) }, { current: defaultKitePaper() }));
  assert(guest.ok && textOf(guest).includes('Not signed in'), 'guest whoami');
  const help = await executeKiteCommand('kite help', ctx);
  assert(help.ok && textOf(help).includes('kite option chain'), 'help lists commands');
  const clear = await executeKiteCommand('kite clear', ctx);
  assert(clear.ok && clear.clear === true, 'clear');
  const unknown = await executeKiteCommand('kite wat', ctx);
  assert(!unknown.ok && textOf(unknown).includes('Unknown command'), 'unknown command');

  console.log('kiteCli tests passed');
  void portfolioSnapshot;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
