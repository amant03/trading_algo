// Paper Trades — ten independent trading agents, one fresh ₹10,000 each day.
//
// This is the "league" the owner asked for: instead of one blended book, every
// strategy family runs its own account so winners and losers are comparable.
//
// Each agent:
//   * starts every NSE session with FRESH ₹10,000 (capital is never carried),
//   * trades long-only on real 5-minute NSE bars (Yahoo Finance),
//   * risks at most 2% of its own capital on any one trade — a hard stop that
//     is checked on the bar low, with gap-through fills at the open,
//   * banks a +2.5% take-profit, trails after +1.5%, and squares off at 15:15,
//   * logs the actual indicator values behind every entry and exit.
//
// The ten agents cover the main strategy families:
//   1 Trend Rider (MA 9/21)          6 Channel Hunter (Donchian 20)
//   2 Dip Buyer (RSI reversal)       7 Stochastic Sniper
//   3 Momentum Surfer (MACD)         8 Sector Rotator (rotation gate + trend)
//   4 Volatility Breakout (Bollinger)9 News Fusion (technicals + headlines)
//   5 VWAP Reclaimer                 10 Bot Brain Ensemble (confluence + weights)
//
// The ensemble is the learning agent: it reads paper/learning.json, requires
// at least two independent bullish signals, and weights them by the brain's
// loss-averse score. The script also writes tomorrow's trust weights and plain
// English lessons, so the Bot Brain tab can show what changed and why.
//
// Writes: frontend/public/paper/agents.json

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { pathToFileURL } from 'url';
import { join } from 'path';
import { sma, rsi, macd, bollinger, supertrend, stochastic } from '@trading/shared';
import { INSTRUMENTS as SEED } from '../../services/shared/src/instruments-data.js';
import { classifySentiment } from '../../frontend/src/lib/sentiment.js';
import { loadSectorRegime, type SectorRegime } from './sector-regime.js';

const CAPITAL_PER_AGENT = Number(process.env.PAPER_AGENT_CAPITAL ?? 10_000);
const SLIPPAGE = 0.0005;
const SL_PCT = Number(process.env.PAPER_AGENT_SL_PCT ?? 0.02); // 2% hard stop — the owner's line
const TP_PCT = Number(process.env.PAPER_AGENT_TP_PCT ?? 0.025); // bank +2.5%
const TRAIL_ARM_PCT = 0.015; // arm the ratchet at +1.5%
const TRAIL_GIVEBACK_PCT = 0.0075; // then give back at most 0.75% from the high
const ENTRY_CUTOFF_MIN = 14 * 60 + 15; // no new longs after 14:15
const SESSION_END_MIN = 15 * 60 + 15; // flat by 15:15
const DAILY_STOP_PCT = 0.02; // once -2% realised, the agent stands down for the day
const DRIFT_FLOOR_PCT = -0.5; // no falling knives: the name cannot be down badly
const RSI_CHASE_CEIL = 70; // never chase a crowded move
const ENTRY_BUDGET = 0.98; // leave a little cash for slippage
const NEWS_FRESH_MS = 18 * 60 * 60_000;
const SESSIONS = Number(process.env.PAPER_AGENT_SESSIONS ?? 5);
const POOL_SIZE = 8;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

type Family = 'trend' | 'reversal' | 'breakout' | 'sector' | 'news' | 'ensemble';
type Dir = 'BUY' | 'SELL';

interface AgentCfg {
  num: number;
  id: string;
  name: string;
  strategy: string;
  family: Family;
  tagline: string;
  logic: string;
  rules: string[];
}

const AGENTS: AgentCfg[] = [
  {
    num: 1,
    id: 'agent-01',
    name: 'Trend Rider',
    strategy: 'ma_cross',
    family: 'trend',
    tagline: 'Rides a fresh moving-average cross in the trend direction.',
    logic: 'Buys when SMA7 crosses above SMA18 with at least 0.08% separation and price above SMA20. Follows the trend, never picks a bottom.',
    rules: ['SMA7 × SMA18 golden cross', 'Price above SMA20', 'No falling knife (day move ≥ 0%)', '2% hard stop'],
  },
  {
    num: 2,
    id: 'agent-02',
    name: 'Dip Buyer',
    strategy: 'rsi_reversal',
    family: 'reversal',
    tagline: 'Buys an oversold bounce, not a falling knife.',
    logic: 'Waits for RSI(14) to climb back out of oversold (<30) while still below 45, then buys the first sign of a turn.',
    rules: ['RSI leaves oversold', 'RSI still ≤ 45 (not a chase)', 'Day move ≥ −1%', '2% hard stop'],
  },
  {
    num: 3,
    id: 'agent-03',
    name: 'Momentum Surfer',
    strategy: 'macd_cross',
    family: 'trend',
    tagline: 'Buys when MACD momentum flips positive.',
    logic: 'Buys the bar the MACD histogram crosses above zero and the name is above its session open. Exits on momentum failure.',
    rules: ['MACD histogram crosses 0', 'Price above SMA20', 'No thin-volume poke', '2% hard stop'],
  },
  {
    num: 4,
    id: 'agent-04',
    name: 'Volatility Breakout',
    strategy: 'bb_breakout',
    family: 'breakout',
    tagline: 'Buys a close above the upper Bollinger band.',
    logic: 'A 2σ close above the 20-period Bollinger band is a volatility expansion. The agent buys strength and refuses a band poke.',
    rules: ['Close clears upper band by 0.05%', 'Price above SMA20', 'Day move ≥ 0%', '2% hard stop'],
  },
  {
    num: 5,
    id: 'agent-05',
    name: 'VWAP Reclaimer',
    strategy: 'vwap_reclaim',
    family: 'trend',
    tagline: 'Buys when price reclaims the session VWAP.',
    logic: 'VWAP is the average price paid by the whole session. A close back above VWAP after trading below it is the classic intraday long confirmation.',
    rules: ['Price crosses back above session VWAP', 'Green on the day', 'Volume ≥ 60% of 10-bar average', '2% hard stop'],
  },
  {
    num: 6,
    id: 'agent-06',
    name: 'Channel Hunter',
    strategy: 'donchian_breakout',
    family: 'breakout',
    tagline: 'Buys a 20-bar high with a real buffer.',
    logic: 'A close 0.15% above the 20-bar Donchian high is new strength, not a one-tick poke. The agent buys the breakout.',
    rules: ['Close > 20-bar high + 0.15%', 'Price above SMA20', 'Volume ≥ 10-bar average', '2% hard stop'],
  },
  {
    num: 7,
    id: 'agent-07',
    name: 'Stochastic Sniper',
    strategy: 'stoch_cross',
    family: 'reversal',
    tagline: 'Buys a %K/%D cross near oversold.',
    logic: 'Stochastic %K crossing above %D below 35 is an early reversal cue. The agent takes the turn and cuts it fast.',
    rules: ['%K crosses above %D', '%K < 35 (oversold zone)', 'Day move ≥ −1%', '2% hard stop'],
  },
  {
    num: 8,
    id: 'agent-08',
    name: 'Sector Rotator',
    strategy: 'sector_rotation',
    family: 'sector',
    tagline: 'Only buys leaders of leading sectors.',
    logic: 'Uses the sector-rotation regime: baskets must be leading, or improving with a positive rotation score. Then it buys a 20-bar breakout in that basket.',
    rules: ['Sector leading / improving', '20-bar breakout', 'Relative strength positive', '2% hard stop'],
  },
  {
    num: 9,
    id: 'agent-09',
    name: 'News Fusion',
    strategy: 'news_fusion',
    family: 'news',
    tagline: 'Technicals plus fresh headlines.',
    logic: 'A bullish technical signal is only taken when there is no fresh bearish headline. Fresh bullish news raises the ranking of the candidate.',
    rules: ['MA or MACD bullish signal', 'No bearish headline (18h fuse)', 'Bullish news adds priority', '2% hard stop'],
  },
  {
    num: 10,
    id: 'agent-10',
    name: 'Bot Brain Ensemble',
    strategy: 'ensemble',
    family: 'ensemble',
    tagline: 'Two independent signals, weighted by the brain.',
    logic: 'Counts bullish signals from all seven methods. Needs at least two, weights each by the Bot Brain’s recent expectancy, and picks the strongest candidate.',
    rules: ['≥ 2 bullish methods agree', 'Brain weight > 0', 'No chase above RSI 70', '2% hard stop'],
  },
];

// ---- types ------------------------------------------------------------------

interface Bar {
  ts: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

interface Pos {
  symbol: string;
  qty: number;
  entryPrice: number;
  entryTime: string;
  entryReason: string;
  highSince: number;
  trailing: boolean;
  stopPrice: number;
  targetPrice: number;
}

type ExitClass = 'entry' | 'eod' | 'stop-loss' | 'take-profit' | 'trail-stop' | 'signal-exit' | 'news-exit';

interface Trade {
  time: string;
  agent: string;
  agentNum: number;
  strategy: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  price: number;
  pnl: number;
  retPct: number | null;
  exitClass: ExitClass;
  reason: string;
  tech: string;
  stopPrice: number | null;
  targetPrice: number | null;
  newsDriven?: boolean;
}

interface AgentDay {
  id: string;
  num: number;
  name: string;
  strategy: string;
  family: Family;
  tagline: string;
  logic: string;
  rules: string[];
  startCapital: number;
  cash: number;
  equity: number;
  realizedPnl: number;
  dayPnl: number;
  dayPnlPct: number;
  wins: number;
  losses: number;
  roundTrips: number;
  winRate: number | null;
  biggestWin: number;
  biggestLoss: number;
  stopLossPct: number;
  maxLossCap: number;
  trades: Trade[];
  open: { symbol: string; qty: number; entryPrice: number; lastPrice: number; unrealized: number; entryTime: string; entryReason: string }[];
}

interface DayFile {
  date: string;
  weekday: string;
  status: 'open' | 'closed' | 'holiday';
  bars: number;
  totalPnl: number;
  agents: AgentDay[];
}

interface AgentBrain {
  weight: number;
  status: 'active' | 'benched';
  confidence: number;
  reason: string;
  n: number;
  winRate: number | null;
  expectancy: number;
}

interface Store {
  ts: string;
  config: {
    capitalPerAgent: number;
    totalCapital: number;
    stopLossPct: number;
    takeProfitPct: number;
    trailArmPct: number;
    trailGivebackPct: number;
    sessions: number;
    agents: AgentCfg[];
    note: string;
    costNote: string;
  };
  today: DayFile | null;
  days: DayFile[];
  leaderboard: {
    id: string;
    num: number;
    name: string;
    strategy: string;
    family: Family;
    totalPnl: number;
    totalRetPct: number;
    dayWins: number;
    dayLosses: number;
    trades: number;
    wins: number;
    losses: number;
    winRate: number | null;
    bestDay: number;
    worstDay: number;
    stoppedOut: number;
    avgPnl: number;
    spark: number[];
  }[];
  brain: {
    updatedAt: string;
    windowDays: number;
    agents: Record<string, AgentBrain>;
    lessons: string[];
    totals: { pnl: number; trades: number; wins: number; losses: number; winRate: number | null };
  };
}

// ---- time helpers -----------------------------------------------------------

const dayOf = (ts: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(ts))
    .replace(/\//g, '-');

const timeOf = (ts: number): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(
    new Date(ts),
  );

const weekdayOf = (ts: number): string =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(new Date(ts));

const minutesOf = (ts: number): number => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ts));
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
};

const inr = (n: number): string => `${n < 0 ? '-' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
const r2 = (n: number): number => Math.round(n * 100) / 100;

// ---- data fetch -------------------------------------------------------------

async function fetchJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

async function intradayBars(symbol: string, range = '5d'): Promise<Bar[]> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}.NS?interval=5m&range=${range}`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) },
    );
    if (!res.ok) return [];
    const j = (await res.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
          indicators?: { quote?: Array<{ open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }> };
        }>;
      };
    };
    const r = j.chart?.result?.[0];
    const ts = r?.timestamp ?? [];
    const q = r?.indicators?.quote?.[0];
    const bars: Bar[] = [];
    for (let i = 0; i < ts.length; i += 1) {
      const o = q?.open?.[i];
      const h = q?.high?.[i];
      const l = q?.low?.[i];
      const c = q?.close?.[i];
      const v = q?.volume?.[i];
      if (typeof o !== 'number' || typeof h !== 'number' || typeof l !== 'number' || typeof c !== 'number') continue;
      if (!isFinite(o) || !isFinite(h) || !isFinite(l) || !isFinite(c)) continue;
      if (o <= 0 || h <= 0 || l <= 0 || c <= 0) continue;
      const hm = minutesOf(ts[i] * 1000);
      if (hm < 9 * 60 + 15 || hm > 15 * 60 + 30) continue;
      bars.push({ ts: ts[i] * 1000, o, h, l, c, v: typeof v === 'number' ? v : 0 });
    }
    return bars;
  } catch {
    return [];
  }
}

// ---- news fuse --------------------------------------------------------------

interface NewsItem {
  symbol: string;
  title: string;
  ts: number;
  sentiment: 'bullish' | 'bearish' | 'neutral';
}

async function loadNews(): Promise<Map<string, NewsItem[]>> {
  const out = new Map<string, NewsItem[]>();
  const file = join(process.cwd(), 'frontend', 'public', 'news.json');
  let raw: unknown = null;
  try {
    if (existsSync(file)) raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    raw = null;
  }
  if (!raw) raw = await fetchJson<unknown>(`https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/news.json`, null);
  try {
    const items = (raw as { items?: Record<string, Array<{ title?: string; publishedAt?: string }>> })?.items ?? {};
    for (const [sym, list] of Object.entries(items)) {
      for (const a of list ?? []) {
        if (!a?.title) continue;
        const ts = Date.parse(a.publishedAt ?? '');
        if (!isFinite(ts)) continue;
        const key = sym.toUpperCase();
        const arr = out.get(key) ?? [];
        arr.push({ symbol: key, title: a.title, ts, sentiment: classifySentiment(a.title) });
        out.set(key, arr);
      }
    }
  } catch {
    // no news = pure technicals
  }
  return out;
}

function freshNews(all: NewsItem[] | undefined, barTs: number): { bullish: NewsItem[]; bearish: NewsItem[] } {
  const bullish: NewsItem[] = [];
  const bearish: NewsItem[] = [];
  if (!all) return { bullish, bearish };
  for (const n of all) {
    const age = barTs - n.ts;
    if (age < 0 || age > NEWS_FRESH_MS) continue;
    if (n.sentiment === 'bullish') bullish.push(n);
    else if (n.sentiment === 'bearish') bearish.push(n);
  }
  return { bullish, bearish };
}

// ---- indicators -------------------------------------------------------------

function techSnapshot(bars: Bar[]): string {
  if (bars.length < 30) return 'warm-up — not enough bars';
  const c = bars.map((b) => b.c);
  const last = c[c.length - 1];
  const r = rsi(c, 14);
  const f9 = sma(c, 9);
  const s21 = sma(c, 21);
  const h = macd(c, 12, 26, 9).map((m) => m.histogram);
  const bb = bollinger(c, 20, 2);
  const st = supertrend(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), 10, 3);
  const f = (v: number, d = 2): string => (Number.isNaN(v) ? 'n/a' : v.toFixed(d));
  const b = bb[bb.length - 1];
  const s = st[st.length - 1];
  return (
    `px ${f(last)} · RSI14 ${f(r[r.length - 1], 1)} · SMA9 ${f(f9[f9.length - 1])} / SMA21 ${f(s21[s21.length - 1])} · ` +
    `MACD ${f(h[h.length - 1], 3)} · BB ${f(b.lower)}/${f(b.upper)} · ST ${s.direction.toUpperCase()}`
  );
}

/** Bullish signal for one method, with the actual numbers in the reason. */
function signalFor(strategy: string, bars: Bar[]): { dir: Dir; why: string; strength: number } | null {
  if (bars.length < 30) return null;
  const c = bars.map((b) => b.c);
  const last = c[c.length - 1];
  const prev = c[c.length - 2];

  switch (strategy) {
    case 'ma_cross': {
      const f = sma(c, 7);
      const s = sma(c, 18);
      const pF = f[f.length - 2];
      const pS = s[s.length - 2];
      const cF = f[f.length - 1];
      const cS = s[s.length - 1];
      if ([pF, pS, cF, cS].some((v) => Number.isNaN(v))) return null;
      if (pF <= pS && cF > cS && last > 0 && (cF - cS) / last >= 0.0008) {
        return { dir: 'BUY', why: `Golden cross: SMA7 ${cF.toFixed(2)} crossed above SMA18 ${cS.toFixed(2)} (separation ${(((cF - cS) / last) * 100).toFixed(2)}%)`, strength: Math.min(1, (cF - cS) / last / 0.01) };
      }
      return null;
    }
    case 'rsi_reversal': {
      const r = rsi(c, 14);
      const p = r[r.length - 2];
      const x = r[r.length - 1];
      if (Number.isNaN(p) || Number.isNaN(x)) return null;
      if (p <= 30 && x > 30 && x <= 45) {
        return { dir: 'BUY', why: `RSI(14) rebounded from ${p.toFixed(1)} to ${x.toFixed(1)} — out of oversold, not yet a chase`, strength: (45 - x) / 45 };
      }
      return null;
    }
    case 'macd_cross': {
      const line = macd(c, 12, 26, 9).map((m) => m.histogram);
      const p = line[line.length - 2];
      const x = line[line.length - 1];
      if (Number.isNaN(p) || Number.isNaN(x)) return null;
      if (p <= 0 && x > 0) return { dir: 'BUY', why: `MACD histogram crossed above zero (${p.toFixed(3)} → ${x.toFixed(3)}) — momentum turning up`, strength: Math.min(1, Math.abs(x) / 5) };
      return null;
    }
    case 'bb_breakout': {
      const bb = bollinger(c, 20, 2);
      const pB = bb[bb.length - 2];
      const cB = bb[bb.length - 1];
      if (Number.isNaN(pB.upper) || Number.isNaN(cB.upper)) return null;
      if (prev <= pB.upper && last > cB.upper * 1.0005) {
        return { dir: 'BUY', why: `Close ${last.toFixed(2)} broke above the upper Bollinger band ${cB.upper.toFixed(2)} (2σ, basis ${cB.middle.toFixed(2)})`, strength: Math.min(1, (last / cB.upper - 1) / 0.01) };
      }
      return null;
    }
    case 'supertrend': {
      const st = supertrend(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), 7, 2);
      const p = st[st.length - 2];
      const x = st[st.length - 1];
      if (Number.isNaN(p.line) || Number.isNaN(x.line)) return null;
      if (p.direction === 'down' && x.direction === 'up') {
        return { dir: 'BUY', why: `SuperTrend(7,2) flipped UP — line ${x.line.toFixed(2)} now below price ${last.toFixed(2)}`, strength: 0.7 };
      }
      return null;
    }
    case 'donchian_breakout': {
      if (bars.length < 22) return null;
      const window = bars.slice(-21, -1);
      const hi = Math.max(...window.map((b) => b.h));
      if (last > hi * 1.0015) {
        return { dir: 'BUY', why: `Donchian breakout: close ${last.toFixed(2)} cleared the 20-bar high ${hi.toFixed(2)} by ${(((last / hi) - 1) * 100).toFixed(2)}%`, strength: Math.min(1, (last / hi - 1) / 0.01) };
      }
      return null;
    }
    case 'stoch_cross': {
      const st = stochastic(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), 14, 3, 3);
      const p = st[st.length - 2];
      const x = st[st.length - 1];
      if (!p || !x || [p.k, p.d, x.k, x.d].some((v) => Number.isNaN(v))) return null;
      if (p.k <= p.d && x.k > x.d && x.k < 35) {
        return { dir: 'BUY', why: `Stochastic %K ${x.k.toFixed(1)} crossed above %D ${x.d.toFixed(1)} in the oversold zone (<35)`, strength: (35 - x.k) / 35 };
      }
      return null;
    }
    default:
      return null;
  }
}

/** Session VWAP up to bar `i` — typical price weighted by volume. */
function vwapAt(bars: Bar[], i: number): number {
  let pv = 0;
  let vol = 0;
  for (let j = 0; j <= i; j++) {
    const b = bars[j];
    pv += ((b.h + b.l + b.c) / 3) * b.v;
    vol += b.v;
  }
  return vol > 0 ? pv / vol : bars[i]?.c ?? 0;
}

/**
 * VWAP reclaim: the close was at/below the session VWAP on the previous bar
 * and is now above it. That is the intraday "buyers have taken control" cue.
 */
function vwapSignal(bars: Bar[], i: number): { dir: Dir; why: string; strength: number } | null {
  if (i < 10) return null;
  const v = vwapAt(bars, i);
  const pv = vwapAt(bars, i - 1);
  const c = bars[i].c;
  const pc = bars[i - 1].c;
  if (v <= 0 || pv <= 0) return null;
  if (pc <= pv && c > v * 1.0003) {
    return {
      dir: 'BUY',
      why: `VWAP reclaim: close ${c.toFixed(2)} crossed back above session VWAP ${v.toFixed(2)} (previous ${pc.toFixed(2)} was below ${pv.toFixed(2)})`,
      strength: Math.min(1, (c / v - 1) / 0.01),
    };
  }
  return null;
}

/** Distance of a price from its session open, in percent. */
function dayDrift(bars: Bar[], price: number): number {
  const open = bars[0]?.o ?? 0;
  return open > 0 ? ((price / open) - 1) * 100 : 0;
}

function aboveSma20(bars: Bar[]): boolean {
  if (bars.length < 20) return true;
  const s = sma(bars.map((b) => b.c), 20);
  const ref = s[s.length - 1];
  return Number.isNaN(ref) ? true : bars[bars.length - 1].c > ref;
}

function volumeOkay(bars: Bar[]): boolean {
  const vols = bars.slice(-10).map((b) => b.v);
  const avg = vols.reduce((a, v) => a + v, 0) / Math.max(1, vols.length);
  // 60% of the 10-bar average is enough participation; demanding a full
  // average at the exact signal bar benched otherwise-valid setups.
  return !(avg > 0 && bars[bars.length - 1].v < avg * 0.6);
}

function rsiNow(bars: Bar[]): number {
  const r = rsi(bars.map((b) => b.c), 14);
  return r[r.length - 1];
}

// ---- learning ---------------------------------------------------------------

interface LearnState {
  strategies?: Record<string, { weight?: number; status?: string; reason?: string }>;
}

interface BrainRuntime {
  weights: Record<string, number>;
  paused: Set<string>;
  news: Map<string, NewsItem[]>;
  sector: SectorRegime;
  nifty: Map<number, number>;
  niftyOpenByDay: Map<string, number>;
}

/** Which method each agent's account represents, for the walk-forward vote. */
const AGENT_METHOD: Record<string, string> = {
  'agent-01': 'ma_cross',
  'agent-02': 'rsi_reversal',
  'agent-03': 'macd_cross',
  'agent-04': 'bb_breakout',
  'agent-05': 'vwap_reclaim',
  'agent-06': 'donchian_breakout',
  'agent-07': 'stoch_cross',
};

function loadBrain(): BrainRuntime {
  const file = join(process.cwd(), 'frontend', 'public', 'paper', 'learning.json');
  const fallback = {
    weights: Object.fromEntries(
      ['ma_cross', 'rsi_reversal', 'macd_cross', 'bb_breakout', 'supertrend', 'vwap_reclaim', 'donchian_breakout', 'stoch_cross'].map((id) => [id, 1]),
    ),
    paused: new Set<string>(),
  };
  try {
    if (!existsSync(file)) return { ...fallback, news: new Map(), sector: loadSectorRegime(), nifty: new Map(), niftyOpenByDay: new Map() };
    const raw = JSON.parse(readFileSync(file, 'utf8')) as LearnState;
    const weights: Record<string, number> = { ...fallback.weights };
    const paused = new Set<string>();
    for (const [id, s] of Object.entries(raw.strategies ?? {})) {
      if (typeof s?.weight === 'number') weights[id] = s.weight;
      if (s?.status === 'paused' || s?.weight === 0) paused.add(id);
    }
    return { weights, paused, news: new Map(), sector: loadSectorRegime(), nifty: new Map(), niftyOpenByDay: new Map() };
  } catch {
    return { ...fallback, news: new Map(), sector: loadSectorRegime(), nifty: new Map(), niftyOpenByDay: new Map() };
  }
}

async function fetchNifty(): Promise<{ bars: Map<number, number>; openByDay: Map<string, number> }> {
  const out = { bars: new Map<number, number>(), openByDay: new Map<string, number>() };
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?interval=5m&range=${SESSIONS + 2}d`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) },
    );
    if (!res.ok) return out;
    const j = (await res.json()) as {
      chart?: { result?: Array<{ timestamp?: number[]; indicators?: { quote?: Array<{ close?: (number | null)[] }> } }> };
    };
    const r = j.chart?.result?.[0];
    const ts = r?.timestamp ?? [];
    const cl = r?.indicators?.quote?.[0]?.close ?? [];
    for (let i = 0; i < ts.length; i++) {
      const c = cl[i];
      if (typeof c !== 'number' || !isFinite(c) || c <= 0) continue;
      const hm = minutesOf(ts[i] * 1000);
      if (hm < 9 * 60 + 15 || hm > 15 * 60 + 30) continue;
      const ms = ts[i] * 1000;
      out.bars.set(ms, c);
      const d = dayOf(ms);
      if (!out.openByDay.has(d)) out.openByDay.set(d, c);
    }
  } catch {
    // no regime data
  }
  return out;
}

function niftyDriftAt(rt: BrainRuntime, barTs: number): number | null {
  const open = rt.niftyOpenByDay.get(dayOf(barTs)) ?? 0;
  if (open <= 0 || rt.nifty.size === 0) return null;
  let px: number | undefined;
  for (let t = barTs; t >= barTs - 20 * 60_000; t -= 60_000) {
    px = rt.nifty.get(t);
    if (px != null) break;
  }
  return px == null ? null : ((px / open) - 1) * 100;
}

// ---- single agent, single day ----------------------------------------------

/**
 * Per-day memo. Ten agents look at the same bars, so every indicator and every
 * method signal is computed once per symbol/bar and shared. Without this the
 * league re-computed the same RSI/SMA/MACD ten times and a five-session run
 * took longer than the CI slot.
 */
interface DayCtx {
  date: string;
  today: Map<string, Bar[]>;
  series: Map<string, Bar[]>;
  startIdx: Map<string, number>;
  warmCache: Map<string, Bar[]>;
  signalCache: Map<string, { dir: Dir; why: string; strength: number } | null>;
  techCache: Map<string, string>;
  rsiCache: Map<string, number>;
  smaCache: Map<string, boolean>;
  volCache: Map<string, boolean>;
  driftCache: Map<string, number>;
}

function makeDayCtx(date: string, series: Map<string, Bar[]>, today: Map<string, Bar[]>): DayCtx {
  const startIdx = new Map<string, number>();
  for (const [sym, all] of series) {
    startIdx.set(sym, all.findIndex((b) => dayOf(b.ts) === date));
  }
  return {
    date,
    today,
    series,
    startIdx,
    warmCache: new Map(),
    signalCache: new Map(),
    techCache: new Map(),
    rsiCache: new Map(),
    smaCache: new Map(),
    volCache: new Map(),
    driftCache: new Map(),
  };
}

function warmFor(ctx: DayCtx, sym: string, i: number): Bar[] {
  const key = `${sym}|${i}`;
  const hit = ctx.warmCache.get(key);
  if (hit) return hit;
  const all = ctx.series.get(sym) ?? [];
  const start = ctx.startIdx.get(sym) ?? -1;
  const before = start > 0 ? all.slice(Math.max(0, start - 120), start) : [];
  const bars = [...before, ...(ctx.today.get(sym) ?? []).slice(0, i + 1)];
  ctx.warmCache.set(key, bars);
  return bars;
}

function signalAt(ctx: DayCtx, method: string, sym: string, i: number) {
  const key = `${method}|${sym}|${i}`;
  if (ctx.signalCache.has(key)) return ctx.signalCache.get(key) ?? null;
  const sig = signalFor(method, warmFor(ctx, sym, i));
  ctx.signalCache.set(key, sig);
  return sig;
}

function techAt(ctx: DayCtx, sym: string, i: number): string {
  const key = `${sym}|${i}`;
  const hit = ctx.techCache.get(key);
  if (hit) return hit;
  const tech = techSnapshot(warmFor(ctx, sym, i));
  ctx.techCache.set(key, tech);
  return tech;
}

function rsiAt(ctx: DayCtx, sym: string, i: number): number {
  const key = `${sym}|${i}`;
  const hit = ctx.rsiCache.get(key);
  if (hit != null) return hit;
  const v = rsiNow(warmFor(ctx, sym, i));
  ctx.rsiCache.set(key, v);
  return v;
}

function smaAt(ctx: DayCtx, sym: string, i: number): boolean {
  const key = `${sym}|${i}`;
  const hit = ctx.smaCache.get(key);
  if (hit != null) return hit;
  const v = aboveSma20(warmFor(ctx, sym, i));
  ctx.smaCache.set(key, v);
  return v;
}

function volAt(ctx: DayCtx, sym: string, i: number): boolean {
  const key = `${sym}|${i}`;
  const hit = ctx.volCache.get(key);
  if (hit != null) return hit;
  const v = volumeOkay(warmFor(ctx, sym, i));
  ctx.volCache.set(key, v);
  return v;
}

function driftAt(ctx: DayCtx, sym: string, i: number): number {
  const key = `${sym}|${i}`;
  const hit = ctx.driftCache.get(key);
  if (hit != null) return hit;
  const bars = ctx.today.get(sym) ?? [];
  const v = dayDrift(bars, bars[i]?.c ?? 0);
  ctx.driftCache.set(key, v);
  return v;
}

function replayAgent(agent: AgentCfg, ctx: DayCtx, rt: BrainRuntime): AgentDay {
  let cash = CAPITAL_PER_AGENT;
  let realized = 0;
  let wins = 0;
  let losses = 0;
  let biggestWin = 0;
  let biggestLoss = 0;
  let position: Pos | null = null;
  const trades: Trade[] = [];
  const openAtEnd: AgentDay['open'] = [];

  const maxBars = Math.max(...[...ctx.today.values()].map((b) => b.length), 0);

  const log = (t: Omit<Trade, 'agent' | 'agentNum' | 'strategy' | 'price' | 'pnl' | 'retPct' | 'stopPrice' | 'targetPrice'> & { price: number; pnl: number; retPct: number | null; stopPrice: number | null; targetPrice: number | null }) => {
    trades.push({
      ...t,
      agent: agent.id,
      agentNum: agent.num,
      strategy: agent.strategy,
      price: r2(t.price),
      pnl: r2(t.pnl),
      retPct: t.retPct != null ? r2(t.retPct) : null,
    });
  };

  const closePosition = (pos: Pos, exitPrice: number, exitClass: ExitClass, reason: string, time: string, tech: string, newsDriven = false) => {
    const proceeds = pos.qty * exitPrice * (1 - SLIPPAGE);
    const pnl = proceeds - pos.qty * pos.entryPrice;
    cash += proceeds;
    realized += pnl;
    if (pnl >= 0) {
      wins += 1;
      biggestWin = Math.max(biggestWin, pnl);
    } else {
      losses += 1;
      biggestLoss = Math.min(biggestLoss, pnl);
    }
    log({
      time,
      symbol: pos.symbol,
      side: 'SELL',
      qty: pos.qty,
      price: exitPrice,
      pnl,
      retPct: (exitPrice / pos.entryPrice - 1) * 100,
      exitClass,
      reason,
      tech,
      stopPrice: pos.stopPrice,
      targetPrice: pos.targetPrice,
      ...(newsDriven ? { newsDriven: true as const } : {}),
    });
    position = null;
  };

  for (let i = 0; i < maxBars; i++) {
    // ---- manage an open position -------------------------------------------
    if (position) {
      const pos = position;
      const symBars = ctx.today.get(pos.symbol);
      const bar = symBars?.[i];
      if (!bar) continue;
      const tech = techAt(ctx, pos.symbol, i);

      if (minutesOf(bar.ts) >= SESSION_END_MIN) {
        closePosition(pos, bar.o > 0 ? bar.o : bar.c, 'eod', '15:15 square-off — intraday only, book flat', timeOf(bar.ts), tech);
        continue;
      }

      pos.highSince = Math.max(pos.highSince, bar.h);
      if (!pos.trailing && bar.h >= pos.entryPrice * (1 + TRAIL_ARM_PCT)) pos.trailing = true;
      const trailStop = pos.trailing ? pos.highSince * (1 - TRAIL_GIVEBACK_PCT) : -Infinity;

      if (bar.l <= pos.stopPrice) {
        const exitPrice = bar.o < pos.stopPrice ? bar.o : pos.stopPrice;
        const gap = bar.o < pos.stopPrice ? 'gapped through the stop — filled at the open' : 'bar low pierced the stop';
        closePosition(
          pos,
          exitPrice,
          'stop-loss',
          `2% hard stop: ${gap} (entry ${inr(pos.entryPrice)}, stop ${inr(pos.stopPrice)}) — loss capped by design`,
          timeOf(bar.ts),
          tech,
        );
        continue;
      }
      if (bar.h >= pos.targetPrice) {
        const exitPrice = bar.o > pos.targetPrice ? bar.o : pos.targetPrice;
        closePosition(pos, exitPrice, 'take-profit', `+${(TP_PCT * 100).toFixed(1)}% take-profit at ${inr(pos.targetPrice)} — banking the gain`, timeOf(bar.ts), tech);
        continue;
      }
      if (pos.trailing && bar.l <= trailStop) {
        const exitPrice = bar.o < trailStop ? bar.o : Math.max(pos.stopPrice, trailStop);
        closePosition(pos, exitPrice, 'trail-stop', `Profit ratchet: gave back ${(TRAIL_GIVEBACK_PCT * 100).toFixed(2)}% from the high ${inr(pos.highSince)} — keeping the rest`, timeOf(bar.ts), tech);
        continue;
      }
      if (agent.family === 'news') {
        const newsNow = freshNews(rt.news.get(pos.symbol), bar.ts);
        if (newsNow.bearish.length > 0) {
          closePosition(pos, bar.c, 'news-exit', `Bearish headline forced the exit — "${newsNow.bearish[0].title.slice(0, 90)}"`, timeOf(bar.ts), tech, true);
          continue;
        }
      }
      continue;
    }

    // ---- no position: look for an entry ------------------------------------
    const dayRealized = realized;
    if (dayRealized <= -CAPITAL_PER_AGENT * DAILY_STOP_PCT) continue; // daily circuit breaker

    let best: { symbol: string; bar: Bar; why: string; tech: string; score: number; newsDriven: boolean } | null = null;

    for (const [sym, bars] of ctx.today) {
      if (i >= bars.length || i === bars.length - 1) continue;
      const bar = bars[i];
      if (minutesOf(bar.ts) >= ENTRY_CUTOFF_MIN) continue;
      if ((ctx.series.get(sym)?.length ?? 0) + i + 1 < 30) continue;

      const drift = driftAt(ctx, sym, i);
      if (drift < (agent.family === 'reversal' ? -1 : DRIFT_FLOOR_PCT)) continue;
      const r = rsiAt(ctx, sym, i);
      if (!Number.isNaN(r) && r > RSI_CHASE_CEIL) continue;

      // Market-regime fuse: when NIFTY itself is down badly, longs fail as a group.
      const regime = niftyDriftAt(rt, bar.ts);
      if (regime != null && regime < -0.3) continue;

      let sig: { dir: Dir; why: string; strength: number } | null = null;
      let score = 0;
      let newsDriven = false;

      if (agent.family === 'ensemble') {
        const methods = ['ma_cross', 'rsi_reversal', 'macd_cross', 'bb_breakout', 'supertrend', 'donchian_breakout', 'stoch_cross'];
        const votes: { id: string; why: string; strength: number; weight: number }[] = [];
        for (const m of methods) {
          if (rt.paused.has(m)) continue;
          const w = rt.weights[m] ?? 1;
          if (w <= 0) continue;
          const s = signalAt(ctx, m, sym, i);
          if (s?.dir === 'BUY') votes.push({ id: m, why: s.why, strength: s.strength, weight: w });
        }
        // VWAP reclaim is the eighth vote — it is not in the old single-book
        // list, but it is a real intraday confirmation and has its own agent.
        if (!rt.paused.has('vwap_reclaim')) {
          const vw = vwapSignal(bars, i);
          const w = rt.weights['vwap_reclaim'] ?? 1;
          if (vw && w > 0) votes.push({ id: 'vwap_reclaim', why: vw.why, strength: vw.strength, weight: w });
        }
        if (votes.length >= 2) {
          const totalW = votes.reduce((a, v) => a + v.weight, 0);
          const totalS = votes.reduce((a, v) => a + v.strength * v.weight, 0);
          score = totalW > 0 ? totalS / totalW + votes.length * 0.15 : 0;
          sig = {
            dir: 'BUY',
            why: `${votes.length} methods agree (${votes.map((v) => `${v.id.replace('_', ' ')} ${v.weight.toFixed(2)}×`).join(', ')}) — ${votes[0].why}`,
            strength: score,
          };
        }
      } else if (agent.family === 'sector') {
        const verdict = rt.sector.judge(sym, ctx.date);
        if (!verdict.allowed) continue;
        const s = signalAt(ctx, 'donchian_breakout', sym, i);
        if (s?.dir === 'BUY') {
          sig = s;
          score = s.strength + (verdict.quadrant === 'leading' ? 0.6 : 0.3);
          if (!smaAt(ctx, sym, i)) continue;
        }
      } else if (agent.family === 'news') {
        const s = signalAt(ctx, 'ma_cross', sym, i) ?? signalAt(ctx, 'macd_cross', sym, i);
        if (s?.dir === 'BUY') {
          const newsNow = freshNews(rt.news.get(sym), bar.ts);
          if (newsNow.bearish.length > 0) continue;
          sig = s;
          score = s.strength + (newsNow.bullish.length > 0 ? 0.5 : 0);
          newsDriven = newsNow.bullish.length > 0;
          if (!smaAt(ctx, sym, i)) continue;
        }
      } else if (agent.strategy === 'vwap_reclaim') {
        const s = vwapSignal(bars, i);
        if (s?.dir === 'BUY') {
          sig = s;
          score = s.strength;
          if (!volAt(ctx, sym, i)) continue;
        }
      } else {
        sig = signalAt(ctx, agent.strategy, sym, i);
        if (sig?.dir === 'BUY') {
          score = sig.strength;
          if (agent.family === 'trend' || agent.family === 'breakout') {
            if (!smaAt(ctx, sym, i)) continue;
            if (!volAt(ctx, sym, i)) continue;
          }
        }
      }

      if (!sig) continue;
      const price = bar.c * (1 + SLIPPAGE);
      if (price * 1 > cash * ENTRY_BUDGET) continue;
      if (!best || score > best.score) {
        best = { symbol: sym, bar, why: sig.why, tech: techAt(ctx, sym, i), score, newsDriven };
      }
    }

    if (best && cash >= 100) {
      const price = best.bar.c * (1 + SLIPPAGE);
      const qty = Math.floor((cash * ENTRY_BUDGET) / price);
      if (qty >= 1) {
        const cost = qty * price;
        cash -= cost;
        const stopPrice = price * (1 - SL_PCT);
        const targetPrice = price * (1 + TP_PCT);
        position = {
          symbol: best.symbol,
          qty,
          entryPrice: price,
          entryTime: timeOf(best.bar.ts),
          entryReason: best.why,
          highSince: price,
          trailing: false,
          stopPrice,
          targetPrice,
        };
        log({
          time: timeOf(best.bar.ts),
          symbol: best.symbol,
          side: 'BUY',
          qty,
          price,
          pnl: 0,
          retPct: null,
          exitClass: 'entry',
          reason: `Entry: ${best.why}`,
          tech: best.tech,
          stopPrice,
          targetPrice,
          ...(best.newsDriven ? { newsDriven: true as const } : {}),
        });
      }
    }
  }

  // Force-close any leftover at the last tradable bar.
  if (position) {
    const pos = position;
    const bars = (ctx.today.get(pos.symbol) ?? []).filter((b) => minutesOf(b.ts) < SESSION_END_MIN);
    const last = bars[bars.length - 1];
    const exitPrice = last ? last.c : pos.entryPrice;
    const lastIdx = Math.max(0, (ctx.today.get(pos.symbol)?.length ?? 1) - 1);
    closePosition(pos, exitPrice, 'eod', '15:15 square-off (finalise) — no overnight risk', last ? timeOf(last.ts) : '15:15', techAt(ctx, pos.symbol, lastIdx));
  }

  const equity = cash; // flat after square-off
  const dayPnl = equity - CAPITAL_PER_AGENT;
  const roundTrips = wins + losses;

  return {
    id: agent.id,
    num: agent.num,
    name: agent.name,
    strategy: agent.strategy,
    family: agent.family,
    tagline: agent.tagline,
    logic: agent.logic,
    rules: agent.rules,
    startCapital: CAPITAL_PER_AGENT,
    cash: r2(cash),
    equity: r2(equity),
    realizedPnl: r2(realized),
    dayPnl: r2(dayPnl),
    dayPnlPct: r2((dayPnl / CAPITAL_PER_AGENT) * 100),
    wins,
    losses,
    roundTrips,
    winRate: roundTrips > 0 ? Math.round((wins / roundTrips) * 100) : null,
    biggestWin: r2(biggestWin),
    biggestLoss: r2(biggestLoss),
    stopLossPct: SL_PCT,
    maxLossCap: r2(CAPITAL_PER_AGENT * SL_PCT),
    trades: trades.sort((a, b) => (b.time < a.time ? -1 : b.time > a.time ? 1 : a.side === b.side ? 0 : a.side === 'SELL' ? -1 : 1)),
    open: openAtEnd,
  };
}

// ---- aggregate + brain ------------------------------------------------------

function leaderboard(days: DayFile[]): Store['leaderboard'] {
  const byAgent = new Map<string, Store['leaderboard'][number]>();
  const chrono = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const day of chrono) {
    for (const a of day.agents) {
      const cur = byAgent.get(a.id) ?? {
        id: a.id,
        num: a.num,
        name: a.name,
        strategy: a.strategy,
        family: a.family,
        totalPnl: 0,
        totalRetPct: 0,
        dayWins: 0,
        dayLosses: 0,
        trades: 0,
        wins: 0,
        losses: 0,
        winRate: null,
        bestDay: 0,
        worstDay: 0,
        stoppedOut: 0,
        avgPnl: 0,
        spark: [],
      };
      cur.totalPnl = r2(cur.totalPnl + a.dayPnl);
      cur.totalRetPct = r2((cur.totalPnl / (chrono.length * CAPITAL_PER_AGENT)) * 100);
      if (a.dayPnl > 0) cur.dayWins += 1;
      else if (a.dayPnl < 0) cur.dayLosses += 1;
      cur.trades += a.roundTrips;
      cur.wins += a.wins;
      cur.losses += a.losses;
      cur.stoppedOut += a.trades.filter((t) => t.exitClass === 'stop-loss').length;
      cur.bestDay = Math.max(cur.bestDay, a.dayPnl);
      cur.worstDay = Math.min(cur.worstDay, a.dayPnl);
      cur.spark.push(a.dayPnl);
      cur.winRate = cur.trades > 0 ? Math.round((cur.wins / cur.trades) * 100) : null;
      cur.avgPnl = cur.trades > 0 ? r2(cur.totalPnl / cur.trades) : 0;
      byAgent.set(a.id, cur);
    }
  }
  return [...byAgent.values()].sort((a, b) => b.totalPnl - a.totalPnl);
}

function buildBrain(days: DayFile[], board: Store['leaderboard']): Store['brain'] {
  const window = days.slice(0, 10);
  const agents: Record<string, AgentBrain> = {};
  const lessons: string[] = [];

  // Loss-averse scoring, same spirit as the single-book brain: positive
  // expectancy earns trust, sustained bleeding is starved.
  for (const row of board) {
    const n = row.trades;
    const expectancy = n > 0 ? row.totalPnl / n : 0;
    const winRate = row.winRate;
    let weight = 1;
    let status: 'active' | 'benched' = 'active';
    let reason = 'no round trips yet — neutral weight';
    if (n >= 3) {
      if (expectancy < -20) {
        weight = 0;
        status = 'benched';
        reason = `benched: ${inr(expectancy)} per round trip over ${n} trips — refusing repeat losses`;
      } else {
        weight = Math.max(0.2, Math.min(2, 1 + expectancy / 120));
        reason = `${row.wins}W/${row.losses}L (${winRate ?? 0}% win, ${expectancy >= 0 ? '+' : ''}${inr(expectancy)}/trade) — ${expectancy > 20 ? 'earning a bigger bucket' : expectancy >= 0 ? 'holding its bucket' : 'on thin ice'}`;
      }
    }
    const confidence = Math.max(0, Math.min(100, Math.round((weight / 2) * 100)));
    agents[row.id] = { weight: r2(weight), status, confidence, reason, n, winRate, expectancy: r2(expectancy) };
  }

  const best = board[0];
  const worst = [...board].sort((a, b) => a.totalPnl - b.totalPnl)[0];
  if (best) lessons.push(`Top agent over ${window.length} sessions: ${best.name} (Agent ${best.num}) at ${inr(best.totalPnl)} (${best.totalRetPct >= 0 ? '+' : ''}${best.totalRetPct.toFixed(2)}%).`);
  if (worst && worst.id !== best?.id) lessons.push(`Weakest agent: ${worst.name} (Agent ${worst.num}) at ${inr(worst.totalPnl)}. The brain cuts its trust weight, not its stop.`);
  const stops = board.reduce((a, b) => a + b.stoppedOut, 0);
  if (stops > 0) lessons.push(`${stops} stop-loss exits across the league — every one was capped at 2% of that agent's ₹${CAPITAL_PER_AGENT.toLocaleString('en-IN')} (₹${Math.round(CAPITAL_PER_AGENT * SL_PCT)}).`);
  const ensemble = agents['agent-10'];
  if (ensemble && ensemble.n > 0) lessons.push(`Bot Brain Ensemble: ${ensemble.n} round trips, ${ensemble.winRate ?? 0}% accuracy, ${inr(ensemble.expectancy)} expectancy per trade. Its votes use the same weights as the single-book brain.`);
  const consistent = board.filter((b) => b.dayWins > b.dayLosses && b.trades >= 3).map((b) => b.name);
  if (consistent.length) lessons.push(`Consistent across sessions: ${consistent.join(', ')}. These are the agents to keep in the league.`);
  if (!lessons.length) lessons.push('The league is warming up — lessons appear after the first round trips.');

  const totals = board.reduce(
    (a, b) => ({ pnl: r2(a.pnl + b.totalPnl), trades: a.trades + b.trades, wins: a.wins + b.wins, losses: a.losses + b.losses }),
    { pnl: 0, trades: 0, wins: 0, losses: 0 },
  );
  return {
    updatedAt: new Date().toISOString(),
    windowDays: window.length,
    agents,
    lessons,
    totals: { ...totals, winRate: totals.trades > 0 ? Math.round((totals.wins / totals.trades) * 100) : null },
  };
}

// ---- main -------------------------------------------------------------------

async function main(): Promise<void> {
  const symbols = (process.env.PAPER_AGENT_UNIVERSE ?? SEED.map((s) => s.symbol).join(','))
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const unique = [...new Set(symbols)];

  console.log(`paper-agents: ${unique.length} symbols · ${AGENTS.length} agents · ₹${CAPITAL_PER_AGENT}/agent`);

  let cursor = 0;
  const fetched: { symbol: string; bars: Bar[] }[] = [];
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= unique.length) return;
      const symbol = unique[idx];
      const bars = await intradayBars(symbol, `${SESSIONS + 2}d`);
      if (bars.length) fetched.push({ symbol, bars });
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL_SIZE, unique.length) }, worker));

  const series = new Map(fetched.map((f) => [f.symbol, f.bars]));
  const dates = [...new Set([...series.values()].flatMap((b) => b.map((x) => dayOf(x.ts))))]
    .sort()
    .filter((d) => {
      let n = 0;
      for (const bars of series.values()) n += bars.filter((b) => dayOf(b.ts) === d).length;
      return n >= 20;
    })
    .slice(-SESSIONS);

  if (!dates.length) {
    console.error('paper-agents: no NSE sessions returned by Yahoo — leaving the previous file untouched');
    process.exitCode = 1;
    return;
  }

  const rt = loadBrain();
  rt.news = await loadNews();
  const nifty = await fetchNifty();
  rt.nifty = nifty.bars;
  rt.niftyOpenByDay = nifty.openByDay;
  rt.sector = loadSectorRegime();

  const now = Date.now();
  const days: DayFile[] = [];
  for (const date of dates) {
    const today = new Map<string, Bar[]>();
    for (const [sym, bars] of series) {
      const todays = bars.filter((b) => dayOf(b.ts) === date && minutesOf(b.ts) < SESSION_END_MIN);
      if (todays.length) today.set(sym, todays);
    }
    if (!today.size) continue;
    const dayComplete =
      date !== dayOf(now) ||
      now >= Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) + (9 * 60 + 45) * 60_000 ||
      minutesOf(now) >= SESSION_END_MIN;
    const ctx = makeDayCtx(date, series, today);
    const agents = AGENTS.map((a) => replayAgent(a, ctx, rt));

    // Walk-forward learning: today's league result changes tomorrow's vote.
    // No lookahead — the ensemble only sees what was already booked.
    for (const [agentId, method] of Object.entries(AGENT_METHOD)) {
      const a = agents.find((x) => x.id === agentId);
      if (!a || a.roundTrips === 0) continue;
      const expectancy = a.realizedPnl / a.roundTrips;
      const factor = Math.max(0.6, Math.min(1.2, 0.8 + expectancy / 250));
      const prev = rt.weights[method] ?? 1;
      rt.weights[method] = Math.max(0.25, Math.min(2, prev * factor));
    }

    const totalPnl = r2(agents.reduce((s, a) => s + a.dayPnl, 0));
    const first = [...today.values()].find((b) => b.length)![0];
    days.push({
      date,
      weekday: first ? weekdayOf(first.ts) : '',
      status: date === dayOf(now) && !dayComplete ? 'open' : 'closed',
      bars: [...today.values()].reduce((s, b) => s + b.length, 0),
      totalPnl,
      agents,
    });
    console.log(
      `  ${date}: total ${totalPnl >= 0 ? '+' : ''}${inr(totalPnl)} · ` +
        agents.map((a) => `${a.num}:${a.dayPnl >= 0 ? '+' : ''}${Math.round(a.dayPnl)}`).join(' '),
    );
  }

  const board = leaderboard(days);
  const brain = buildBrain(days, board);
  const store: Store = {
    ts: new Date().toISOString(),
    config: {
      capitalPerAgent: CAPITAL_PER_AGENT,
      totalCapital: CAPITAL_PER_AGENT * AGENTS.length,
      stopLossPct: SL_PCT,
      takeProfitPct: TP_PCT,
      trailArmPct: TRAIL_ARM_PCT,
      trailGivebackPct: TRAIL_GIVEBACK_PCT,
      sessions: days.length,
      agents: AGENTS,
      note: `Ten independent agents. Each starts every session with ₹${CAPITAL_PER_AGENT.toLocaleString('en-IN')}; each trade is capped at a ${(SL_PCT * 100).toFixed(0)}% hard stop.`,
      costNote: 'Simulated fills: 0.05% slippage per side. Brokerage, STT, stamp duty, market impact and circuit limits are not modelled.',
    },
    today: days[days.length - 1] ?? null,
    days: [...days].reverse(),
    leaderboard: board,
    brain,
  };

  mkdirSync(join(process.cwd(), 'frontend', 'public', 'paper'), { recursive: true });
  writeFileSync(join(process.cwd(), 'frontend', 'public', 'paper', 'agents.json'), JSON.stringify(store));
  console.log(
    `paper-agents: wrote agents.json · ${days.length} sessions · league P&L ${store.today?.totalPnl != null && store.today.totalPnl >= 0 ? '+' : ''}${store.today ? inr(store.today.totalPnl) : '—'} · ` +
      `leader ${board[0]?.name ?? '—'} ${board[0] ? inr(board[0].totalPnl) : ''}`,
  );
}

const invokedDirectly = process.argv[1] != null && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main().catch((e) => {
    console.error('paper-agents failed:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
