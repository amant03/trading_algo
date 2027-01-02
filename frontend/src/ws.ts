import { create } from 'zustand';
import { AUTH_TOKEN_KEY, get, post, del, fetchWithTimeout } from './api';
import { sessionDailyPoints } from './lib/dailySeries';
import { mergeAnalysisEntry, type MergeAnalysisOptions } from './lib/insightScore';
import { filterRelevantNews } from './lib/newsRelevance';
import { NSE_UNIVERSE } from './lib/nse';
import {
  loadPortfolio,
  mergePortfolioHoldings,
  savePortfolio,
  type PortfolioHolding,
} from './lib/portfolio';
import type { Snapshot, Signal, NewsItem, NewsArticle, XNewsFile, Order, Trade, MarketOverview, Instrument, StockAnalysis, Sparkline, UniverseStock } from './types';

export interface LiveCandle {
  instrumentId: number;
  symbol: string;
  timeframe: string;
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type FeedMode = 'live' | 'relay' | 'polling' | 'snapshot' | 'offline';

interface LiveState {
  mode: FeedMode;
  ready: boolean;
  lastEventAt: number;
  overview: MarketOverview | null;
  snapshots: Record<string, Snapshot>;
  candles: Record<string, LiveCandle>;
  signals: Signal[];
  news: NewsItem[];
  orders: Order[];
  trades: Trade[];
  instruments: Instrument[];
  universe: UniverseStock[];
  snapshotAt: number | null;
  fundamentals: Record<string, StockAnalysis>;
  sparklines: Record<string, Sparkline>;
  newsBySymbol: Record<string, NewsArticle[]>;
  watchlist: string[];
  portfolio: PortfolioHolding[];
  setMode: (m: FeedMode) => void;
  setReady: (v: boolean) => void;
  touch: () => void;
  setOverview: (o: MarketOverview | null) => void;
  setInstruments: (items: Instrument[]) => void;
  setUniverse: (items: UniverseStock[]) => void;
  setSnapshotAt: (t: number | null) => void;
  setAnalysis: (f: Record<string, StockAnalysis>, s: Record<string, Sparkline>, options?: MergeAnalysisOptions) => void;
  setNewsBySymbol: (rec: Record<string, NewsArticle[]>) => void;
  setWatchlist: (list: string[]) => void;
  toggleWatch: (sym: string) => boolean;
  setPortfolio: (holdings: PortfolioHolding[]) => void;
  updateSnapshots: (items: Snapshot[]) => void;
  updateCandles: (items: LiveCandle[]) => void;
  addSignal: (s: Signal) => void;
  addNews: (n: NewsItem) => void;
  addOrder: (o: Order) => void;
  addTrade: (t: Trade) => void;
  replaceSignals: (items: Signal[]) => void;
  replaceNews: (items: NewsItem[]) => void;
}

let socket: WebSocket | null = null;
let retry = 0;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let relayTimer: ReturnType<typeof setTimeout> | null = null;
let snapshotTimer: ReturnType<typeof setInterval> | null = null;

// ---- per-profile persistent watchlist ----
// The static deploy has no accounts backend, so each device-local profile
// gets its own list. Guest keeps the older single-list behaviour (and the
// legacy v1 key is adopted once on first run).
const WL_LEGACY_KEY = 'tradealgo.watchlist.v1';
const WL_KEY_PREFIX = 'tradealgo.watchlist.v2';
function readCachedUserId(): number | null {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) return null;
    if (token.startsWith('local.')) {
      const id = Number(token.split('.')[1]);
      return Number.isFinite(id) ? id : null;
    }
    // Hosted API session: the JWT subject is the Postgres user id. Keep the
    // local watchlist cache keyed by that id across reloads.
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const claims = JSON.parse(atob(padded)) as { sub?: unknown };
    const id = Number(claims.sub);
    return Number.isFinite(id) ? id : null;
  } catch {
    return null;
  }
}

let activeWatchlistUserId: number | null = readCachedUserId();

const watchlistKey = (userId: number | null): string =>
  `${WL_KEY_PREFIX}.${userId == null ? 'guest' : `u${userId}`}`;

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (Array.isArray(arr)) return [...new Set(arr.filter((x): x is string => typeof x === 'string'))];
  } catch {
    // ignore corrupt storage
  }
  return [];
}

function writeList(key: string, list: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // storage unavailable — skip persistence
  }
}

function loadWatchlist(userId: number | null = activeWatchlistUserId): string[] {
  const key = watchlistKey(userId);
  const own = readList(key);
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(key);
  } catch {
    // storage unavailable
  }
  if (stored) return own;
  if (userId == null) {
    const legacy = readList(WL_LEGACY_KEY);
    if (legacy.length) {
      writeList(key, legacy);
      return legacy;
    }
  }
  return own;
}

/**
 * Point future watchlist writes at a profile and load that profile's list.
 * `seedFromGuest` carries a list built before signup into the new profile.
 */
export function setWatchlistProfile(
  userId: number | null,
  options: { seedFromGuest?: boolean } = {},
): void {
  const switched = activeWatchlistUserId !== userId;
  activeWatchlistUserId = userId;
  let list = loadWatchlist(userId);
  if (options.seedFromGuest && userId != null) {
    const guest = loadWatchlist(null);
    if (guest.length) {
      list = [...new Set([...guest, ...list])];
      writeList(watchlistKey(userId), list);
    }
  }
  const current = useLive.getState().watchlist;
  const changed = switched || current.length !== list.length || current.some((sym, i) => sym !== list[i]);
  if (changed) useLive.getState().setWatchlist(list);
}

/**
 * Sync with the hosted Postgres watchlist. The server list is authoritative
 * for a logged-in account (so removals on one device also disappear on the
 * next). `pushLocal` uploads a guest/device list first — used on signup.
 */
export async function syncWatchlist(options: { pushLocal?: boolean } = {}): Promise<void> {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token || token.startsWith('local.')) return;
    if (options.pushLocal) {
      const local = useLive.getState().watchlist;
      for (const sym of local) {
        await post(`/api/watchlist/${encodeURIComponent(sym)}`, {}).catch(() => {});
      }
    }
    const server = await get<string[]>('/api/watchlist');
    if (!Array.isArray(server)) return;
    const cleaned = [...new Set(server.map((s) => String(s).toUpperCase()))];
    useLive.getState().setWatchlist(cleaned);
    writeList(watchlistKey(activeWatchlistUserId), cleaned);
  } catch {
    // no backend — local list stands
  }
}

// ---- per-profile persistent portfolio ----
// Holdings follow the same device-local profile boundary as the watchlist.
let activePortfolioUserId: number | null = readCachedUserId();

/**
 * Point future portfolio writes at a profile and load that profile's
 * holdings. Signup can carry guest holdings into the new profile without
 * overwriting entries the profile already has.
 */
export function setPortfolioProfile(
  userId: number | null,
  options: { seedFromGuest?: boolean } = {},
): void {
  const switched = activePortfolioUserId !== userId;
  activePortfolioUserId = userId;
  let holdings = loadPortfolio(userId);
  if (options.seedFromGuest && userId != null) {
    const guest = loadPortfolio(null);
    if (guest.length) {
      holdings = mergePortfolioHoldings(holdings, guest);
      savePortfolio(userId, holdings);
    }
  }
  const current = useLive.getState().portfolio;
  const same =
    current.length === holdings.length &&
    current.every(
      (item, index) =>
        item.symbol === holdings[index]?.symbol &&
        item.quantity === holdings[index]?.quantity &&
        item.avgBuyPrice === holdings[index]?.avgBuyPrice &&
        item.buyDate === holdings[index]?.buyDate &&
        item.notes === holdings[index]?.notes &&
        item.updatedAt === holdings[index]?.updatedAt,
    );
  if (switched || !same) useLive.getState().setPortfolio(holdings);
}

/** Persist the active profile's holdings and publish them to subscribers. */
export function savePortfolioHoldings(holdings: PortfolioHolding[]): void {
  savePortfolio(activePortfolioUserId, holdings);
  useLive.getState().setPortfolio(holdings);
}

export const useLive = create<LiveState>((set, get) => ({
  mode: 'offline',
  ready: false,
  lastEventAt: 0,
  overview: null,
  snapshots: {},
  candles: {},
  signals: [],
  news: [],
  orders: [],
  trades: [],
  instruments: [],
  universe: [],
  snapshotAt: null,
  fundamentals: {},
  sparklines: {},
  newsBySymbol: {},
  watchlist: loadWatchlist(),
  portfolio: loadPortfolio(activePortfolioUserId),
  setMode: (m) => set({ mode: m }),
  setReady: (v) => set({ ready: v }),
  touch: () => set({ lastEventAt: Date.now() }),
  setOverview: (o) => set({ overview: o }),
  setInstruments: (items) => set({ instruments: items }),
  setUniverse: (items) => set({ universe: items }),
  setSnapshotAt: (t) => set({ snapshotAt: t }),
  setAnalysis: (f, s, options) => set((st) => {
    const fundamentals = { ...st.fundamentals };
    for (const [sym, incoming] of Object.entries(f)) {
      fundamentals[sym] = mergeAnalysisEntry(fundamentals[sym], incoming, options);
    }
    const sparklines = { ...st.sparklines };
    for (const [sym, pts] of Object.entries(s)) sparklines[sym] = sessionDailyPoints(pts);
    return { fundamentals, sparklines };
  }),
  // Buckets are filtered here, at ingestion, so no consumer (chart markers,
  // stock news, analyst context) can surface another company's story.
  setNewsBySymbol: (rec) =>
    set((st) => {
      const filtered: Record<string, NewsArticle[]> = {};
      for (const [sym, rows] of Object.entries(rec)) {
        filtered[sym] = filterRelevantNews(rows, sym, st.instruments);
      }
      return { newsBySymbol: { ...st.newsBySymbol, ...filtered } };
    }),
  setWatchlist: (list) => set({ watchlist: list }),
  setPortfolio: (holdings) => set({ portfolio: holdings }),
  toggleWatch: (sym) => {
    const cur = get().watchlist;
    const had = cur.includes(sym);
    const next = had ? cur.filter((s) => s !== sym) : [...cur, sym];
    set({ watchlist: next });
    writeList(watchlistKey(activeWatchlistUserId), next);
    // watchlisted symbols get priority on-demand fundamentals immediately
    if (!had) void ensureFundamentals([sym]);
    // Best-effort server sync for a hosted backend session. Device-local
    // profiles skip it entirely — there is no account row to write to.
    let token: string | null = null;
    try {
      token = localStorage.getItem(AUTH_TOKEN_KEY);
    } catch {
      // storage unavailable
    }
    if (token && !token.startsWith('local.')) {
      if (!had) post(`/api/watchlist/${encodeURIComponent(sym)}`, {}).catch(() => {});
      else del(`/api/watchlist/${encodeURIComponent(sym)}`).catch(() => {});
    }
    return !had;
  },
  updateSnapshots: (items) => {
    const snapshots = { ...get().snapshots };
    for (const item of items) snapshots[item.symbol] = item;
    set({ snapshots });
  },
  updateCandles: (items) => {
    const candles = { ...get().candles };
    for (const c of items) candles[`${c.symbol}:${c.timeframe}`] = c;
    set({ candles });
  },
  addSignal: (s) => set((st) => ({ signals: [s, ...st.signals].slice(0, 200) })),
  addNews: (n) => set((st) => ({ news: [n, ...st.news].slice(0, 200) })),
  addOrder: (o) => set((st) => ({ orders: [o, ...st.orders].slice(0, 200) })),
  addTrade: (t) => set((st) => ({ trades: [t, ...st.trades].slice(0, 200) })),
  replaceSignals: (items) => set({ signals: items.slice(0, 200) }),
  replaceNews: (items) => set({ news: items.slice(0, 200) }),
}));

interface QuoteLike {
  id?: number | null;
  name?: string | null;
  sector?: string | null;
  isin?: string | null;
  exchange?: string | null;
  marketCap?: number | null;
  symbol?: string | null;
  price?: number | null;
  changePct?: number | null;
  change?: number | null;
  prevClose?: number | null;
  dayOpen?: number | null;
  dayHigh?: number | null;
  dayLow?: number | null;
  ts?: number | null;
  dayVolume?: number | null;
  volume?: number | null;
  basePrice?: number | null;
}

/** Map /api/instruments rows or snapshot.json quotes into Snapshot shape.
 *  `sourceTs` keeps the publish time of a snapshot file so hours-old quotes
 *  don't get stamped as fresh (issues.md E2). */
function quotesToSnapshots(list: QuoteLike[], sourceTs?: number): Snapshot[] {
  const now = sourceTs ?? Date.now();
  return list
    .filter((q) => q.symbol)
    .map((q) => {
      const price = Number(q.price ?? q.basePrice ?? 0);
      const changePct = Number(q.changePct ?? 0);
      const prevClose = Number(q.prevClose ?? (price - price * (changePct / 100)));
      const change = Number(q.change ?? price - prevClose);
      const quoteTs = Number(q.ts ?? now);
      return {
        instrumentId: 0,
        symbol: String(q.symbol),
        price,
        prevClose,
        change,
        changePct,
        dayOpen: Number(q.dayOpen ?? q.prevClose ?? price),
        dayHigh: Number(q.dayHigh ?? price),
        dayLow: Number(q.dayLow ?? price),
        dayVolume: Number(q.dayVolume ?? q.volume ?? 0),
        // Prefer the exchange quote time when the feed carries one; `now`
        // only means "when this snapshot was fetched" and would label a
        // 15:30 close as an evening update.
        ts: Number.isFinite(quoteTs) && quoteTs > 0 ? quoteTs : now,
      } satisfies Snapshot;
    });
}

/** Normalise snapshot/REST instrument rows into the frontend Instrument type. */
function toInstruments(list: QuoteLike[]): Instrument[] {
  return list
    .filter((q) => q.symbol)
    .map((q) => {
      const price = Number(q.price ?? q.basePrice ?? 0);
      return {
        id: Number(q.id ?? 0),
        symbol: String(q.symbol),
        name: String(q.name ?? q.symbol),
        sector: String(q.sector ?? ''),
        isin: String(q.isin ?? ''),
        exchange: String(q.exchange ?? 'NSE'),
        marketCap: Number(q.marketCap ?? 0),
        basePrice: price,
      } satisfies Instrument;
    });
}

async function pollOnce(): Promise<boolean> {
  try {
    const [quotes, overview, sigs] = await Promise.all([
      get<QuoteLike[]>('/api/instruments'),
      get<MarketOverview>('/api/market/overview').catch(() => null),
      get<Signal[]>('/api/signals?limit=60').catch(() => null),
    ]);
    const live = useLive.getState();
    if (quotes.length) {
      live.updateSnapshots(quotesToSnapshots(quotes));
      applyQuoteInstruments(toInstruments(quotes));
    }
    if (overview) live.setOverview(overview);
    if (sigs && !live.signals.length) live.replaceSignals(sigs);
    else if (sigs && sigs.length > live.signals.length) live.replaceSignals(sigs);
    useLive.getState().setMode('polling');
    return true;
  } catch {
    return false;
  }
}

function startPolling(): void {
  if (pollTimer) return;
  // Static/CDN builds have no /api/instruments endpoints; the relay + snapshot
  // feed already keeps them live. Polling here only caused 404 storms.
  if (import.meta.env.PROD && !import.meta.env.VITE_API_URL) return;
  let inFlight = false;
  const tick = async () => {
    const st = useLive.getState();
    if (st.mode === 'live' || st.mode === 'relay' || st.mode === 'snapshot') return;
    if (inFlight) return; // previous poll still pending — never overlap
    inFlight = true;
    try {
      const ok = await pollOnce();
      if (!ok && useLive.getState().mode === 'polling') {
        useLive.getState().setMode('offline');
      }
    } finally {
      inFlight = false;
    }
  };
  void tick();
  pollTimer = setInterval(tick, 4000);
}

function stopPolling(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

export const CAP_LABEL: Record<string, string> = { large: 'Large cap', mid: 'Mid cap', small: 'Small cap' };

// Symbol -> sector. universe.json carries the cap band but no industry, and
// using the cap band in the sector slot made every sector filter compare
// market-cap buckets instead of industries - which is how a large-cap IT stock
// ended up with large-cap banks as its peers. sectors.json is the TradingView
// scanner map, refreshed daily by CI.
// Automation-data first: it is republished daily by CI, while the bundle's
// same-origin copy only changes when main is promoted/deployed.
const SECTOR_URLS = [
  '/data/sectors.json',
  '/data/sectors.json',
  '/sectors.json',
  '/data/sectors.json',
  '/data/sectors.json',
];

type SectorFile = { sectors?: Record<string, { sector?: string; industry?: string }> };

async function loadSectorMap(): Promise<Record<string, string>> {
  const data = await loadJson<SectorFile>(SECTOR_URLS);
  const out: Record<string, string> = {};
  for (const [sym, entry] of Object.entries(data?.sectors ?? {})) {
    const sector = typeof entry?.sector === 'string' ? entry.sector.trim() : '';
    if (sector) out[sym] = sector;
  }
  return out;
}

function universeToInstruments(stocks: UniverseStock[], sectors: Record<string, string>): Instrument[] {
  return stocks.map((u, i) => ({
    id: i + 1,
    symbol: u.symbol,
    name: u.name,
    sector: sectors[u.symbol] ?? '',
    isin: u.isin,
    exchange: u.exchange,
    marketCap: u.mktCap ?? 0,
    basePrice: 0,
  }));
}

function applyQuoteInstruments(incoming: Instrument[]): void {
  if (!incoming.length) return;
  const live = useLive.getState();
  if (!live.instruments.length) {
    live.setInstruments(incoming);
    return;
  }
  const have = new Set(live.instruments.map((i) => i.symbol));
  const extra = incoming.filter((i) => !have.has(i.symbol));
  if (extra.length) live.setInstruments([...live.instruments, ...extra]);
}

function seedInstrumentsIfEmpty(): void {
  const live = useLive.getState();
  if (live.instruments.length || live.universe.length) return;
  live.setInstruments(
    NSE_UNIVERSE.map((u, i) => ({
      id: i + 1,
      symbol: u.symbol,
      name: u.name,
      sector: u.sector,
      isin: '',
      exchange: 'NSE',
      marketCap: 0,
      basePrice: 0,
    })),
  );
}

// Automation-data first: it holds the official NSE/BSE listing book refreshed
// daily by the IPO sync workflow. Raw GitHub is tried before jsDelivr because
// branch CDN copies can lag a newly pushed daily artifact for hours; the raw
// host caches for only ~5 minutes. Same-origin/main copies are last-resort
// fallbacks from the last redeploy.
const UNIVERSE_URLS = [
  '/data/universe.json',
  '/data/universe.json',
  '/universe.json',
  '/data/universe.json',
  '/data/universe.json',
];

async function loadUniverse(): Promise<boolean> {
  const [data, sectors] = await Promise.all([
    loadJson<{ stocks?: UniverseStock[] }>(UNIVERSE_URLS),
    loadSectorMap(),
  ]);
  if (!data?.stocks?.length) return false;
  const live = useLive.getState();
  live.setUniverse(data.stocks);
  live.setInstruments(universeToInstruments(data.stocks, sectors));
  return true;
}

export async function refreshSymbols(symbols: string[]): Promise<void> {
  const extra = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].slice(0, 24);
  if (!extra.length) return;
  try {
    const res = await fetchWithTimeout(`/api/live?symbols=${encodeURIComponent(extra.join(','))}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { ts: number; quotes: QuoteLike[]; index?: { symbol: string; price: number; changePct: number; timestamp?: number } | null };
    if (!data.quotes?.length) return;
    const live = useLive.getState();
    live.updateSnapshots(quotesToSnapshots(data.quotes));
    live.touch();
  } catch {
    // ignore — chart/page still work off /api/chart
  }
}

function overviewFromQuotes(quotes: QuoteLike[], ts: number, index?: { symbol: string; price: number; changePct: number; timestamp?: number } | null): MarketOverview {
  const snaps = quotesToSnapshots(quotes);
  const adv = snaps.filter((s) => s.changePct > 0.02).length;
  const dec = snaps.filter((s) => s.changePct < -0.02).length;
  const unchanged = snaps.length - adv - dec;
  const bySector = new Map<string, number[]>();
  for (const q of quotes) {
    const sector = String(q.sector ?? '');
    if (!sector) continue;
    const arr = bySector.get(sector) ?? [];
    arr.push(Number(q.changePct ?? 0));
    bySector.set(sector, arr);
  }
  const sectorPerformance = [...bySector.entries()]
    .map(([sector, vals]) => ({
      sector,
      changePct: vals.reduce((a, b) => a + b, 0) / vals.length,
      count: vals.length,
    }))
    .sort((a, b) => b.changePct - a.changePct);
  const ranked = [...snaps].sort((a, b) => b.changePct - a.changePct);
  const byVol = [...snaps].sort((a, b) => b.dayVolume - a.dayVolume);
  const idx = index && index.price > 0
    ? { symbol: index.symbol || 'NIFTY 50', price: index.price, changePct: index.changePct, timestamp: index.timestamp ?? ts }
    : { symbol: 'NIFTY 50', price: 0, changePct: 0, timestamp: ts };
  return {
    index: idx,
    market: { advancers: adv, decliners: dec, unchanged, total: snaps.length },
    sectorPerformance,
    gainers: ranked.slice(0, 10),
    losers: [...ranked].reverse().slice(0, 10),
    topVolume: byVol.slice(0, 10),
    updatedAt: ts,
  };
}

function isIstSessionNow(): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const wd = parts.find((p) => p.type === 'weekday')?.value ?? '';
  if (wd === 'Sat' || wd === 'Sun') return false;
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const hm = hour * 60 + minute;
  return hm >= 9 * 60 && hm <= 15 * 60 + 40;
}

function startRelay(): void {
  if (relayTimer) return;
  seedInstrumentsIfEmpty();
  let tickInFlight = false;
  const tick = async () => {
    const st = useLive.getState();
    if (st.mode === 'live') return;
    if (tickInFlight) return; // previous relay call still pending — never overlap
    tickInFlight = true;
    try {
      const res = await fetchWithTimeout('/api/live', { cache: 'no-store' });
      if (!res.ok) throw new Error(`relay ${res.status}`);
      const data = (await res.json()) as {
        ts: number;
        quotes: QuoteLike[];
        index?: { symbol: string; price: number; changePct: number; timestamp?: number } | null;
      };
      if (!data.quotes?.length) throw new Error('no quotes');
      const live = useLive.getState();
      live.updateSnapshots(quotesToSnapshots(data.quotes));
      applyQuoteInstruments(toInstruments(data.quotes));
      live.touch();
      live.setOverview(overviewFromQuotes(data.quotes, data.ts, data.index));
      live.setSnapshotAt(data.ts);
      if (live.mode !== 'live') live.setMode('relay');
      const watched = useLive.getState().watchlist;
      const held = useLive.getState().portfolio.map((item) => item.symbol);
      const tracked = [...new Set([...watched, ...held])];
      if (tracked.length) void refreshSymbols(tracked);
    } catch {
      const live = useLive.getState();
      if (live.mode === 'relay' && Object.keys(live.snapshots).length) live.setMode('snapshot');
    } finally {
      tickInFlight = false;
    }
  };
  void tick();
  const cadence = () => (isIstSessionNow() ? 8_000 : 25_000);
  const loop = () => {
    relayTimer = setTimeout(() => {
      void tick().finally(loop);
    }, cadence());
  };
  loop();
}

function stopRelay(): void {
  if (relayTimer) {
    clearTimeout(relayTimer);
    relayTimer = null;
  }
}

/** Live datasets: CI commits a fresh snapshot to the automation-data branch on
 *  every run (fetched live, no redeploy needed); the bundle's copies are a
 *  last-resort fallback only. Automation-data first, then the bundle. */
const SNAPSHOT_URLS = [
  '/data/snapshot.json',
  '/data/snapshot.json',
  '/data/snapshot.json',
  '/snapshot.json',
];

// Raw GitHub first (5-minute cache) so freshly imported IPO entries in
// analysis.json are visible immediately instead of waiting on jsDelivr's
// longer branch cache; jsDelivr remains the fallback and CDN.
const ANALYSIS_URLS = [
  '/analysis-summary.json',
  '/data/analysis-summary.json',
];

const NEWS_URLS = [
  '/data/news.json',
  '/data/news.json',
  '/news.json',
];

// Breaking posts from major business channels on X (scripts/ci/x-news.ts).
// Symbol-matched posts also live in news.json; this file additionally
// carries macro posts that belong to no single symbol.
const X_NEWS_URLS = [
  '/data/x-news.json',
  '/data/x-news.json',
  '/x-news.json',
];

async function loadJson<T>(urls: string[]): Promise<T | null> {
  for (const url of new Set(urls)) {
    try {
      // Heavy JSON artifacts stay cacheable: the browser reuses them across
      // stock tabs/reloads instead of re-downloading 13+ MB every time. The
      // payloads refresh nightly; 5 minutes of HTTP caching is harmless.
      const res = await fetchWithTimeout(url, {});
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) continue;
      const data = (await res.json()) as T;
      if (data && typeof data === 'object') return data;
    } catch {
      continue;
    }
  }
  return null;
}

let newsInflight: Promise<boolean> | null = null;

export async function loadNews(): Promise<boolean> {
  if (newsInflight) return newsInflight;
  newsInflight = loadNewsOnce().finally(() => {
    newsInflight = null;
  });
  return newsInflight;
}

async function loadNewsOnce(): Promise<boolean> {
  const data = await loadJson<{ generatedAt?: string; items?: Record<string, NewsArticle[]> }>(NEWS_URLS);
  if (data?.items) {
    const live = useLive.getState();
    live.setNewsBySymbol(data.items);
    const stored = useLive.getState().newsBySymbol;
    const flat: NewsArticle[] = [];
    for (const sym of Object.keys(data.items)) {
      for (const a of stored[sym] ?? []) flat.push({ ...a, symbol: a.symbol || sym });
    }
    applyNewsFeed(articlesToFeed(flat));
  }
  void loadXNews();
  void fetchRelayNews();
  return Boolean(data?.items);
}

let xNewsInflight: Promise<boolean> | null = null;

function loadXNews(): Promise<boolean> {
  if (xNewsInflight) return xNewsInflight;
  xNewsInflight = loadXNewsOnce().finally(() => {
    xNewsInflight = null;
  });
  return xNewsInflight;
}

async function loadXNewsOnce(): Promise<boolean> {
  const data = await loadJson<XNewsFile>(X_NEWS_URLS);
  const items = data?.items ?? [];
  if (!items.length) return false;
  const flat: NewsArticle[] = [];
  const bySymbol: Record<string, NewsArticle[]> = {};
  for (const item of items) {
    if (!item.title || !item.url) continue;
    const base: NewsArticle = {
      title: item.title,
      source: item.source || 'X',
      sourceUrl: item.sourceUrl || item.expandedUrl || undefined,
      url: item.url,
      publishedAt: item.publishedAt || new Date().toISOString(),
      symbol: item.symbols?.[0] ?? '',
      via: 'x',
      handle: item.handle,
    };
    flat.push(base);
    for (const sym of item.symbols ?? []) {
      const rows = bySymbol[sym] ?? (bySymbol[sym] = [...(useLive.getState().newsBySymbol[sym] ?? [])]);
      if (!rows.some((r) => r.url === base.url)) rows.push({ ...base, symbol: sym });
    }
  }
  if (Object.keys(bySymbol).length) useLive.getState().setNewsBySymbol(bySymbol);
  // Merges with (and dedupes against) the news.json feed by headline in
  // applyNewsFeed, so X breaking posts surface on the dashboard too.
  applyNewsFeed(articlesToFeed(flat));
  return true;
}

function articlesToFeed(articles: NewsArticle[]): NewsItem[] {
  return articles
    .filter((a) => a.title && a.url)
    .map((a, i) => ({
      id: i + 1,
      instrumentId: null,
      symbol: a.symbol || null,
      headline: a.title,
      summary: null,
      source: a.source || 'Google News',
      category: 'NEWS',
      sentiment: 'NEUTRAL',
      impact: 'LOW',
      tags: [],
      publishedAt: Date.parse(a.publishedAt) || Date.now(),
      url: a.url,
      ...(a.via === 'x' ? { via: 'x' as const, handle: a.handle } : {}),
    }));
}

function applyNewsFeed(items: NewsItem[]): void {
  if (!items.length) return;
  const live = useLive.getState();
  const byHead = new Map<string, NewsItem>();
  for (const n of [...items, ...live.news.filter((n) => n.url)]) {
    if (!byHead.has(n.headline)) byHead.set(n.headline, n);
  }
  live.replaceNews([...byHead.values()].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 48));
}

export async function fetchRelayNews(symbol?: string): Promise<NewsArticle[]> {
  try {
    const path = symbol
      ? `/api/news?symbol=${encodeURIComponent(symbol)}&limit=100`
      : '/api/news?limit=48';
    const res = await fetchWithTimeout(path, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { hits?: Array<{ title?: string; source?: string; sourceUrl?: string; url?: string; publishedAt?: string; symbol?: string | null; via?: string; handle?: string }> };
    const hits: NewsArticle[] = (data.hits ?? [])
      .filter((h) => h.title && h.url)
      .map((h) => ({
        title: String(h.title),
        source: String(h.source || 'Google News'),
        sourceUrl: h.sourceUrl || undefined,
        url: String(h.url),
        publishedAt: h.publishedAt || new Date().toISOString(),
        symbol: h.symbol || symbol || '',
        ...(h.via === 'x' ? { via: 'x' as const, handle: h.handle } : {}),
      }));
    // Symbol-specific relay results are for the stock page's news lists only.
    // Writing them into newsBySymbol changed the published news-tone input the
    // Screener Insights ranking used, so opening a stock silently moved its
    // overall score. Keep that store on the published feed so both screens
    // score the same articles.
    applyNewsFeed(articlesToFeed(hits));
    return hits;
  } catch {
    return [];
  }
}

let analysisInflight: Promise<boolean> | null = null;

export async function loadAnalysis(): Promise<boolean> {
  if (analysisInflight) return analysisInflight;
  analysisInflight = loadAnalysisOnce().finally(() => {
    analysisInflight = null;
  });
  return analysisInflight;
}

async function loadAnalysisOnce(): Promise<boolean> {
  const data = await loadJson<{
    stocks?: Record<string, StockAnalysis>;
    sparklines?: Record<string, Sparkline>;
  }>(ANALYSIS_URLS);
  if (!data?.stocks) return false;
  useLive.getState().setAnalysis(data.stocks, data.sparklines ?? {});
  return true;
}

// One symbol (~10-25 KB) instead of the 13+ MB analysis book. The relay reads
// the per-symbol file built/synced from automation-data.
const symbolAnalysisInflight = new Map<string, Promise<boolean>>();

// Indices have price history only — never ask the fundamentals book for them.
const INDEX_ONLY_SYMBOLS = new Set(['NIFTY', 'NIFTY50', 'SENSEX', 'BANKNIFTY', 'NIFTYIT', 'NIFTYMIDCAP']);

export async function ensureSymbolAnalysis(symbol: string): Promise<boolean> {
  const sym = symbol.trim().toUpperCase();
  if (!sym || INDEX_ONLY_SYMBOLS.has(sym)) return false;
  // Never use an unvalidated URL/path fragment as an object key.
  if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(sym)) return false;
  const existing = useLive.getState().fundamentals[sym];
  if (existing && !staleAnalysis(sym)) return true;
  const pending = symbolAnalysisInflight.get(sym);
  if (pending) return pending;
  const task = (async () => {
    try {
      const res = await fetchWithTimeout(`/api/macro?analysis=${encodeURIComponent(sym)}`, {}, 12_000);
      if (!res.ok) return false;
      const data = (await res.json()) as { stock?: StockAnalysis; sparkline?: Sparkline };
      if (!data?.stock) return false;
      const spark: Record<string, Sparkline> = data.sparkline ? { [sym]: data.sparkline } : {};
      useLive.getState().setAnalysis({ [sym]: data.stock }, spark);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    symbolAnalysisInflight.delete(sym);
  });
  symbolAnalysisInflight.set(sym, task);
  return task;
}

// Full fundamentals summary is needed only by the Screener. Every other page
// uses the lightweight universe/snapshot feed, per-symbol analysis, or its own
// artifact. News feed is needed on the dashboard, stock pages (company news +
// the news meter) and insights screener.
export function ensureRouteData(pathname: string): void {
  if (pathname.startsWith('/stock/')) {
    const raw = pathname.split('/')[2] ?? '';
    try {
      const sym = decodeURIComponent(raw).toUpperCase();
      if (sym) void ensureSymbolAnalysis(sym);
    } catch {
      // malformed URL — Stock page shows its not-found state
    }
    void loadNews();
    return;
  }
  if (pathname === '/') {
    void loadNews();
    return;
  }
  if (pathname === '/screener' || pathname === '/insights') {
    void loadAnalysis();
    void loadNews();
    return;
  }
  if (pathname === '/portfolio') {
    void loadAnalysis();
    void loadNews();
    return;
  }
}

// ---- on-demand fundamentals ----------------------------------------------
// Fills the gaps the nightly batch hasn't reached yet by asking the
// /api/funda relay (free Yahoo data). Watchlisted/previously viewed stocks are
// prioritised automatically — no clicks required. Prices keep streaming via
// the /api/live + /api/chart relays regardless.

const fundaFetching = new Set<string>();

const fundaRefreshed = new Set<string>();

const FUNDA_TIMEOUT_MS = 22_000;
const FUNDA_REFRESH_TIMEOUT_MS = 28_000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function staleAnalysis(s: string): boolean {
  const existing = useLive.getState().fundamentals[s];
  if (!existing || !existing.financials) return true;
  // Partial rows (older artifact entries, or a relay that answered without
  // the model) must be fetched again instead of counting as complete.
  if (!existing.verdict?.rating) return true;
  const view = existing.financials.views?.[existing.financials.defaultView];
  const hasStatements = Boolean(view?.pl?.years?.length);
  if (!hasStatements) return true;
  if (fundaRefreshed.has(s)) return false;
  // Old carried entries can have statements but still miss the two ratios the
  // Buffett screen needs; ask the relay once per session to fill them.
  if (existing.metrics && (existing.metrics.roe == null || existing.metrics.debtToEquity == null)) return true;
  // The published financials do not need a live Finology block to be complete:
  // requiring it made every stock call /api/funda on open, and that Yahoo
  // relay overwrote the published ratios with zeros/nulls. Only a genuinely
  // thin entry (no core ratios) should ask the relay again.
  if (!existing.metrics) return true;
  if (existing.metrics.pe == null && existing.metrics.bookValue == null && existing.metrics.eps == null) return true;
  return false;
}

/** One /api/funda call. Returns the symbols that came back with a usable
 *  verdict, so a partial/failed response never gets marked as refreshed. */
async function fetchFundaBatch(
  batch: string[],
  options: { refresh?: boolean; authoritative?: boolean } = {},
): Promise<Set<string>> {
  const query =
    `/api/funda?symbols=${encodeURIComponent(batch.join(','))}` +
    (options.refresh ? '&refresh=1' : '');
  const res = await fetchWithTimeout(
    query,
    { cache: 'no-store' },
    options.refresh ? FUNDA_REFRESH_TIMEOUT_MS : FUNDA_TIMEOUT_MS,
  );
  if (!res.ok) return new Set();
  const data = (await res.json()) as { stocks?: Record<string, StockAnalysis> };
  const stocks = data?.stocks;
  if (!stocks) return new Set();
  useLive.getState().setAnalysis(
    stocks,
    {},
    options.authoritative ? undefined : { preserveVerdict: true },
  );
  return new Set(Object.keys(stocks).filter((s) => Boolean(stocks[s]?.verdict?.rating)));
}

export async function ensureFundamentals(symbols: string[]): Promise<void> {
  // Let a pending per-symbol (or full) analysis land first so an automatic
  // background fill merges into the published verdict instead of racing it.
  for (const s of symbols) {
    const sym = s.trim().toUpperCase();
    const pending = symbolAnalysisInflight.get(sym);
    if (pending) {
      try {
        await pending;
      } catch {
        // fall through; the published row may still be absent
      }
    }
  }
  if (analysisInflight) {
    try {
      await analysisInflight;
    } catch {
      // fall through to the fetch; the published row may still be absent
    }
  }
  const missing = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].filter((s) => {
    if (fundaFetching.has(s)) return false;
    return staleAnalysis(s);
  });
  if (!missing.length) return;
  for (const s of missing) fundaFetching.add(s);
  const settled = new Set<string>();
  try {
    for (let i = 0; i < missing.length; i += 8) {
      const batch = missing.slice(i, i + 8);
      const needsStatements = batch.some((s) => {
        const existing = useLive.getState().fundamentals[s];
        const view = existing?.financials?.views?.[existing.financials.defaultView];
        return !view?.pl?.years?.length;
      });
      // A cold serverless start or a slow upstream is usually gone by the
      // second attempt. Without this, one timeout blanked the model until a
      // full page reload.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const got = await fetchFundaBatch(batch, { refresh: needsStatements });
          for (const sym of got) settled.add(sym);
          if (batch.every((sym) => got.has(sym))) break;
        } catch {
          // fall through to the backoff retry
        }
        if (attempt === 0) await sleep(600);
      }
    }
  } finally {
    for (const s of missing) {
      fundaFetching.delete(s);
      // Only a real row counts as refreshed; a failure stays retryable.
      if (settled.has(s)) fundaRefreshed.add(s);
    }
  }
}

/** Force a fresh model for one symbol. Used by the in-place reload button. */
export async function reloadFundamentals(symbol: string): Promise<boolean> {
  const sym = symbol.trim().toUpperCase();
  if (!sym) return false;
  fundaFetching.add(sym);
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const got = await fetchFundaBatch([sym], { refresh: true, authoritative: true });
        if (got.has(sym) && useLive.getState().fundamentals[sym]?.verdict?.rating) {
          fundaRefreshed.add(sym);
          return true;
        }
      } catch {
        // retry below
      }
      if (attempt < 2) await sleep(700 * (attempt + 1));
    }
    return false;
  } finally {
    fundaFetching.delete(sym);
  }
}

async function loadCiSnapshot(): Promise<boolean> {
  const data = await loadJson<{
    generatedAt?: string;
    overview?: MarketOverview | null;
    instruments?: Array<Record<string, unknown> & QuoteLike> | null;
    signals?: Signal[] | null;
    news?: NewsItem[] | null;
  }>(SNAPSHOT_URLS);
  if (!data) return false;
  const viable = data.instruments?.length || data.signals?.length || data.news?.length;
  if (!viable) return false;
  const live = useLive.getState();
  if (data.instruments?.length) {
    const sourceTs = data.generatedAt ? new Date(data.generatedAt).getTime() : undefined;
    live.updateSnapshots(quotesToSnapshots(data.instruments, sourceTs));
    applyQuoteInstruments(toInstruments(data.instruments));
  }
  if (data.overview) live.setOverview(data.overview);
  if (data.signals?.length) live.replaceSignals(data.signals);
  if (data.generatedAt) live.setSnapshotAt(new Date(data.generatedAt).getTime());
  if (live.mode === 'offline') live.setMode('snapshot');
  return true;
}

/** Snapshot loading retries every 30s until it lands, so a transient GitHub
 *  raw fetch failure no longer leaves the UI stuck on the offline gate. */
function ensureSnapshot(): void {
  if (snapshotTimer) return;
  const attempt = async () => {
    const st = useLive.getState();
    if (st.mode !== 'offline' || Object.keys(st.snapshots).length) return;
    const ok = await loadCiSnapshot();
    if (!ok) console.warn('[live] snapshot unavailable, retrying in 30s');
  };
  void attempt();
  snapshotTimer = setInterval(attempt, 30_000);
}

let liveConnected = false;

/** Boot the live-data feed. Idempotent: reconnects and double-invokes reuse
 *  the existing timers instead of piling up duplicate intervals (each
 *  duplicate would add its own 10-min refresh + polling loops and, over a
 *  long session, storm the network into a frozen tab). */
export function connectLive() {
  if (!liveConnected) {
    liveConnected = true;
    seedInstrumentsIfEmpty();
    void loadUniverse();
    ensureSnapshot();
    startRelay();
    void syncWatchlist();
    ensureRouteData(window.location.pathname);
    // Heavy JSON (news ~1MB, analysis ~13MB) stays route-aware: only reload
    // what the current screen actually uses.
    let lastHeavy = 0;
    setInterval(() => {
      const gap = isIstSessionNow() ? 600_000 : 1_800_000;
      if (Date.now() - lastHeavy < gap) return;
      lastHeavy = Date.now();
      ensureRouteData(window.location.pathname);
      ensureFundamentals(useLive.getState().watchlist.slice(0, 12));
    }, 600_000);
    // watchlist edits trigger on-demand fundamentals for the newly added symbol
    useLive.subscribe((st, prev) => {
      if (st.watchlist !== prev.watchlist) void ensureFundamentals(st.watchlist.slice(0, 12));
      if (st.portfolio !== prev.portfolio) {
        const symbols = st.portfolio.map((item) => item.symbol);
        if (symbols.length) void ensureFundamentals(symbols.slice(0, 24));
      }
    });
  }
  connectSocket();
}

function configuredWsUrl(): string {
  const raw = (import.meta.env.VITE_WS_URL as string | undefined) ?? '';
  if (!raw) return '';
  // Quick Cloudflare tunnels expire; a stale one baked into a build must not
  // trigger reconnect/polling noise forever. Compare the parsed hostname.
  try {
    const host = new URL(raw).hostname.toLowerCase();
    if (host === 'trycloudflare.com' || host.endsWith('.trycloudflare.com')) return '';
  } catch {
    return '';
  }
  return raw;
}

function connectSocket() {
  const wsUrl = configuredWsUrl();
  const staticHost = import.meta.env.PROD && !wsUrl;
  if (staticHost) return;

  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const url = wsUrl || `${proto}://${location.host}/ws`;

  try {
    socket = new WebSocket(url);
  } catch {
    startPolling();
    return;
  }
  // Capture this connection: a later reconnect reassigns the module-level
  // `socket`, and the old handler must never close the newer connection.
  const conn = socket;

  socket.onopen = () => {
    retry = 0;
    stopPolling();
    useLive.getState().setMode('live');
  };

  socket.onmessage = (ev) => {
    let msg: { type: string; payload: unknown };
    try {
      msg = JSON.parse(ev.data as string);
    } catch {
      return;
    }
    const live = useLive.getState();
    live.touch();
    // The hub may broadcast a batch (array) or a single item — accept both so
    // a whole batch never lands as one malformed "signal" (issues.md C14).
    const items = <T,>(p: unknown): T[] => (Array.isArray(p) ? (p as T[]) : p == null ? [] : [p as T]);
    switch (msg.type) {
      case 'ready':
        live.setReady(true);
        break;
      case 'snapshot':
        live.updateSnapshots(items<Snapshot>(msg.payload));
        break;
      case 'candle':
        live.updateCandles(items<LiveCandle>(msg.payload));
        break;
      case 'signal':
        for (const s of items<Signal>(msg.payload)) live.addSignal(s);
        break;
      case 'news':
        for (const n of items<NewsItem>(msg.payload)) live.addNews(n);
        break;
      case 'order':
        for (const o of items<Order>(msg.payload)) live.addOrder(o);
        break;
      case 'trade':
        for (const t of items<Trade>(msg.payload)) live.addTrade(t);
        break;
      default:
        break;
    }
  };

  socket.onclose = () => {
    const st = useLive.getState();
    if (st.mode === 'live') st.setMode('offline');
    // If the snapshot/relay already took over, don't keep reconnecting to /ws.
    if (st.mode === 'snapshot' || st.mode === 'relay') return;
    startPolling(); // degrade to REST polling instead of a blank screen
    const delay = Math.min(1000 * 2 ** retry, 15000);
    retry += 1;
    setTimeout(connectLive, delay);
  };

  conn.onerror = () => conn.close();
}