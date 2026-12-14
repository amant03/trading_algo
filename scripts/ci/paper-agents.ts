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
const MAX_LEAGUE_NAMESAKE = 1; // one agent per symbol per day — duplicate exposure was the repeat mistake
const SYMBOL_LOSS_LIMIT = 1; // one losing exit on a name bans it for the rest of that day
const LOSS_COOLDOWN_MIN = 30; // no re-entry for 30 minutes after any realised loss
const RSI_CHASE_CEIL = 70; // never chase a crowded move
const ENTRY_BUDGET = 0.98; // leave a little cash for slippage
const NEWS_FRESH_MS = 18 * 60 * 60_000;
const SESSIONS = Number(process.env.PAPER_AGENT_SESSIONS ?? 5);
/** Leaderboard/brain always score the last SCORE_WINDOW sessions, even when the nightly replay/archive window (SESSIONS) is wider. */
const SCORE_WINDOW = 6;
/** Published history kept after each run. The replay window stays SESSIONS; older days are not thrown away. */
const HISTORY_KEEP = Number(process.env.PAPER_AGENT_HISTORY ?? 120);

/** Newest first. A fresh replay replaces the same date; older published days stay, capped at `keep`. */
export function retainHistory<T extends { date: string }>(previous: T[] | undefined, fresh: T[], keep: number): T[] {
  const byDate = new Map<string, T>();
  for (const day of previous ?? []) byDate.set(day.date, day);
  for (const day of fresh) byDate.set(day.date, day);
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, Math.max(0, keep));
}

/**
 * Pattern agents only trade in live runs (they read that morning's feed).
 * A later full replay flats them by design — without this carry-forward that
 * replay would erase live-produced pattern trades from the same date.
 * Keep the previously published pattern entry when it actually traded.
 */
export function carryPatternLiveResults(fresh: DayFile[], previous: DayFile[] | undefined): void {
  if (!previous?.length) return;
  const prevByDate = new Map(previous.map((d) => [d.date, d]));
  for (const day of fresh) {
    const prev = prevByDate.get(day.date);
    if (!prev) continue;
    day.agents = day.agents.map((a) => {
      if (a.family !== 'pattern') return a;
      const p = prev.agents.find((x) => x.id === a.id);
      return p && (p.roundTrips > 0 || p.patternStats) ? p : a;
    });
  }
}
const LIVE_ONLY = process.env.PAPER_AGENT_LIVE_ONLY === '1';
const SWEEP = !LIVE_ONLY && process.env.PAPER_AGENT_SWEEP === '1';
const POOL_SIZE = 8;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

const BRAIN_LOG_FILE = join(process.cwd(), 'frontend', 'public', 'paper', 'agent-brain.json');
const AGENTS_FILE = join(process.cwd(), 'frontend', 'public', 'paper', 'agents.json');
const PATTERN_FILE = join(process.cwd(), 'frontend', 'public', 'chart-patterns.json');
let patternFeedGeneratedAt: string | null = null;

type Family = 'trend' | 'reversal' | 'breakout' | 'sector' | 'news' | 'ensemble' | 'pattern';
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
  /** Tunable parameters. The nightly sweep may promote a better set. */
  params?: Record<string, number>;
  /** Learned no-entry cutoff (minutes since midnight IST). */
  entryCutoffMin?: number;
  /** Chart-pattern family this agent follows. */
  patternGroup?: 'continuation' | 'reversal' | 'any';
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
    params: { fast: 7, slow: 18 },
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
    params: { period: 14, oversold: 30, buyMax: 45 },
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
    params: { fast: 12, slow: 26, signal: 9 },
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
    params: { period: 20, mult: 2 },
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
    params: { period: 20 },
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
    params: { kPeriod: 14, dPeriod: 3, oversoldMax: 35 },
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
  {
    num: 11,
    id: 'agent-11',
    name: 'Pattern Breakout',
    strategy: 'pattern_breakout',
    family: 'pattern',
    patternGroup: 'continuation',
    tagline: 'Buys a confirmed continuation pattern at its trigger.',
    logic: 'Scans the 30-pattern Technical Charts feed. Buys a bullish triangle, flag, pennant, cup-and-handle or channel only when price clears the pattern trigger in the morning.',
    rules: ['Continuation pattern ≥ 60% confidence', 'Price clears trigger (≤6% above, or the crossing bar)', 'Green on the day, RSI < 70', '2% hard stop'],
  },
  {
    num: 12,
    id: 'agent-12',
    name: 'Pattern Reversal',
    strategy: 'pattern_reversal',
    family: 'pattern',
    patternGroup: 'reversal',
    tagline: 'Buys a completed bullish reversal at the neckline.',
    logic: 'Trades inverse head-and-shoulders, double/triple bottoms, falling wedges, V bottoms and bullish candlestick reversals from the Technical Charts feed.',
    rules: ['Bullish reversal pattern ≥ 60% confidence', 'Neckline reclaimed', 'Green on the day', '2% hard stop'],
  },
  {
    num: 13,
    id: 'agent-13',
    name: 'Pattern Confluence',
    strategy: 'pattern_confluence',
    family: 'pattern',
    patternGroup: 'any',
    tagline: 'Two independent chart patterns, or one very strong match.',
    logic: 'Needs either two bullish chart patterns on the same stock or one match at 75%+ confidence. The most selective of the three pattern agents.',
    rules: ['2 bullish patterns OR one ≥ 75%', 'Trigger cleared', 'Morning entry only', '2% hard stop'],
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
  setup?: SetupFeatures;
}

type ExitClass = 'entry' | 'eod' | 'stop-loss' | 'take-profit' | 'trail-stop' | 'signal-exit' | 'news-exit';

export interface Trade {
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
  /** What the market looked like on entry — the same object rides on the exit. */
  setup?: SetupFeatures;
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
  params?: Record<string, number>;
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
  riskNote?: string;
  /** Pattern agents only: why entries did/did not fire (gate funnel counts). */
  patternStats?: { feedSymbols: number; bandSymbols: number; signals: number };
  open: {
    symbol: string;
    qty: number;
    entryPrice: number;
    lastPrice: number;
    unrealized: number;
    entryTime: string;
    entryReason: string;
    lastTs: number | null;
    dayChange: number;
    dayChangePct: number;
    dayVolume: number;
  }[];
}

export interface DayFile {
  date: string;
  weekday: string;
  status: 'open' | 'closed' | 'holiday';
  bars: number;
  totalPnl: number;
  riskMode?: 'normal' | 'defensive' | 'cooloff';
  agents: AgentDay[];
  repeats?: { date: string; agentId: string; symbol: string; kind: 'same-agent' | 'duplicate-symbol' | 'late-eod' }[];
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

interface BrainLogAgent {
  strikes: number;
  losingRuns: number;
  winningRuns: number;
  lastPnl: number;
  lastWinRate: number | null;
  lastSeen: string;
  state: 'active' | 'watch' | 'cut';
}

interface Champion {
  params: Record<string, number>;
  since: string;
  pnl: number;
  trades: number;
  note: string;
}

interface Challenger {
  date: string;
  agentId: string;
  agentNum: number;
  variant: Record<string, number>;
  pnl: number;
  trades: number;
  winRate: number | null;
  promoted: boolean;
}

interface Mistake {
  date: string;
  agentId: string;
  agentNum: number;
  symbol: string;
  exitClass: string;
  pnl: number;
  time: string;
  note: string;
  setup?: SetupFeatures;
}

/**
 * A compact snapshot of the tape at the moment of entry. These are the
 * dimensions the brain can actually compare across winning and losing trades.
 */
export interface SetupFeatures {
  rsi: string;
  trend: string;
  macd: string;
  vwap: string;
  volume: string;
  time: string;
  regime: string;
  news: string;
  strength: string;
}

/** Raw tape values at one bar; cached once, then labelled per candidate. */
interface SetupBase {
  rsi: number;
  macdHist: number;
  aboveSma: boolean;
  vwap: number;
  close: number;
  volRatio: number;
  regime: number | null;
  minutes: number;
}

const FEATURE_LABEL: Record<keyof SetupFeatures, string> = {
  rsi: 'RSI band',
  trend: 'Trend',
  macd: 'MACD',
  vwap: 'VWAP',
  volume: 'Volume',
  time: 'Entry time',
  regime: 'NIFTY regime',
  news: 'News',
  strength: 'Signal strength',
};

/** One feature value, with its live record. */
export interface FeatureStat {
  feature: string;
  value: string;
  n: number;
  wins: number;
  losses: number;
  winRate: number | null;
  totalPnl: number;
  avgPnl: number;
  lastDate: string;
}

/** A closed pair: what the tape looked like, and what it paid. */
export interface LessonTrip {
  date: string;
  agentId: string;
  agentNum: number;
  name: string;
  strategy: string;
  symbol: string;
  entryTime: string;
  exitTime: string;
  exitClass: string;
  pnl: number;
  retPct: number;
  heldMin: number | null;
  setup: SetupFeatures;
}

interface BrainMetric {
  date: string;
  pnl: number;
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  profitFactor: number | null;
  repeatSame: number;
  repeatDuplicate: number;
  lateEod: number;
  riskMode?: 'normal' | 'defensive' | 'cooloff';
}

interface ResearchRule {
  topic: string;
  source: string;
  url: string;
  lesson: string;
  appliedRule: string;
}

interface BrainLog {
  version: number;
  updatedAt: string;
  runs: number;
  lessons: { date: string; text: string; kind: 'bench' | 'promote' | 'stop' | 'note' }[];
  agents: Record<string, BrainLogAgent>;
  champions: Record<string, Champion>;
  challengers: Challenger[];
  /** Losing round trips, kept so the brain can spot repeats. */
  mistakes: Mistake[];
  /** Every remembered round trip with its entry tape — winners and losers. */
  trips: LessonTrip[];
  /** The feature leaderboard derived from `trips`. */
  featureEdges: FeatureStat[];
  /** The same leaderboard, split per agent, so one bot's mistake stays its own. */
  agentEdges: Record<string, FeatureStat[]>;
  /** Learned per-agent no-entry time and symbol blocks for the next session. */
  entryCutoff: Record<string, number>;
  symbolAvoid: Record<string, string[]>;
  /** Session-level health, so "is it improving?" is answerable. */
  metrics: BrainMetric[];
  /** Research-backed rules and where they came from. */
  research: ResearchRule[];
  /** Repeat counts from the run before the new bans, so the UI can compare. */
  repeatBaseline: { date: string; repeatSame: number; repeatDuplicate: number; lateEod: number } | null;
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
    patternFeedGeneratedAt: string | null;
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
  evolution: {
    runs: number;
    lessons: BrainLog['lessons'];
    agents: BrainLog['agents'];
    champions: BrainLog['champions'];
    challengers: BrainLog['challengers'];
    mistakes: BrainLog['mistakes'];
    trips: BrainLog['trips'];
    featureEdges: BrainLog['featureEdges'];
    agentEdges: BrainLog['agentEdges'];
    entryCutoff: BrainLog['entryCutoff'];
    symbolAvoid: BrainLog['symbolAvoid'];
    metrics: BrainLog['metrics'];
    research: BrainLog['research'];
    repeatBaseline: BrainLog['repeatBaseline'];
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
function signalFor(
  strategy: string,
  bars: Bar[],
  p: Record<string, number> = {},
): { dir: Dir; why: string; strength: number } | null {
  if (bars.length < 30) return null;
  const c = bars.map((b) => b.c);
  const last = c[c.length - 1];
  const prev = c[c.length - 2];

  switch (strategy) {
    case 'ma_cross': {
      const fast = p.fast ?? 7;
      const slow = p.slow ?? 18;
      const f = sma(c, fast);
      const s = sma(c, slow);
      const pF = f[f.length - 2];
      const pS = s[s.length - 2];
      const cF = f[f.length - 1];
      const cS = s[s.length - 1];
      if ([pF, pS, cF, cS].some((v) => Number.isNaN(v))) return null;
      if (pF <= pS && cF > cS && last > 0 && (cF - cS) / last >= 0.0008) {
        return { dir: 'BUY', why: `Golden cross: SMA${fast} ${cF.toFixed(2)} crossed above SMA${slow} ${cS.toFixed(2)} (separation ${(((cF - cS) / last) * 100).toFixed(2)}%)`, strength: Math.min(1, (cF - cS) / last / 0.01) };
      }
      return null;
    }
    case 'rsi_reversal': {
      const period = p.period ?? 14;
      const oversold = p.oversold ?? 30;
      const buyMax = p.buyMax ?? 45;
      const r = rsi(c, period);
      const pv = r[r.length - 2];
      const x = r[r.length - 1];
      if (Number.isNaN(pv) || Number.isNaN(x)) return null;
      if (pv <= oversold && x > oversold && x <= buyMax) {
        return { dir: 'BUY', why: `RSI(${period}) rebounded from ${pv.toFixed(1)} to ${x.toFixed(1)} — out of oversold, not yet a chase`, strength: (buyMax - x) / Math.max(1, buyMax) };
      }
      return null;
    }
    case 'macd_cross': {
      const fast = p.fast ?? 12;
      const slow = p.slow ?? 26;
      const sig = p.signal ?? 9;
      const line = macd(c, fast, slow, sig).map((m) => m.histogram);
      const pv = line[line.length - 2];
      const x = line[line.length - 1];
      if (Number.isNaN(pv) || Number.isNaN(x)) return null;
      if (pv <= 0 && x > 0) return { dir: 'BUY', why: `MACD(${fast},${slow},${sig}) histogram crossed above zero (${pv.toFixed(3)} → ${x.toFixed(3)}) — momentum turning up`, strength: Math.min(1, Math.abs(x) / 5) };
      return null;
    }
    case 'bb_breakout': {
      const period = p.period ?? 20;
      const mult = p.mult ?? 2;
      const bb = bollinger(c, period, mult);
      const pB = bb[bb.length - 2];
      const cB = bb[bb.length - 1];
      if (Number.isNaN(pB.upper) || Number.isNaN(cB.upper)) return null;
      if (prev <= pB.upper && last > cB.upper * 1.0005) {
        return { dir: 'BUY', why: `Close ${last.toFixed(2)} broke above the upper Bollinger band ${cB.upper.toFixed(2)} (${mult}σ, basis ${cB.middle.toFixed(2)})`, strength: Math.min(1, (last / cB.upper - 1) / 0.01) };
      }
      return null;
    }
    case 'supertrend': {
      const period = p.period ?? 7;
      const mult = p.mult ?? 2;
      const st = supertrend(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), period, mult);
      const pv = st[st.length - 2];
      const x = st[st.length - 1];
      if (Number.isNaN(pv.line) || Number.isNaN(x.line)) return null;
      if (pv.direction === 'down' && x.direction === 'up') {
        return { dir: 'BUY', why: `SuperTrend(${period},${mult}) flipped UP — line ${x.line.toFixed(2)} now below price ${last.toFixed(2)}`, strength: 0.7 };
      }
      return null;
    }
    case 'donchian_breakout': {
      const period = p.period ?? 20;
      if (bars.length < period + 2) return null;
      const window = bars.slice(-period - 1, -1);
      const hi = Math.max(...window.map((b) => b.h));
      if (last > hi * 1.0015) {
        return { dir: 'BUY', why: `Donchian breakout: close ${last.toFixed(2)} cleared the ${period}-bar high ${hi.toFixed(2)} by ${(((last / hi) - 1) * 100).toFixed(2)}%`, strength: Math.min(1, (last / hi - 1) / 0.01) };
      }
      return null;
    }
    case 'stoch_cross': {
      const kPeriod = p.kPeriod ?? 14;
      const dPeriod = p.dPeriod ?? 3;
      const oversoldMax = p.oversoldMax ?? 35;
      const st = stochastic(bars.map((b) => ({ high: b.h, low: b.l, close: b.c })), kPeriod, 3, dPeriod);
      const pv = st[st.length - 2];
      const x = st[st.length - 1];
      if (!pv || !x || [pv.k, pv.d, x.k, x.d].some((v) => Number.isNaN(v))) return null;
      if (pv.k <= pv.d && x.k > x.d && x.k < oversoldMax) {
        return { dir: 'BUY', why: `Stochastic %K ${x.k.toFixed(1)} crossed above %D ${x.d.toFixed(1)} in the oversold zone (<${oversoldMax})`, strength: (oversoldMax - x.k) / Math.max(1, oversoldMax) };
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

export interface BrainRuntime {
  weights: Record<string, number>;
  paused: Set<string>;
  news: Map<string, NewsItem[]>;
  sector: SectorRegime;
  nifty: Map<number, number>;
  niftyOpenByDay: Map<string, number>;
  /** Learned feature edges from previous runs: feature|value -> record. */
  edges: Map<string, FeatureStat>;
  /** Per-agent version of `edges`, used before the league-wide record. */
  agentEdges: Map<string, Map<string, FeatureStat>>;
}

/** Research that maps to the mistakes this ledger actually records. */
const RESEARCH_RULES: ResearchRule[] = [
  {
    topic: 'Re-entry after a loss',
    source: 'Velotrade — Revenge Trading: Why It Happens, How to Stop',
    url: 'https://velotrade.com/blog/revenge-trading',
    lesson: 'Trades placed shortly after a loss are usually faster, larger and weaker than the plan. A session loss limit and a pause break the loop.',
    appliedRule: '30-minute cooldown after any realised loss; the same agent cannot re-enter the same symbol that day.',
  },
  {
    topic: 'Concentration / duplicate exposure',
    source: 'FINRA — Concentrate on Concentration Risk',
    url: 'https://www.finra.org/investors/insights/concentration-risk',
    lesson: 'Several positions in the same name or the same driver create one concentrated bet, not diversification.',
    appliedRule: 'One league agent per symbol per day; after one losing exit the symbol is banned for the rest of the day.',
  },
  {
    topic: 'Late entries',
    source: 'Charles Schwab — Trading Near the Bells',
    url: 'https://www.schwab.com/learn/story/trading-near-bells',
    lesson: 'The last hour is dominated by institutional flow; a late entry has little time to reach target and often exits at the close.',
    appliedRule: 'Repeated 15:15 square-off losses move that agent’s entry cutoff to 13:00 or 13:30.',
  },
  {
    topic: 'Process vs outcome',
    source: 'Hoc-Trade — What 500,000 Accounts Reveal About Trading After a Loss',
    url: 'https://hoc-trade.com/blogs/behavioral-risks/revenge-trading-emotional-recovery',
    lesson: 'A loss on a valid setup is a cost of trading; a trade that cannot be explained is a mistake even if it wins.',
    appliedRule: 'Every losing exit is stored with agent, symbol, exit class and time, and repeats are counted before the next session.',
  },
];

/** Known parameter variants the nightly sweep is allowed to try. */
const SWEEP_VARIANTS: Record<string, Record<string, number>[]> = {
  'agent-01': [
    { fast: 5, slow: 13 },
    { fast: 9, slow: 21 },
    { fast: 12, slow: 26 },
  ],
  'agent-02': [
    { period: 7, oversold: 25, buyMax: 40 },
    { period: 14, oversold: 30, buyMax: 50 },
  ],
  'agent-03': [
    { fast: 8, slow: 21, signal: 5 },
    { fast: 5, slow: 13, signal: 4 },
  ],
  'agent-04': [
    { period: 14, mult: 2 },
    { period: 20, mult: 2.5 },
  ],
  'agent-06': [{ period: 10 }, { period: 30 }],
  'agent-07': [
    { kPeriod: 9, dPeriod: 3, oversoldMax: 30 },
    { kPeriod: 14, dPeriod: 5, oversoldMax: 40 },
  ],
};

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
    if (!existsSync(file)) return { ...fallback, news: new Map(), sector: loadSectorRegime(), nifty: new Map(), niftyOpenByDay: new Map(), edges: new Map(), agentEdges: new Map() };
    const raw = JSON.parse(readFileSync(file, 'utf8')) as LearnState;
    const weights: Record<string, number> = { ...fallback.weights };
    const paused = new Set<string>();
    for (const [id, s] of Object.entries(raw.strategies ?? {})) {
      if (typeof s?.weight === 'number') weights[id] = s.weight;
      if (s?.status === 'paused' || s?.weight === 0) paused.add(id);
    }
    return { weights, paused, news: new Map(), sector: loadSectorRegime(), nifty: new Map(), niftyOpenByDay: new Map(), edges: new Map(), agentEdges: new Map() };
  } catch {
    return { ...fallback, news: new Map(), sector: loadSectorRegime(), nifty: new Map(), niftyOpenByDay: new Map(), edges: new Map(), agentEdges: new Map() };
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
  setupCache: Map<string, SetupBase>;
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
    setupCache: new Map(),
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

function signalAt(ctx: DayCtx, method: string, sym: string, i: number, params?: Record<string, number>) {
  const key = `${method}|${sym}|${i}|${params ? JSON.stringify(params) : ''}`;
  if (ctx.signalCache.has(key)) return ctx.signalCache.get(key) ?? null;
  const sig = signalFor(method, warmFor(ctx, sym, i), params);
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

// ---- setup fingerprint -------------------------------------------------------
// Every entry gets a small fingerprint of the tape: RSI zone, trend, MACD,
// VWAP, volume, time of day, index regime, news and signal strength. The brain
// compares these across winners and losers instead of only remembering "lost".

function setupBaseAt(ctx: DayCtx, rt: BrainRuntime, sym: string, i: number): SetupBase {
  const key = `${sym}|${i}`;
  const hit = ctx.setupCache.get(key);
  if (hit) return hit;
  const today = ctx.today.get(sym) ?? [];
  const bars = warmFor(ctx, sym, i);
  const bar = today[i];
  const c = bars.map((b) => b.c);
  const rsiSeries = rsi(c, 14);
  const hist = macd(c, 12, 26, 9).map((m) => m.histogram);
  const vols = bars.slice(-11, -1).map((b) => b.v);
  const avgVol = vols.length ? vols.reduce((a, v) => a + v, 0) / vols.length : 0;
  const base: SetupBase = {
    rsi: rsiSeries[rsiSeries.length - 1],
    macdHist: hist[hist.length - 1],
    aboveSma: aboveSma20(bars),
    vwap: vwapAt(today, i),
    close: bar?.c ?? 0,
    volRatio: avgVol > 0 && bar ? bar.v / avgVol : 1,
    regime: bar ? niftyDriftAt(rt, bar.ts) : null,
    minutes: bar ? minutesOf(bar.ts) : 0,
  };
  ctx.setupCache.set(key, base);
  return base;
}

export function rsiBand(v: number): string {
  if (!isFinite(v)) return 'RSI n/a';
  if (v <= 30) return 'RSI ≤ 30 (oversold)';
  if (v <= 45) return 'RSI 30–45';
  if (v <= 55) return 'RSI 45–55';
  return 'RSI 55–70';
}

export function timeBand(minutes: number): string {
  if (minutes < 10 * 60) return 'opening drive 9:15–10:00';
  if (minutes < 11 * 60 + 30) return 'morning 10:00–11:30';
  if (minutes < 13 * 60 + 30) return 'midday 11:30–13:30';
  return 'afternoon 13:30–14:15';
}

export function regimeBand(v: number | null): string {
  if (v == null) return 'NIFTY n/a';
  if (v > 0.15) return 'NIFTY up';
  if (v < -0.15) return 'NIFTY down';
  return 'NIFTY flat';
}

export function volumeBand(ratio: number): string {
  if (ratio >= 1.5) return 'volume ≥ 1.5× average';
  if (ratio >= 0.9) return 'volume 0.9–1.5× average';
  return 'thin volume < 0.9×';
}

export function strengthBand(score: number): string {
  if (score >= 0.6) return 'strong signal';
  if (score >= 0.35) return 'medium signal';
  return 'weak signal';
}

export function setupFeatures(base: SetupBase, score: number, newsDriven: boolean): SetupFeatures {
  return {
    rsi: rsiBand(base.rsi),
    trend: base.aboveSma ? 'above SMA20' : 'below SMA20',
    macd: base.macdHist > 0 ? 'MACD positive' : 'MACD negative',
    vwap: base.close > base.vwap * 1.0003 ? 'above VWAP' : 'below VWAP',
    volume: volumeBand(base.volRatio),
    time: timeBand(base.minutes),
    regime: regimeBand(base.regime),
    news: newsDriven ? 'fresh bullish news' : 'no fresh news',
    strength: strengthBand(score),
  };
}

/**
 * How much should a live feature edge move a candidate's score? Small on
 * purpose: the record is a tie-breaker, not a replacement for the setup. Only a
 * candidate that matches two well-sampled losing buckets and no winning bucket
 * is skipped outright.
 */
export function learnedEdge(
  rt: BrainRuntime,
  feats: SetupFeatures,
  agentId?: string,
): { multiplier: number; skip: boolean } {
  let sum = 0;
  let weight = 0;
  let bad = 0;
  let good = 0;
  const mine = agentId ? rt.agentEdges.get(agentId) : undefined;
  for (const [feature, value] of Object.entries(feats)) {
    const label = FEATURE_LABEL[feature as keyof SetupFeatures];
    const key = `${label}|${value}`;
    const own = mine?.get(key);
    const s = own && own.n >= 5 ? own : rt.edges.get(key);
    if (!s || s.n < 6) continue;
    const wr = s.winRate ?? 50;
    const w = Math.min(1, s.n / 12);
    const wrEdge = (wr - 50) / 50;
    const pnlEdge = Math.max(-1, Math.min(1, s.avgPnl / 60));
    sum += (wrEdge * 0.6 + pnlEdge * 0.4) * w;
    weight += w;
    if (s.n >= 10 && wr <= 30 && s.avgPnl < 0) bad += 1;
    if (s.n >= 10 && wr >= 60 && s.avgPnl > 0) good += 1;
  }
  const avg = weight > 0 ? sum / weight : 0;
  return {
    multiplier: Math.max(0.88, Math.min(1.12, 1 + avg * 0.1)),
    skip: bad >= 2 && good === 0,
  };
}

function applyLearnedEdges(rt: BrainRuntime, log: BrainLog): void {
  for (const s of log.featureEdges ?? []) {
    if (!s?.feature || !s.value) continue;
    rt.edges.set(`${s.feature}|${s.value}`, s);
  }
  for (const [agentId, rows] of Object.entries(log.agentEdges ?? {})) {
    const map = new Map<string, FeatureStat>();
    for (const s of rows ?? []) {
      if (!s?.feature || !s.value) continue;
      map.set(`${s.feature}|${s.value}`, s);
    }
    rt.agentEdges.set(agentId, map);
  }
}

interface LeagueRuntime {
  symbolLosses: Map<string, number>;
  agentSymbolLoss: Set<string>;
  cooldownUntil: Map<string, number>;
  repeats: { date: string; agentId: string; symbol: string; kind: 'same-agent' | 'duplicate-symbol' | 'late-eod' }[];
}

function makeLeagueRuntime(): LeagueRuntime {
  return {
    symbolLosses: new Map(),
    agentSymbolLoss: new Set(),
    cooldownUntil: new Map(),
    repeats: [],
  };
}

function flatAgentDay(agent: AgentCfg, note: string): AgentDay {
  return {
    id: agent.id,
    num: agent.num,
    name: agent.name,
    strategy: agent.strategy,
    family: agent.family,
    tagline: agent.tagline,
    logic: agent.logic,
    rules: agent.rules,
    ...(agent.params ? { params: agent.params } : {}),
    startCapital: CAPITAL_PER_AGENT,
    cash: CAPITAL_PER_AGENT,
    equity: CAPITAL_PER_AGENT,
    realizedPnl: 0,
    dayPnl: 0,
    dayPnlPct: 0,
    wins: 0,
    losses: 0,
    roundTrips: 0,
    winRate: null,
    biggestWin: 0,
    biggestLoss: 0,
    stopLossPct: SL_PCT,
    maxLossCap: r2(CAPITAL_PER_AGENT * SL_PCT),
    trades: [],
    riskNote: note,
    open: [],
  };
}

function replayAgent(
  agent: AgentCfg,
  ctx: DayCtx,
  rt: BrainRuntime,
  keepOpen = false,
  avoidSymbols?: Set<string>,
  leagueUses?: Map<string, number>,
  league?: LeagueRuntime,
  patterns?: Map<string, PatternMatch[]>,
): AgentDay {
  let cash = CAPITAL_PER_AGENT;
  let realized = 0;
  let wins = 0;
  let losses = 0;
  let biggestWin = 0;
  let biggestLoss = 0;
  let position: Pos | null = null;
  const trades: Trade[] = [];
  const patternFeedSymbols = new Set<string>();
  const patternBandSymbols = new Set<string>();
  let patternSignals = 0;
  const openAtEnd: AgentDay['open'] = [];

  const maxBars = Math.max(...[...ctx.today.values()].map((b) => b.length), 0);
  const entryCutoff = agent.entryCutoffMin ?? ENTRY_CUTOFF_MIN;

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

  const closePosition = (
    pos: Pos,
    exitPrice: number,
    exitClass: ExitClass,
    reason: string,
    time: string,
    tech: string,
    newsDriven = false,
    barTs?: number,
  ) => {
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
      if (league) {
        const key = `${agent.id}|${pos.symbol}`;
        if (league.agentSymbolLoss.has(key)) {
          league.repeats.push({ date: ctx.date, agentId: agent.id, symbol: pos.symbol, kind: 'same-agent' });
        }
        if ((league.symbolLosses.get(pos.symbol) ?? 0) > 0) {
          league.repeats.push({ date: ctx.date, agentId: agent.id, symbol: pos.symbol, kind: 'duplicate-symbol' });
        }
        if (exitClass === 'eod' && barTs != null && minutesOf(barTs) >= 14 * 60) {
          league.repeats.push({ date: ctx.date, agentId: agent.id, symbol: pos.symbol, kind: 'late-eod' });
        }
        league.agentSymbolLoss.add(key);
        league.symbolLosses.set(pos.symbol, (league.symbolLosses.get(pos.symbol) ?? 0) + 1);
        league.cooldownUntil.set(agent.id, (barTs ?? Date.now()) + LOSS_COOLDOWN_MIN * 60_000);
      }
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
      ...(pos.setup ? { setup: pos.setup } : {}),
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
        closePosition(pos, bar.o > 0 ? bar.o : bar.c, 'eod', '15:15 square-off - intraday only, book flat', timeOf(bar.ts), tech, false, bar.ts);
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
          false,
          bar.ts,
        );
        continue;
      }
      if (bar.h >= pos.targetPrice) {
        const exitPrice = bar.o > pos.targetPrice ? bar.o : pos.targetPrice;
        closePosition(pos, exitPrice, 'take-profit', `+${(TP_PCT * 100).toFixed(1)}% take-profit at ${inr(pos.targetPrice)} - banking the gain`, timeOf(bar.ts), tech, false, bar.ts);
        continue;
      }
      if (pos.trailing && bar.l <= trailStop) {
        const exitPrice = bar.o < trailStop ? bar.o : Math.max(pos.stopPrice, trailStop);
        closePosition(pos, exitPrice, 'trail-stop', `Profit ratchet: gave back ${(TRAIL_GIVEBACK_PCT * 100).toFixed(2)}% from the high ${inr(pos.highSince)} - keeping the rest`, timeOf(bar.ts), tech, false, bar.ts);
        continue;
      }
      if (agent.family === 'news') {
        const newsNow = freshNews(rt.news.get(pos.symbol), bar.ts);
        if (newsNow.bearish.length > 0) {
          closePosition(pos, bar.c, 'news-exit', `Bearish headline forced the exit - "${newsNow.bearish[0].title.slice(0, 90)}"`, timeOf(bar.ts), tech, true, bar.ts);
          continue;
        }
      }
      continue;
    }

    // ---- no position: look for an entry ------------------------------------
    const dayRealized = realized;
    if (dayRealized <= -CAPITAL_PER_AGENT * DAILY_STOP_PCT) continue; // daily circuit breaker

    let best: { symbol: string; bar: Bar; why: string; tech: string; score: number; newsDriven: boolean; setup: SetupFeatures } | null = null;

    for (const [sym, bars] of ctx.today) {
      if (i >= bars.length || i === bars.length - 1) continue;
      const bar = bars[i];
      if (minutesOf(bar.ts) >= entryCutoff) continue;
      if (avoidSymbols?.has(sym)) continue;
      if ((leagueUses?.get(sym) ?? 0) >= MAX_LEAGUE_NAMESAKE) continue;
      if ((league?.symbolLosses.get(sym) ?? 0) >= SYMBOL_LOSS_LIMIT) continue;
      if (league?.agentSymbolLoss.has(`${agent.id}|${sym}`)) continue;
      if (bar.ts < (league?.cooldownUntil.get(agent.id) ?? 0)) continue;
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
      } else if (agent.family === 'pattern') {
        const rows = patternMatchesFor(patterns ?? new Map(), sym, agent.patternGroup);
        if (!rows.length) continue;
        patternFeedSymbols.add(sym);
        const best = rows[0];
        if (agent.patternGroup === 'any' && rows.length < 2 && best.confidence < 75) continue;
        // Pattern follow-through belongs in the morning, not the last hour.
        if (minutesOf(bar.ts) >= 13 * 60) continue;
        const prevClose = i > 0 ? bars[i - 1].c : null;
        if (!patternBandOk(prevClose, bar.c, best.trigger)) continue;
        patternBandSymbols.add(sym);
        if (agent.patternGroup !== 'reversal' && !smaAt(ctx, sym, i)) continue;
        sig = {
          dir: 'BUY',
          why: `${best.pattern} ${best.confidence}% — ${best.note} · trigger ${inr(best.trigger)}`,
          strength: best.confidence / 100,
        };
        score = sig.strength + (agent.patternGroup === 'any' ? 0.2 : 0);
        patternSignals += 1;
      } else if (agent.strategy === 'vwap_reclaim') {
        const s = vwapSignal(bars, i);
        if (s?.dir === 'BUY') {
          sig = s;
          score = s.strength;
          if (!volAt(ctx, sym, i)) continue;
        }
      } else {
        sig = signalAt(ctx, agent.strategy, sym, i, agent.params);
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

      // The tape fingerprint is compared with the brain's live feature record.
      // A mediocre-looking edge is a nudge to the score; a proven loser is a
      // skip. This is where winners teach the next session, not just mistakes.
      const base = setupBaseAt(ctx, rt, sym, i);
      const feats = setupFeatures(base, score, newsDriven);
      const edge = learnedEdge(rt, feats, agent.id);
      if (edge.skip) continue;
      score *= edge.multiplier;

      if (!best || score > best.score) {
        best = { symbol: sym, bar, why: sig.why, tech: techAt(ctx, sym, i), score, newsDriven, setup: feats };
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
        leagueUses?.set(best.symbol, (leagueUses.get(best.symbol) ?? 0) + 1);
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
          setup: best.setup,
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
          setup: best.setup,
          ...(best.newsDriven ? { newsDriven: true as const } : {}),
        });
      }
    }
  }

  // A live run keeps the still-open position marked to the latest bar. A
  // historical run (and anything after 15:15) always squares off.
  const sessionLive = keepOpen && ctx.date === dayOf(Date.now()) && minutesOf(Date.now()) < SESSION_END_MIN;
  if (position) {
    const pos = position;
    if (sessionLive) {
      const bars = ctx.today.get(pos.symbol) ?? [];
      const last = bars[bars.length - 1];
      const lastPrice = last?.c ?? pos.entryPrice;
      const firstOpen = bars[0]?.o ?? lastPrice;
      openAtEnd.push({
        symbol: pos.symbol,
        qty: pos.qty,
        entryPrice: r2(pos.entryPrice),
        lastPrice: r2(lastPrice),
        unrealized: r2(pos.qty * lastPrice * (1 - SLIPPAGE) - pos.qty * pos.entryPrice),
        entryTime: pos.entryTime,
        entryReason: pos.entryReason,
        lastTs: last?.ts ?? null,
        dayChange: r2(lastPrice - firstOpen),
        dayChangePct: r2(firstOpen > 0 ? ((lastPrice / firstOpen) - 1) * 100 : 0),
        dayVolume: bars.reduce((s, b) => s + b.v, 0),
      });
    } else {
      const bars = (ctx.today.get(pos.symbol) ?? []).filter((b) => minutesOf(b.ts) < SESSION_END_MIN);
      const last = bars[bars.length - 1];
      const exitPrice = last ? last.c : pos.entryPrice;
      const lastIdx = Math.max(0, (ctx.today.get(pos.symbol)?.length ?? 1) - 1);
      closePosition(pos, exitPrice, 'eod', '15:15 square-off (finalise) - no overnight risk', last ? timeOf(last.ts) : '15:15', techAt(ctx, pos.symbol, lastIdx), false, last?.ts);
    }
  }

  const mtm = openAtEnd.reduce((s, p) => s + p.qty * p.lastPrice * (1 - SLIPPAGE), 0);
  const equity = cash + mtm;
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
    ...(agent.params ? { params: agent.params } : {}),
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
    ...(agent.family === 'pattern' ? { patternStats: { feedSymbols: patternFeedSymbols.size, bandSymbols: patternBandSymbols.size, signals: patternSignals } } : {}),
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

// ---- persistent learning log ------------------------------------------------
// agents.json is rebuilt from the latest bars; agent-brain.json is NOT. It is
// the memory that survives runs: consecutive losing runs, promotions, and the
// plain-English lessons the Bot Brain tab shows.

function freshBrainLog(): BrainLog {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    runs: 0,
    lessons: [],
    agents: {},
    champions: {},
    challengers: [],
    mistakes: [],
    trips: [],
    featureEdges: [],
    agentEdges: {},
    entryCutoff: {},
    symbolAvoid: {},
    metrics: [],
    research: [],
    repeatBaseline: null,
  };
}

function loadBrainLog(): BrainLog {
  const fresh = freshBrainLog();
  try {
    if (!existsSync(BRAIN_LOG_FILE)) return fresh;
    const raw = JSON.parse(readFileSync(BRAIN_LOG_FILE, 'utf8')) as Partial<BrainLog>;
    if (!raw || typeof raw !== 'object') return fresh;
    return {
      ...fresh,
      ...raw,
      lessons: Array.isArray(raw.lessons)
        ? raw.lessons
            .filter((l) => !l.text.includes('positive run (₹0)'))
            .map((l) => ({ ...l, text: l.text.replace('cut from the ensemble vote', 'cut to a quarter vote') }))
        : [],
      agents: raw.agents ?? {},
      champions: raw.champions ?? {},
      challengers: Array.isArray(raw.challengers) ? raw.challengers : [],
      mistakes: Array.isArray(raw.mistakes) ? raw.mistakes : [],
      trips: Array.isArray(raw.trips) ? raw.trips : [],
      featureEdges: Array.isArray(raw.featureEdges) ? raw.featureEdges : [],
      agentEdges: raw.agentEdges && typeof raw.agentEdges === 'object' ? raw.agentEdges : {},
      entryCutoff: raw.entryCutoff ?? {},
      symbolAvoid: raw.symbolAvoid ?? {},
      metrics: Array.isArray(raw.metrics) ? raw.metrics : [],
      research: Array.isArray(raw.research) ? raw.research : [],
      repeatBaseline: raw.repeatBaseline ?? null,
    };
  } catch {
    return fresh;
  }
}

function saveBrainLog(log: BrainLog): void {
  log.updatedAt = new Date().toISOString();
  mkdirSync(join(process.cwd(), 'frontend', 'public', 'paper'), { recursive: true });
  writeFileSync(BRAIN_LOG_FILE, JSON.stringify(log));
}

function pushLesson(log: BrainLog, date: string, kind: BrainLog['lessons'][number]['kind'], text: string): void {
  if (log.lessons.some((l) => l.text === text)) return;
  log.lessons.push({ date, text, kind });
  log.lessons = log.lessons.slice(-160);
}

/** Promoted parameters from a previous sweep become today's strategy. */
function applyChampions(log: BrainLog): void {
  for (const agent of AGENTS) {
    const champ = log.champions[agent.id];
    if (champ?.params && Object.keys(champ.params).length) {
      agent.params = { ...agent.params, ...champ.params };
    }
  }
}

/** Learned no-entry cutoffs from repeated late EOD losses. */
function applyBrainRules(log: BrainLog): void {
  for (const agent of AGENTS) {
    const cutoff = log.entryCutoff[agent.id];
    if (cutoff && cutoff > 0) agent.entryCutoffMin = cutoff;
  }
}

/**
 * Persistent strikes change today's ensemble vote. A cut agent is removed from
 * the vote; a watched agent keeps a half vote. This is the difference between
 * "the brain noticed" and "the brain stopped doing it".
 */
function applyPersistentBrain(rt: BrainRuntime, log: BrainLog): void {
  for (const [agentId, state] of Object.entries(log.agents)) {
    const method = AGENT_METHOD[agentId];
    if (!method) continue;
    if (state.state === 'cut') {
      // Not a full ban: a quarter vote can still join a strong confluence,
      // but it cannot drag the ensemble into a repeat loss by itself.
      rt.weights[method] = 0.25;
    } else if (state.state === 'watch') {
      rt.weights[method] = Math.max(0.25, (rt.weights[method] ?? 1) * 0.5);
    }
  }
}

interface PatternMatch {
  symbol: string;
  patternId: string;
  pattern: string;
  family: string;
  direction: string;
  confidence: number;
  asOf: string;
  price: number;
  trigger: number;
  stop: number;
  target: number;
  note: string;
}

function loadPatternMatches(): Map<string, PatternMatch[]> {
  const out = new Map<string, PatternMatch[]>();
  try {
    if (!existsSync(PATTERN_FILE)) return out;
    const raw = JSON.parse(readFileSync(PATTERN_FILE, 'utf8')) as { matches?: PatternMatch[]; generatedAt?: string };
    patternFeedGeneratedAt = typeof raw.generatedAt === 'string' ? raw.generatedAt : null;
    for (const m of raw.matches ?? []) {
      if (!m?.symbol || m.direction !== 'bullish' || !(m.confidence >= 60)) continue;
      const arr = out.get(m.symbol) ?? [];
      arr.push(m);
      out.set(m.symbol, arr);
    }
    for (const arr of out.values()) arr.sort((a, b) => b.confidence - a.confidence);
  } catch {
    // no pattern feed = pattern agents sit out
  }
  return out;
}

function patternMatchesFor(
  all: Map<string, PatternMatch[]>,
  symbol: string,
  group: 'continuation' | 'reversal' | 'any' | undefined,
): PatternMatch[] {
  const rows = all.get(symbol) ?? [];
  if (group === 'continuation') return rows.filter((m) => m.family === 'continuation');
  if (group === 'reversal') return rows.filter((m) => m.family === 'reversal' || m.family === 'candlestick');
  return rows;
}

/**
 * Pattern entry band. The nightly feed usually detects a pattern before it
 * clears (all 17 continuation + most reversal Dec-10 matches were still below
 * trigger at detection), so entry is the intraday move INTO the trigger zone:
 * a close at/above trigger up to +6%, or the crossing bar itself (prev close
 * below trigger) up to +10% so an opening gap through the level still counts.
 */
export function patternBandOk(prevClose: number | null, close: number, trigger: number): boolean {
  if (!isFinite(close) || !isFinite(trigger) || trigger <= 0) return false;
  if (close >= trigger && close <= trigger * 1.06) return true;
  return prevClose != null && isFinite(prevClose) && prevClose < trigger && close >= trigger && close <= trigger * 1.1;
}

function loadPreviousStore(): Store | null {
  try {
    if (!existsSync(AGENTS_FILE)) return null;
    const raw = JSON.parse(readFileSync(AGENTS_FILE, 'utf8')) as Store;
    if (!raw || !Array.isArray(raw.days)) return null;
    return raw;
  } catch {
    return null;
  }
}

/**
 * Fold this run into the persistent brain. A strike is a losing run (the whole
 * window, not one trade). Two strikes = watch, three = cut from the ensemble's
 * vote. The agent still paper-trades, because that is how it can earn parole.
 */
function minutesBetween(a: string, b: string): number | null {
  const pa = a.split(':').map(Number);
  const pb = b.split(':').map(Number);
  if (pa.length < 2 || pb.length < 2 || pa.some((x) => !isFinite(x)) || pb.some((x) => !isFinite(x))) return null;
  return pb[0] * 60 + pb[1] - (pa[0] * 60 + pa[1]);
}

function tripKey(t: LessonTrip): string {
  return `${t.date}|${t.agentId}|${t.symbol}|${t.entryTime}|${t.exitTime}|${t.pnl}`;
}

/** Pair each exit with its entry so a round trip carries the entry tape. */
export function collectTrips(days: DayFile[]): LessonTrip[] {
  const out: LessonTrip[] = [];
  for (const d of days) {
    for (const a of d.agents) {
      const open = new Map<string, Trade[]>();
      const trades = [...a.trades].sort((x, y) => {
        if (x.time !== y.time) return x.time < y.time ? -1 : 1;
        return x.side === y.side ? 0 : x.side === 'BUY' ? -1 : 1;
      });
      for (const t of trades) {
        if (t.side === 'BUY') {
          const arr = open.get(t.symbol) ?? [];
          arr.push(t);
          open.set(t.symbol, arr);
          continue;
        }
        const entry = open.get(t.symbol)?.pop();
        if (!entry) continue;
        const setup = entry.setup ?? t.setup;
        if (!setup) continue;
        out.push({
          date: d.date,
          agentId: a.id,
          agentNum: a.num,
          name: a.name,
          strategy: a.strategy,
          symbol: t.symbol,
          entryTime: entry.time,
          exitTime: t.time,
          exitClass: t.exitClass,
          pnl: t.pnl,
          retPct: t.retPct ?? 0,
          heldMin: minutesBetween(entry.time, t.time),
          setup,
        });
      }
    }
  }
  return out;
}

/** Aggregate every remembered trip into one record per feature value. */
export function buildFeatureEdges(trips: LessonTrip[]): FeatureStat[] {
  const map = new Map<string, FeatureStat>();
  for (const t of trips) {
    if (!t?.setup) continue;
    for (const [key, value] of Object.entries(t.setup) as [keyof SetupFeatures, string][]) {
      if (!value) continue;
      const feature = FEATURE_LABEL[key] ?? key;
      const k = `${feature}|${value}`;
      const s = map.get(k) ?? {
        feature,
        value,
        n: 0,
        wins: 0,
        losses: 0,
        winRate: null,
        totalPnl: 0,
        avgPnl: 0,
        lastDate: t.date,
      };
      s.n += 1;
      if (t.pnl >= 0) s.wins += 1;
      else s.losses += 1;
      s.totalPnl = r2(s.totalPnl + t.pnl);
      if (t.date > s.lastDate) s.lastDate = t.date;
      map.set(k, s);
    }
  }
  return [...map.values()]
    .map((s) => ({
      ...s,
      winRate: s.n ? Math.round((s.wins / s.n) * 100) : null,
      avgPnl: s.n ? r2(s.totalPnl / s.n) : 0,
    }))
    .sort((a, b) => b.n - a.n || (b.winRate ?? 0) - (a.winRate ?? 0));
}

/** One value that covers almost every trip cannot discriminate — drop it. */
function informativeEdges(edges: FeatureStat[]): FeatureStat[] {
  const totals = new Map<string, number>();
  for (const e of edges) totals.set(e.feature, (totals.get(e.feature) ?? 0) + e.n);
  return edges.filter((e) => e.n / Math.max(1, totals.get(e.feature) ?? e.n) <= 0.85);
}

/** Same aggregation, but per bot — one agent's repeat-loss tape stays its own. */
function buildAgentEdges(trips: LessonTrip[]): Record<string, FeatureStat[]> {
  const byAgent = new Map<string, LessonTrip[]>();
  for (const t of trips) {
    if (!t?.setup) continue;
    const arr = byAgent.get(t.agentId) ?? [];
    arr.push(t);
    byAgent.set(t.agentId, arr);
  }
  const out: Record<string, FeatureStat[]> = {};
  for (const [agentId, list] of byAgent) out[agentId] = buildFeatureEdges(list);
  return out;
}

function metricForDay(d: DayFile): BrainMetric {
  const sells = d.agents.flatMap((a) => a.trades.filter((t) => t.side === 'SELL'));
  const wins = sells.filter((t) => t.pnl >= 0);
  const losses = sells.filter((t) => t.pnl < 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const repeats = d.repeats ?? [];
  return {
    date: d.date,
    pnl: d.totalPnl,
    trades: sells.length,
    wins: wins.length,
    losses: losses.length,
    winRate: sells.length ? Math.round((wins.length / sells.length) * 100) : null,
    profitFactor: grossLoss > 0 ? Math.round((grossWin / grossLoss) * 100) / 100 : grossWin > 0 ? 99 : null,
    repeatSame: repeats.filter((r) => r.kind === 'same-agent').length,
    repeatDuplicate: repeats.filter((r) => r.kind === 'duplicate-symbol').length,
    lateEod: repeats.filter((r) => r.kind === 'late-eod').length,
    riskMode: d.riskMode,
  };
}

function updateBrainLog(
  log: BrainLog,
  days: DayFile[],
  board: Store['leaderboard'],
  promotions: { agentId: string; agentNum: number; variant: Record<string, number>; pnl: number; trades: number; winRate: number | null }[],
): void {
  const date = days[days.length - 1]?.date ?? dayOf(Date.now());
  log.runs += 1;

  for (const row of board) {
    const prev: BrainLogAgent = log.agents[row.id] ?? {
      strikes: 0,
      losingRuns: 0,
      winningRuns: 0,
      lastPnl: 0,
      lastWinRate: null,
      lastSeen: '',
      state: 'active',
    };
    const losing = row.totalPnl < 0;
    const flat = Math.abs(row.totalPnl) < 0.5;
    // A flat run is not evidence of recovery. Keep the strike count; only a
    // positive run earns parole, only a losing run adds a strike.
    const strikes = losing ? prev.strikes + 1 : flat ? prev.strikes : 0;
    const state: BrainLogAgent['state'] = strikes >= 3 ? 'cut' : strikes >= 2 ? 'watch' : 'active';
    log.agents[row.id] = {
      strikes,
      losingRuns: losing ? prev.losingRuns + 1 : 0,
      winningRuns: row.totalPnl > 0 ? prev.winningRuns + 1 : 0,
      lastPnl: row.totalPnl,
      lastWinRate: row.winRate,
      lastSeen: date,
      state,
    };
    if (state !== prev.state) {
      if (state === 'watch') pushLesson(log, date, 'bench', `Agent ${row.num} ${row.name} on watch: ${strikes} losing runs in a row. Its vote is down-weighted.`);
      else if (state === 'cut') pushLesson(log, date, 'bench', `Agent ${row.num} ${row.name} cut to a quarter vote after ${strikes} losing runs. It keeps paper-trading to earn parole.`);
      else if (prev.state !== 'active' && row.totalPnl > 0) pushLesson(log, date, 'note', `Agent ${row.num} ${row.name} back to active after a positive run (${inr(row.totalPnl)}).`);
    }
    const params = AGENTS.find((a) => a.id === row.id)?.params ?? {};
    const champ = log.champions[row.id];
    if (!champ || JSON.stringify(champ.params) !== JSON.stringify(params)) {
      log.champions[row.id] = {
        params,
        since: date,
        pnl: row.totalPnl,
        trades: row.trades,
        note: `adopted ${date}`,
      };
    } else {
      champ.pnl = row.totalPnl;
      champ.trades = row.trades;
    }
  }

  const top = board[0];
  const worst = [...board].sort((a, b) => a.totalPnl - b.totalPnl)[0];
  if (top) pushLesson(log, date, 'note', `Top agent this run: Agent ${top.num} ${top.name} at ${top.totalPnl >= 0 ? '+' : ''}${inr(top.totalPnl)}.`);
  if (worst) pushLesson(log, date, 'note', `Weakest agent this run: Agent ${worst.num} ${worst.name} at ${worst.totalPnl >= 0 ? '+' : ''}${inr(worst.totalPnl)}.`);

  for (const p of promotions) {
    log.challengers.push({ date, agentId: p.agentId, agentNum: p.agentNum, variant: p.variant, pnl: p.pnl, trades: p.trades, winRate: p.winRate, promoted: true });
    pushLesson(
      log,
      date,
      'promote',
      `PROMOTED Agent ${p.agentNum} parameters to ${JSON.stringify(p.variant)} — ${inr(p.pnl)} over ${p.trades} trips (${p.winRate ?? '—'}% win) beat the incumbent.`,
    );
    const champ = log.champions[p.agentId];
    if (champ) {
      champ.params = { ...champ.params, ...p.variant };
      champ.since = date;
      champ.pnl = p.pnl;
      champ.trades = p.trades;
      champ.note = `promoted ${date}`;
    }
  }
  log.challengers = log.challengers.slice(-80);

  // ---- mistake ledger -----------------------------------------------------
  // Every losing round trip is kept with its agent, symbol and exit reason.
  // The ledger, not a vibe, drives the next session's blocks. Before replacing
  // it, keep the repeat counts from the previous run so the UI can show
  // "0 re-entries now vs 5 before the rules".
  const previousMistakes = [...log.mistakes];
  const baselineSame = new Map<string, number>();
  const baselineSymbol = new Map<string, Set<string>>();
  for (const m of previousMistakes) {
    const key = `${m.date}|${m.agentId}|${m.symbol}`;
    baselineSame.set(key, (baselineSame.get(key) ?? 0) + 1);
    const symKey = `${m.date}|${m.symbol}`;
    const set = baselineSymbol.get(symKey) ?? new Set<string>();
    set.add(m.agentId);
    baselineSymbol.set(symKey, set);
  }
  log.repeatBaseline = previousMistakes.length
    ? {
        date: previousMistakes[0]?.date ?? '',
        repeatSame: [...baselineSame.values()].reduce((s, n) => s + Math.max(0, n - 1), 0),
        repeatDuplicate: [...baselineSymbol.values()].reduce((s, set) => s + Math.max(0, set.size - 1), 0),
        lateEod: previousMistakes.filter((m) => m.exitClass === 'eod').length,
      }
    : null;

  const mistakeKey = (m: Mistake): string => `${m.date}|${m.agentId}|${m.symbol}|${m.time}|${m.pnl}|${m.exitClass}`;
  const byKey = new Map(log.mistakes.map((m) => [mistakeKey(m), m]));
  for (const d of days) {
    for (const a of d.agents) {
      for (const t of a.trades) {
        if (t.side !== 'SELL' || t.pnl >= 0) continue;
        const m: Mistake = {
          date: d.date,
          agentId: a.id,
          agentNum: a.num,
          symbol: t.symbol,
          exitClass: t.exitClass,
          pnl: t.pnl,
          time: t.time,
          note: t.exitClass === 'eod' ? 'never reached target before 15:15' : t.exitClass,
          ...(t.setup ? { setup: t.setup } : {}),
        };
        byKey.set(mistakeKey(m), m);
      }
    }
  }
  log.mistakes = [...byKey.values()]
    .sort((a, b) => (a.date === b.date ? (a.time < b.time ? 1 : -1) : a.date < b.date ? 1 : -1))
    .slice(0, 160);

  // ---- setup memory --------------------------------------------------------
  // Remember every round trip with the tape it was taken on, winners included.
  // The feature leaderboard is recomputed from this rolling memory, so it grows
  // across runs without ever double-counting a session.
  const remembered = new Map(log.trips.map((t) => [tripKey(t), t]));
  for (const t of collectTrips(days)) remembered.set(tripKey(t), t);
  log.trips = [...remembered.values()]
    .sort((a, b) => (a.date === b.date ? (a.exitTime < b.exitTime ? 1 : -1) : a.date < b.date ? 1 : -1))
    .slice(0, 500);
  log.featureEdges = buildFeatureEdges(log.trips);
  log.agentEdges = buildAgentEdges(log.trips);

  // A bot's own losing tape matters more than the league average: one agent may
  // keep buying midday below VWAP while another makes money on the same tape.
  const agentWeak: { agent: AgentCfg; edge: FeatureStat }[] = [];
  for (const [agentId, rows] of Object.entries(log.agentEdges)) {
    const a = AGENTS.find((x) => x.id === agentId);
    if (!a) continue;
    for (const e of informativeEdges(rows)) {
      if (e.n >= 5 && (e.winRate ?? 100) <= 35 && e.avgPnl < 0) agentWeak.push({ agent: a, edge: e });
    }
  }
  agentWeak.sort((a, b) => (a.edge.winRate ?? 0) - (b.edge.winRate ?? 0) || a.edge.avgPnl - b.edge.avgPnl);
  for (const { agent, edge } of agentWeak.slice(0, 2)) {
    pushLesson(
      log,
      date,
      'stop',
      `Agent ${agent.num} ${agent.name} keeps losing on ${edge.value} — ${edge.winRate}% win over ${edge.n} of its own trips (${inr(edge.avgPnl)} average). That tape is now down-weighted for this bot specifically.`,
    );
  }

  const strong = informativeEdges(log.featureEdges)
    .filter((e) => e.n >= 8 && (e.winRate ?? 0) >= 60 && e.avgPnl > 0)
    .sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0) || b.avgPnl - a.avgPnl);
  for (const e of strong.slice(0, 2)) {
    pushLesson(
      log,
      date,
      'note',
      `Winning tape: ${e.value} — ${e.winRate}% win over ${e.n} remembered trips (${inr(e.avgPnl)} average). The brain ranks this setup higher next session.`,
    );
  }
  const weak = informativeEdges(log.featureEdges)
    .filter((e) => e.n >= 8 && (e.winRate ?? 100) <= 35 && e.avgPnl < 0)
    .sort((a, b) => (a.winRate ?? 0) - (b.winRate ?? 0) || a.avgPnl - b.avgPnl);
  for (const e of weak.slice(0, 2)) {
    pushLesson(
      log,
      date,
      'stop',
      `Repeat-loss tape: ${e.value} — ${e.winRate}% win over ${e.n} remembered trips (${inr(e.avgPnl)} average). Entries matching it are down-weighted.`,
    );
  }
  const recentWin = log.trips.find((t) => t.pnl > 0 && t.setup);
  if (recentWin) {
    const f = recentWin.setup;
    pushLesson(
      log,
      date,
      'note',
      `Remembered win: Agent ${recentWin.agentNum} ${recentWin.name} made ${inr(recentWin.pnl)} on ${recentWin.symbol} — ${f.rsi}, ${f.trend}, ${f.macd}, ${f.vwap}, ${f.volume}, ${f.time}.`,
    );
  }

  const windowDates = new Set(days.map((d) => d.date));
  const recent = log.mistakes.filter((m) => windowDates.has(m.date));
  const entryCutoff: Record<string, number> = {};
  const symbolAvoid: Record<string, string[]> = {};
  for (const a of AGENTS) {
    const mine = recent.filter((m) => m.agentId === a.id);
    const eod = mine.filter((m) => m.exitClass === 'eod').length;
    if (eod >= 5) entryCutoff[a.id] = 13 * 60;
    else if (eod >= 3) entryCutoff[a.id] = 13 * 60 + 30;
    const bySymbol = new Map<string, number>();
    for (const m of mine) bySymbol.set(m.symbol, (bySymbol.get(m.symbol) ?? 0) + 1);
    const blocked = [...bySymbol.entries()].filter(([, n]) => n >= 2).map(([s]) => s).slice(0, 12);
    if (blocked.length) symbolAvoid[a.id] = blocked;
  }
  for (const [id, cutoff] of Object.entries(entryCutoff)) {
    const a = AGENTS.find((x) => x.id === id);
    if (!a) continue;
    const prev = log.entryCutoff[id];
    if (prev !== cutoff) {
      const label = cutoff === 13 * 60 ? '13:00' : '13:30';
      pushLesson(log, date, 'bench', `Agent ${a.num} ${a.name} entry cutoff moved to ${label} after repeated 15:15 square-off losses.`);
    }
  }
  for (const [id, syms] of Object.entries(symbolAvoid)) {
    const a = AGENTS.find((x) => x.id === id);
    if (!a) continue;
    for (const s of syms) {
      if ((log.symbolAvoid[id] ?? []).includes(s)) continue;
      pushLesson(log, date, 'bench', `Agent ${a.num} ${a.name} blocked from ${s} for the next session — it lost on it at least twice in the window.`);
    }
  }
  log.entryCutoff = entryCutoff;
  log.symbolAvoid = symbolAvoid;

  // ---- health metrics -----------------------------------------------------
  const metricByDate = new Map(log.metrics.map((m) => [m.date, m]));
  for (const d of days) metricByDate.set(d.date, metricForDay(d));
  log.metrics = [...metricByDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-30);
  log.research = RESEARCH_RULES;

  const latest = log.metrics[log.metrics.length - 1];
  if (latest && latest.repeatSame + latest.repeatDuplicate + latest.lateEod > 0) {
    pushLesson(
      log,
      date,
      'note',
      `Repeat audit ${latest.date}: ${latest.repeatSame} same-agent re-entries, ${latest.repeatDuplicate} duplicate-symbol losses, ${latest.lateEod} late EOD losses — the new cooldown/symbol rules block these next session.`,
    );
  }
}

// ---- main -------------------------------------------------------------------

async function main(): Promise<void> {
  const symbols = (process.env.PAPER_AGENT_UNIVERSE ?? SEED.map((s) => s.symbol).join(','))
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const unique = [...new Set(symbols)];

  const brainLog = loadBrainLog();
  applyChampions(brainLog);
  applyBrainRules(brainLog);
  const patternMap = loadPatternMatches();

  const sessionLimit = LIVE_ONLY ? 1 : SESSIONS;
  const fetchRange = LIVE_ONLY ? '2d' : `${SESSIONS + 2}d`;
  console.log(
    `paper-agents: ${unique.length} symbols · ${AGENTS.length} agents · ₹${CAPITAL_PER_AGENT}/agent · ` +
      `${LIVE_ONLY ? 'LIVE session' : `${sessionLimit} sessions`}${SWEEP ? ' · parameter sweep' : ''} · runs=${brainLog.runs}`,
  );

  let cursor = 0;
  const fetched: { symbol: string; bars: Bar[] }[] = [];
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= unique.length) return;
      const symbol = unique[idx];
      const bars = await intradayBars(symbol, fetchRange);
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
    .slice(-sessionLimit);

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
  applyPersistentBrain(rt, brainLog);
  applyLearnedEdges(rt, brainLog);

  const now = Date.now();
  const days: DayFile[] = [];
  const contexts: DayCtx[] = [];
  const avoidByAgent = new Map<string, Set<string>>();
  for (const [id, syms] of Object.entries(brainLog.symbolAvoid)) {
    if (syms.length) avoidByAgent.set(id, new Set(syms.map((s) => s.toUpperCase())));
  }
  const agentRank = (id: string): number => {
    // Pattern agents get first refusal on the live chart-pattern matches;
    // otherwise the older agents consume the name under the one-per-symbol cap.
    if (id === 'agent-11' || id === 'agent-12' || id === 'agent-13') return 4;
    const state = brainLog.agents[id]?.state;
    return state === 'active' ? 3 : state === 'watch' ? 2 : state === 'cut' ? 1 : 2;
  };
  const replayOrder = [...AGENTS].sort(
    (a, b) =>
      agentRank(b.id) - agentRank(a.id) ||
      (brainLog.agents[b.id]?.lastPnl ?? 0) - (brainLog.agents[a.id]?.lastPnl ?? 0),
  );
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
    contexts.push(ctx);
    // League-wide cap: the best-ranked agents get first pick, and no more than
    // MAX_LEAGUE_NAMESAKE agents can pile into one name on the same day.
    const leagueUses = new Map<string, number>();
    const league = makeLeagueRuntime();
    const useAvoid = LIVE_ONLY || date === dates[dates.length - 1];

    // Portfolio risk overlay: after a bad session the book does not repeat the
    // same full-size bet. Two consecutive red sessions cut to the two most
    // trusted agents; one bad session cuts to the top three.
    const history = brainLog.metrics.filter((m) => m.date < date).sort((a, b) => (a.date < b.date ? -1 : 1));
    const priorPnl = days.length ? days[days.length - 1].totalPnl : history.at(-1)?.pnl ?? 0;
    const prior2Pnl = days.length > 1 ? days[days.length - 2].totalPnl : history.at(-2)?.pnl ?? 0;
    const consecutive = priorPnl < 0 && prior2Pnl < 0;
    const riskMode: 'normal' | 'defensive' | 'cooloff' =
      consecutive ? 'cooloff' : priorPnl < 0 ? 'defensive' : 'normal';
    const allowedCount = riskMode === 'cooloff' ? 2 : riskMode === 'defensive' ? 3 : AGENTS.length;
    const regularAgents = replayOrder.filter((a) => a.family !== 'pattern');
    const patternAgents = replayOrder.filter((a) => a.family === 'pattern');
    // Pattern agents are a separate research book: the defensive cut reduces
    // the regular strategies, but does not switch off the chart-pattern test.
    const allowed = new Set([
      ...regularAgents.slice(0, allowedCount).map((a) => a.id),
      ...(LIVE_ONLY ? patternAgents.map((a) => a.id) : []),
    ]);
    const riskNote =
      riskMode === 'normal'
        ? ''
        : `Benched by ${riskMode} risk mode — prior session ${inr(priorPnl)}${consecutive ? ` and ${inr(prior2Pnl)}` : ''}.`;
    const patternLive = LIVE_ONLY && date === dayOf(now);
    const agents = replayOrder.map((a) =>
      !allowed.has(a.id)
        ? flatAgentDay(a, riskNote)
        : a.family === 'pattern' && !patternLive
          ? flatAgentDay(a, 'Pattern agent — trades only the live Technical Charts feed.')
          : replayAgent(a, ctx, rt, patternLive, useAvoid ? avoidByAgent.get(a.id) : undefined, leagueUses, league, patternMap),
    );
    agents.sort((a, b) => a.num - b.num);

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
      riskMode,
      agents,
      repeats: league.repeats,
    });
    console.log(
      `  ${date}: total ${totalPnl >= 0 ? '+' : ''}${inr(totalPnl)} · ` +
        agents.map((a) => `${a.num}:${a.dayPnl >= 0 ? '+' : ''}${Math.round(a.dayPnl)}`).join(' '),
    );
  }

  // Live runs replace only today's card. Full runs replay the short window.
  // Both fold into the published history so older sessions stay on the page.
  // The leaderboard and brain still score only that short window.
  const previous = loadPreviousStore();
  if (!LIVE_ONLY) carryPatternLiveResults(days, previous?.days);
  const archived = retainHistory(previous?.days, days, HISTORY_KEEP);
  const chrono = [...archived].slice(0, SCORE_WINDOW).reverse();

  const board = leaderboard(chrono);
  const brain = buildBrain(chrono, board);

  // Nightly parameter sweep: try a few known variants per strategy, promote a
  // challenger only when it beats the incumbent by a real margin over at least
  // three round trips. Live runs skip this and use the last promoted params.
  const promotions: {
    agentId: string;
    agentNum: number;
    variant: Record<string, number>;
    pnl: number;
    trades: number;
    winRate: number | null;
  }[] = [];
  if (SWEEP) {
    const sweepDate = chrono[chrono.length - 1]?.date ?? dayOf(now);
    for (const [agentId, variants] of Object.entries(SWEEP_VARIANTS)) {
      const agent = AGENTS.find((a) => a.id === agentId);
      const incumbent = board.find((b) => b.id === agentId);
      if (!agent || !incumbent) continue;
      let best: { variant: Record<string, number>; pnl: number; trades: number; winRate: number | null } | null = null;
      for (const variant of variants) {
        const cfg: AgentCfg = { ...agent, params: { ...agent.params, ...variant } };
        let pnl = 0;
        let trades = 0;
        let wins = 0;
        for (const ctx of contexts.slice(-SCORE_WINDOW)) {
          const d = replayAgent(cfg, ctx, rt);
          pnl += d.realizedPnl;
          trades += d.roundTrips;
          wins += d.wins;
        }
        pnl = r2(pnl);
        const winRate = trades > 0 ? Math.round((wins / trades) * 100) : null;
        brainLog.challengers.push({
          date: sweepDate,
          agentId,
          agentNum: agent.num,
          variant,
          pnl,
          trades,
          winRate,
          promoted: false,
        });
        if (!best || pnl > best.pnl) best = { variant, pnl, trades, winRate };
      }
      if (best && best.trades >= 3 && best.pnl > incumbent.totalPnl + 40) {
        promotions.push({ agentId, agentNum: agent.num, ...best });
        console.log(
          `  sweep: Agent ${agent.num} promoted ${JSON.stringify(best.variant)} · ${inr(best.pnl)} vs incumbent ${inr(incumbent.totalPnl)}`,
        );
      } else if (best) {
        console.log(
          `  sweep: Agent ${agent.num} keeps current params · best challenger ${inr(best.pnl)} vs ${inr(incumbent.totalPnl)}`,
        );
      }
    }
    brainLog.challengers = brainLog.challengers.slice(-80);
  }

  // Full/market-hours runs advance the persistent memory; the 15-minute live
  // workflow only refreshes prices so it does not spam the lesson log.
  if (!LIVE_ONLY) {
    updateBrainLog(brainLog, chrono, board, promotions);
    saveBrainLog(brainLog);
  } else if (archived[0]) {
    // Live runs do not change strikes or cutoffs, but the health panel must
    // reflect the live pattern-agent P&L too.
    const liveMetric = metricForDay(archived[0]);
    brainLog.metrics = [...brainLog.metrics.filter((m) => m.date !== liveMetric.date), liveMetric]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .slice(-30);
    saveBrainLog(brainLog);
  }

  const store: Store = {
    ts: new Date().toISOString(),
    config: {
      capitalPerAgent: CAPITAL_PER_AGENT,
      totalCapital: CAPITAL_PER_AGENT * AGENTS.length,
      stopLossPct: SL_PCT,
      takeProfitPct: TP_PCT,
      trailArmPct: TRAIL_ARM_PCT,
      trailGivebackPct: TRAIL_GIVEBACK_PCT,
      sessions: archived.length,
      patternFeedGeneratedAt,
      agents: AGENTS,
      note: `Thirteen independent agents. Each starts every session with ₹${CAPITAL_PER_AGENT.toLocaleString('en-IN')}; each trade is capped at a ${(SL_PCT * 100).toFixed(0)}% hard stop.`,
      costNote: 'Simulated fills: 0.05% slippage per side. Brokerage, STT, stamp duty, market impact and circuit limits are not modelled.',
    },
    today: archived[0] ?? null,
    days: archived,
    leaderboard: board,
    brain,
    evolution: {
      runs: brainLog.runs,
      lessons: brainLog.lessons.slice(-40),
      agents: brainLog.agents,
      champions: brainLog.champions,
      challengers: brainLog.challengers.slice(-20),
      mistakes: brainLog.mistakes.slice(0, 60),
      trips: brainLog.trips.slice(0, 60),
      featureEdges: brainLog.featureEdges.filter((e) => e.n >= 3).slice(0, 60),
      agentEdges: Object.fromEntries(
        Object.entries(brainLog.agentEdges).map(([id, rows]) => [id, rows.filter((e) => e.n >= 3).slice(0, 24)]),
      ),
      entryCutoff: brainLog.entryCutoff,
      symbolAvoid: brainLog.symbolAvoid,
      metrics: brainLog.metrics,
      research: brainLog.research,
      repeatBaseline: brainLog.repeatBaseline,
    },
  };

  mkdirSync(join(process.cwd(), 'frontend', 'public', 'paper'), { recursive: true });
  writeFileSync(join(process.cwd(), 'frontend', 'public', 'paper', 'agents.json'), JSON.stringify(store));
  console.log(
    `paper-agents: wrote agents.json · ${store.days.length} sessions · league P&L ${store.today?.totalPnl != null && store.today.totalPnl >= 0 ? '+' : ''}${store.today ? inr(store.today.totalPnl) : '—'} · ` +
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
