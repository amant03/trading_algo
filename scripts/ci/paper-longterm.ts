// Long-term chart-pattern paper book.
//
// The Technical Charts page lists daily-bar pattern matches with a trigger, a
// stop, a measured target and a confidence score. Those are positional setups
// (days to months), not intraday signals. This script tracks them as a paper
// book with three bots (Breakout / Reversal / Confluence), each starting with
// ₹10,000, and publishes frontend/public/paper/longterm.json.
//
// Pure step logic is exported so the unit test can replay entries, stops,
// targets and the confluence rule without touching the network or disk.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { legCharges } from './indian-costs.ts';

export const CAPITAL_PER_BOT = Number(process.env.PAPER_LONGTERM_CAPITAL ?? 10_000);
export const MIN_CONFIDENCE = Number(process.env.PAPER_LONGTERM_MIN_CONFIDENCE ?? 60);
export const BUY_ZONE_PCT = Number(process.env.PAPER_LONGTERM_BUY_ZONE_PCT ?? 0.06);
export const SLIPPAGE = 0.0005;
/** A nightly scan older than this many days must not open new positions. */
export const MAX_FEED_AGE_DAYS = Number(process.env.PAPER_LONGTERM_MAX_FEED_AGE_DAYS ?? 21);
const CLOSED_KEEP = Number(process.env.PAPER_LONGTERM_HISTORY ?? 200);
const WATCH_LIMIT = 120;

const r2 = (n: number): number => Math.round(n * 100) / 100;
const isoDate = (d: Date): string => d.toISOString().slice(0, 10);

export type LongTermBotGroup = 'continuation' | 'reversal' | 'any';

export interface LongTermBotCfg {
  num: number;
  id: string;
  name: string;
  strategy: string;
  group: LongTermBotGroup;
  tagline: string;
}

export const LONGTERM_BOTS: LongTermBotCfg[] = [
  {
    num: 11,
    id: 'longterm-breakout',
    name: 'Pattern Breakout',
    strategy: 'pattern_breakout',
    group: 'continuation',
    tagline: 'Continuation patterns: triangles, flags, pennants, cup-and-handle, channels.',
  },
  {
    num: 12,
    id: 'longterm-reversal',
    name: 'Pattern Reversal',
    strategy: 'pattern_reversal',
    group: 'reversal',
    tagline: 'Bullish reversals: double/triple bottoms, inverse head-and-shoulders, wedges, candlesticks.',
  },
  {
    num: 13,
    id: 'longterm-confluence',
    name: 'Pattern Confluence',
    strategy: 'pattern_confluence',
    group: 'any',
    tagline: 'Two bullish patterns on the same stock, or one match at 75%+ confidence.',
  },
];

export interface PatternMatchInput {
  symbol: string;
  name?: string;
  sector?: string;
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
  note?: string;
}

export interface PriceBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface LongTermPosition {
  key: string;
  botId: string;
  botName: string;
  symbol: string;
  name: string;
  patternId: string;
  pattern: string;
  family: string;
  confidence: number;
  qty: number;
  entryPrice: number;
  entryDate: string;
  openedAt: string;
  stop: number;
  target: number;
  lastPrice: number;
  lastDate: string;
  highWater: number;
  unrealized: number;
  unrealizedPct: number;
  entryFees: number;
  entryReason: string;
  note: string;
}

export interface LongTermClosed {
  key: string;
  botId: string;
  botName: string;
  symbol: string;
  name: string;
  patternId: string;
  pattern: string;
  family: string;
  confidence: number;
  qty: number;
  entryPrice: number;
  entryDate: string;
  exitPrice: number;
  exitDate: string;
  exitReason: 'target' | 'stop-loss';
  pnl: number;
  retPct: number;
  heldDays: number;
  fees: number;
  note: string;
}

export interface LongTermWatch {
  key: string;
  symbol: string;
  name: string;
  patternId: string;
  pattern: string;
  family: string;
  confidence: number;
  price: number;
  trigger: number;
  stop: number;
  target: number;
  rr: number | null;
  status: 'waiting' | 'buy-zone' | 'extended' | 'invalidated' | 'target-reached';
  statusLabel: string;
  distancePct: number;
  asOf: string;
  note: string;
  botIds: string[];
}

export interface LongTermBotState {
  id: string;
  num: number;
  name: string;
  strategy: string;
  group: LongTermBotGroup;
  tagline: string;
  allocated: number;
  cash: number;
  realizedPnl: number;
  unrealizedPnl: number;
  equity: number;
  totalPnl: number;
  totalRetPct: number;
  wins: number;
  losses: number;
  closedCount: number;
  winRate: number | null;
  open: LongTermPosition | null;
}

export interface LongTermState {
  ts: string;
  generatedAt: string;
  sourceGeneratedAt: string | null;
  asOf: string;
  config: {
    capitalPerBot: number;
    minConfidence: number;
    buyZonePct: number;
    note: string;
    costNote: string;
  };
  bots: LongTermBotState[];
  open: LongTermPosition[];
  watchlist: LongTermWatch[];
  closed: LongTermClosed[];
  summary: {
    bots: number;
    allocated: number;
    cash: number;
    openValue: number;
    equity: number;
    realizedPnl: number;
    unrealizedPnl: number;
    totalPnl: number;
    totalRetPct: number;
    openPositions: number;
    watching: number;
    closedTrades: number;
    wins: number;
    losses: number;
    winRate: number | null;
  };
}

export const LONGTERM_NOTE =
  'Three pattern bots trade the Technical Charts daily-bar setups as long-term paper positions: entry inside the trigger buy zone (trigger to +6%), pattern stop as invalidation, measured target as exit. No intraday square-off.';

export const LONGTERM_COST_NOTE =
  'Simulated delivery fills include 0.05% slippage per side and Indian delivery charges (STT, stamp duty, exchange, SEBI, GST, DP). Market impact and circuit limits are not modelled.';

function freshBot(cfg: LongTermBotCfg): LongTermBotState {
  const allocated = r2(CAPITAL_PER_BOT);
  return {
    id: cfg.id,
    num: cfg.num,
    name: cfg.name,
    strategy: cfg.strategy,
    group: cfg.group,
    tagline: cfg.tagline,
    allocated,
    cash: allocated,
    realizedPnl: 0,
    unrealizedPnl: 0,
    equity: allocated,
    totalPnl: 0,
    totalRetPct: 0,
    wins: 0,
    losses: 0,
    closedCount: 0,
    winRate: null,
    open: null,
  };
}

function eligibleForGroup(match: PatternMatchInput, group: LongTermBotGroup, symbolMatches: PatternMatchInput[]): boolean {
  if (match.direction !== 'bullish' || !(match.confidence >= MIN_CONFIDENCE)) return false;
  if (group === 'continuation') return match.family === 'continuation';
  if (group === 'reversal') return match.family === 'reversal' || match.family === 'candlestick';
  // Confluence: two bullish patterns on the same stock, or one very strong match.
  const bullish = symbolMatches.filter((m) => m.direction === 'bullish' && m.confidence >= MIN_CONFIDENCE);
  return bullish.length >= 2 || match.confidence >= 75;
}

function matchKey(m: PatternMatchInput): string {
  return `${m.symbol}|${m.patternId}|${m.asOf}`;
}

function daysBetween(a: string, b: string): number {
  const da = Date.parse(`${a}T00:00:00Z`);
  const db = Date.parse(`${b}T00:00:00Z`);
  if (!Number.isFinite(da) || !Number.isFinite(db)) return 0;
  return Math.max(0, Math.round((db - da) / 86_400_000));
}

function watchStatus(price: number, m: PatternMatchInput): { status: LongTermWatch['status']; label: string } {
  if (price <= m.stop) return { status: 'invalidated', label: 'Below stop - invalidated' };
  if (price >= m.target) return { status: 'target-reached', label: 'Target reached before entry' };
  if (price < m.trigger) return { status: 'waiting', label: 'Waiting for trigger' };
  if (price <= m.trigger * (1 + BUY_ZONE_PCT)) return { status: 'buy-zone', label: 'In the buy zone' };
  return { status: 'extended', label: 'Above buy zone - extended' };
}

function freshMatch(m: PatternMatchInput, now: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.asOf ?? '')) return true;
  const asOf = Date.parse(`${m.asOf}T00:00:00Z`);
  const today = Date.parse(`${now.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(asOf) || !Number.isFinite(today)) return true;
  const ageDays = (today - asOf) / 86_400_000;
  // Future scan dates are a feed error; too-old scans are stale and ignored.
  return ageDays >= -1 && ageDays <= MAX_FEED_AGE_DAYS;
}

function normalizePrev(prev: LongTermState | null): LongTermState {
  const bots = LONGTERM_BOTS.map((cfg) => {
    const found = prev?.bots?.find((b) => b.id === cfg.id);
    if (!found) return freshBot(cfg);
    return {
      ...freshBot(cfg),
      ...found,
      id: cfg.id,
      num: cfg.num,
      name: cfg.name,
      strategy: cfg.strategy,
      group: cfg.group,
      tagline: cfg.tagline,
      allocated: r2(found.allocated ?? CAPITAL_PER_BOT),
      cash: Number.isFinite(found.cash) ? found.cash : CAPITAL_PER_BOT,
      realizedPnl: Number.isFinite(found.realizedPnl) ? found.realizedPnl : 0,
      wins: found.wins ?? 0,
      losses: found.losses ?? 0,
      closedCount: found.closedCount ?? (found.wins ?? 0) + (found.losses ?? 0),
      open: found.open ?? null,
    };
  });
  return {
    ts: prev?.ts ?? '',
    generatedAt: prev?.generatedAt ?? '',
    sourceGeneratedAt: prev?.sourceGeneratedAt ?? null,
    asOf: prev?.asOf ?? '',
    config: prev?.config ?? { capitalPerBot: CAPITAL_PER_BOT, minConfidence: MIN_CONFIDENCE, buyZonePct: BUY_ZONE_PCT, note: LONGTERM_NOTE, costNote: LONGTERM_COST_NOTE },
    bots,
    open: prev?.open ?? [],
    watchlist: prev?.watchlist ?? [],
    closed: prev?.closed ?? [],
    summary: prev?.summary ?? {
      bots: bots.length, allocated: 0, cash: 0, openValue: 0, equity: 0, realizedPnl: 0, unrealizedPnl: 0,
      totalPnl: 0, totalRetPct: 0, openPositions: 0, watching: 0, closedTrades: 0, wins: 0, losses: 0, winRate: null,
    },
  };
}

export interface LongTermStepMeta {
  now?: string;
  generatedAt?: string;
  sourceGeneratedAt?: string | null;
  asOf?: string;
}

/**
 * Advance the long-term paper book one monitoring step.
 * `prices` maps symbol -> latest daily bar (high/low/close). A missing price
 * falls back to the pattern feed price for watching rows and the last mark
 * for open positions, so a transient quote failure never forces a fake exit.
 */
export function runLongTermStep(
  prev: LongTermState | null,
  matches: PatternMatchInput[],
  prices: Record<string, PriceBar>,
  meta: LongTermStepMeta = {},
): LongTermState {
  const now = meta.now ?? new Date().toISOString();
  const today = now.slice(0, 10);
  const state = normalizePrev(prev);
  const symbols = new Map<string, PatternMatchInput[]>();
  for (const m of matches) {
    if (!m?.symbol || !(m.confidence >= MIN_CONFIDENCE)) continue;
    if (!(m.trigger > 0) || !(m.stop > 0) || !(m.target > 0)) continue;
    if (m.direction !== 'bullish') continue;
    if (!freshMatch(m, now)) continue;
    const arr = symbols.get(m.symbol) ?? [];
    arr.push(m);
    symbols.set(m.symbol, arr);
  }

  const closedKeys = new Set(state.closed.map((c) => c.key));
  const openKeys = new Set(state.open.map((p) => p.key));
  const openSymbols = new Set(state.open.map((p) => p.symbol));
  const nextClosed: LongTermClosed[] = [...state.closed];

  for (const bot of state.bots) {
    const pos = bot.open;
    if (pos) {
      const bar = prices[pos.symbol];
      if (bar && bar.close > 0) {
        const stopHit = bar.low <= pos.stop;
        const targetHit = bar.high >= pos.target;
        if (stopHit || targetHit) {
          // Conservative ordering: if a single bar touches both, assume the stop first.
          const exitReason: 'target' | 'stop-loss' = stopHit ? 'stop-loss' : 'target';
          const rawExit = stopHit
            ? (bar.open > 0 && bar.open < pos.stop ? bar.open : pos.stop)
            : (bar.open > 0 && bar.open > pos.target ? bar.open : pos.target);
          const exitPrice = rawExit * (1 - SLIPPAGE);
          const exitFees = legCharges({ side: 'SELL', price: exitPrice, qty: pos.qty, product: 'delivery' }).total;
          const proceeds = pos.qty * exitPrice - exitFees;
          const entryCost = pos.qty * pos.entryPrice + pos.entryFees;
          const pnl = r2(proceeds - entryCost);
          const retPct = entryCost > 0 ? r2((pnl / entryCost) * 100) : 0;
          bot.cash = r2(bot.cash + proceeds);
          bot.realizedPnl = r2(bot.realizedPnl + pnl);
          if (pnl >= 0) bot.wins += 1;
          else bot.losses += 1;
          bot.closedCount += 1;
          nextClosed.push({
            key: pos.key,
            botId: bot.id,
            botName: bot.name,
            symbol: pos.symbol,
            name: pos.name,
            patternId: pos.patternId,
            pattern: pos.pattern,
            family: pos.family,
            confidence: pos.confidence,
            qty: pos.qty,
            entryPrice: r2(pos.entryPrice),
            entryDate: pos.entryDate,
            exitPrice: r2(exitPrice),
            exitDate: bar.date || today,
            exitReason,
            pnl,
            retPct,
            heldDays: daysBetween(pos.entryDate, bar.date || today),
            fees: r2(pos.entryFees + exitFees),
            note: pos.note,
          });
          bot.open = null;
        } else {
          pos.lastPrice = bar.close;
          pos.lastDate = bar.date || today;
          pos.highWater = Math.max(pos.highWater, bar.high || bar.close);
          const markValue = pos.qty * pos.lastPrice * (1 - SLIPPAGE) - pos.entryFees;
          pos.unrealized = r2(markValue - pos.qty * pos.entryPrice);
          pos.unrealizedPct = pos.entryPrice > 0 ? r2((pos.unrealized / (pos.qty * pos.entryPrice)) * 100) : 0;
        }
      }
      // If no price was returned, keep the previous mark untouched.
    }

    // Entry scan: one open position per bot, one bot per symbol.
    if (!bot.open) {
      const candidates: { m: PatternMatchInput; price: number }[] = [];
      for (const [symbol, list] of symbols) {
        if (openSymbols.has(symbol)) continue;
        for (const m of list) {
          const key = matchKey(m);
          if (closedKeys.has(key) || openKeys.has(key)) continue;
          if (!eligibleForGroup(m, bot.group, list)) continue;
          const bar = prices[symbol];
          const price = bar && bar.close > 0 ? bar.close : m.price;
          if (!(price > 0)) continue;
          candidates.push({ m, price });
        }
      }
      candidates.sort((a, b) => b.m.confidence - a.m.confidence || a.m.symbol.localeCompare(b.m.symbol));
      for (const { m, price } of candidates) {
        const key = matchKey(m);
        if (closedKeys.has(key) || openKeys.has(key) || openSymbols.has(m.symbol)) continue;
        if (!(price >= m.trigger && price <= m.trigger * (1 + BUY_ZONE_PCT))) continue;
        if (!(price > m.stop)) continue;
        const entryPrice = price * (1 + SLIPPAGE);
        let qty = Math.floor((bot.cash * 0.98) / entryPrice);
        if (qty < 1) continue;
        let entryFees = legCharges({ side: 'BUY', price: entryPrice, qty, product: 'delivery' }).total;
        while (qty > 0 && qty * entryPrice + entryFees > bot.cash) {
          qty -= 1;
          entryFees = legCharges({ side: 'BUY', price: entryPrice, qty, product: 'delivery' }).total;
        }
        if (qty < 1) continue;
        const entryDate = prices[m.symbol]?.date || m.asOf || today;
        bot.cash = r2(bot.cash - qty * entryPrice - entryFees);
        bot.open = {
          key,
          botId: bot.id,
          botName: bot.name,
          symbol: m.symbol,
          name: m.name || m.symbol,
          patternId: m.patternId,
          pattern: m.pattern,
          family: m.family,
          confidence: m.confidence,
          qty,
          entryPrice: r2(entryPrice),
          entryDate,
          openedAt: now,
          stop: m.stop,
          target: m.target,
          lastPrice: price,
          lastDate: entryDate,
          highWater: price,
          unrealized: 0,
          unrealizedPct: 0,
          entryFees: r2(entryFees),
          entryReason: `${m.pattern} ${m.confidence}% - bought inside the trigger zone at ${r2(price)}; stop ${m.stop}, target ${m.target}`,
          note: m.note ?? '',
        };
        openKeys.add(key);
        openSymbols.add(m.symbol);
        const entryCost = qty * entryPrice + entryFees;
        const mark = qty * price * (1 - SLIPPAGE) - entryFees;
        bot.open.unrealized = r2(mark - qty * entryPrice);
        bot.open.unrealizedPct = entryCost > 0 ? r2((bot.open.unrealized / entryCost) * 100) : 0;
        break;
      }
    }
  }

  const bots = state.bots.map((bot) => {
    const pos = bot.open;
    const unrealized = pos ? pos.unrealized : 0;
    const cash = r2(bot.cash);
    // Equity values open stock at the last mark net of estimated exit costs.
    let openValue = 0;
    if (pos) {
      const sellFees = legCharges({ side: 'SELL', price: pos.lastPrice, qty: pos.qty, product: 'delivery' }).total;
      openValue = r2(pos.qty * pos.lastPrice * (1 - SLIPPAGE) - sellFees);
    }
    const equity = r2(cash + openValue);
    const totalPnl = r2(equity - bot.allocated);
    return {
      ...bot,
      cash,
      unrealizedPnl: r2(unrealized),
      equity,
      totalPnl,
      totalRetPct: bot.allocated > 0 ? r2((totalPnl / bot.allocated) * 100) : 0,
      winRate: bot.wins + bot.losses > 0 ? Math.round((bot.wins / (bot.wins + bot.losses)) * 100) : null,
    };
  });

  const open = bots.flatMap((b) => (b.open ? [b.open] : []));
  const closed = nextClosed.slice(-CLOSED_KEEP).sort((a, b) => (b.exitDate < a.exitDate ? -1 : b.exitDate > a.exitDate ? 1 : 0));

  const watchlist: LongTermWatch[] = [];
  for (const [symbol, list] of symbols) {
    const bar = prices[symbol];
    for (const m of list) {
      const key = matchKey(m);
      if (closedKeys.has(key) || openKeys.has(key)) continue;
      const price = bar && bar.close > 0 ? bar.close : m.price;
      if (!(price > 0)) continue;
      const st = watchStatus(price, m);
      const risk = m.trigger - m.stop;
      const reward = m.target - m.trigger;
      const botIds = LONGTERM_BOTS.filter((cfg) => eligibleForGroup(m, cfg.group, list)).map((cfg) => cfg.id);
      if (!botIds.length) continue;
      watchlist.push({
        key,
        symbol: m.symbol,
        name: m.name || m.symbol,
        patternId: m.patternId,
        pattern: m.pattern,
        family: m.family,
        confidence: m.confidence,
        price: r2(price),
        trigger: m.trigger,
        stop: m.stop,
        target: m.target,
        rr: risk > 0 && reward > 0 ? Math.round((reward / risk) * 10) / 10 : null,
        status: st.status,
        statusLabel: st.label,
        distancePct: m.trigger > 0 ? r2(((price / m.trigger) - 1) * 100) : 0,
        asOf: m.asOf,
        note: m.note ?? '',
        botIds,
      });
    }
  }
  watchlist.sort((a, b) => b.confidence - a.confidence || a.symbol.localeCompare(b.symbol));

  const cash = r2(bots.reduce((s, b) => s + b.cash, 0));
  const openValue = r2(bots.reduce((s, b) => s + (b.equity - b.cash), 0));
  const equity = r2(bots.reduce((s, b) => s + b.equity, 0));
  const allocated = r2(bots.reduce((s, b) => s + b.allocated, 0));
  const realizedPnl = r2(bots.reduce((s, b) => s + b.realizedPnl, 0));
  const unrealizedPnl = r2(bots.reduce((s, b) => s + b.unrealizedPnl, 0));
  const wins = bots.reduce((s, b) => s + b.wins, 0);
  const losses = bots.reduce((s, b) => s + b.losses, 0);
  const totalPnl = r2(equity - allocated);

  return {
    ts: now,
    generatedAt: meta.generatedAt ?? now,
    sourceGeneratedAt: meta.sourceGeneratedAt ?? state.sourceGeneratedAt,
    asOf: meta.asOf ?? (state.asOf || today),
    config: {
      capitalPerBot: CAPITAL_PER_BOT,
      minConfidence: MIN_CONFIDENCE,
      buyZonePct: BUY_ZONE_PCT,
      note: LONGTERM_NOTE,
      costNote: LONGTERM_COST_NOTE,
    },
    bots,
    open,
    watchlist: watchlist.slice(0, WATCH_LIMIT),
    closed,
    summary: {
      bots: bots.length,
      allocated,
      cash,
      openValue,
      equity,
      realizedPnl,
      unrealizedPnl,
      totalPnl,
      totalRetPct: allocated > 0 ? r2((totalPnl / allocated) * 100) : 0,
      openPositions: open.length,
      watching: watchlist.length,
      closedTrades: wins + losses,
      wins,
      losses,
      winRate: wins + losses > 0 ? Math.round((wins / (wins + losses)) * 100) : null,
    },
  };
}

// ---- live runner ------------------------------------------------------------

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36';
const PATTERN_FILE = process.env.PAPER_LONGTERM_PATTERNS ?? join(process.cwd(), 'frontend', 'public', 'chart-patterns.json');
const STATE_FILE = process.env.PAPER_LONGTERM_FILE ?? join(process.cwd(), 'frontend', 'public', 'paper', 'longterm.json');

function loadPrevState(): LongTermState | null {
  if (!existsSync(STATE_FILE)) return null;
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8')) as LongTermState;
  } catch {
    return null;
  }
}

function loadPatterns(): { matches: PatternMatchInput[]; generatedAt: string | null; asOf: string | null } {
  if (!existsSync(PATTERN_FILE)) return { matches: [], generatedAt: null, asOf: null };
  try {
    const raw = JSON.parse(readFileSync(PATTERN_FILE, 'utf8')) as { matches?: PatternMatchInput[]; generatedAt?: string };
    const matches = Array.isArray(raw.matches) ? raw.matches : [];
    const dates = matches.map((m) => m.asOf).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '')).sort();
    return {
      matches,
      generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : null,
      asOf: dates.length ? dates[dates.length - 1] : null,
    };
  } catch {
    return { matches: [], generatedAt: null, asOf: null };
  }
}

async function fetchDailyBar(symbol: string): Promise<PriceBar | null> {
  for (const suffix of ['.NS', '.BO']) {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol + suffix)}?interval=1d&range=5d`;
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        chart?: { result?: Array<{ timestamp?: number[]; indicators?: { quote?: Array<{ open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[] }> } }> };
      };
      const result = json.chart?.result?.[0];
      const ts = result?.timestamp ?? [];
      const q = result?.indicators?.quote?.[0];
      for (let i = ts.length - 1; i >= 0; i -= 1) {
        const open = q?.open?.[i];
        const high = q?.high?.[i];
        const low = q?.low?.[i];
        const close = q?.close?.[i];
        if (![open, high, low, close].every((v) => typeof v === 'number' && Number.isFinite(v) && (v as number) > 0)) continue;
        return {
          date: isoDate(new Date(ts[i] * 1000)),
          open: open as number,
          high: high as number,
          low: low as number,
          close: close as number,
        };
      }
    } catch {
      // try the BSE suffix next
    }
  }
  return null;
}

async function fetchPrices(symbols: string[]): Promise<Record<string, PriceBar>> {
  const out: Record<string, PriceBar> = {};
  let cursor = 0;
  const workers = Array.from({ length: Math.min(8, symbols.length) }, async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= symbols.length) return;
      const sym = symbols[idx];
      const bar = await fetchDailyBar(sym);
      if (bar) out[sym] = bar;
    }
  });
  await Promise.all(workers);
  return out;
}

async function main(): Promise<void> {
  const prev = loadPrevState();
  const feed = loadPatterns();
  const symbols = new Set<string>();
  for (const m of feed.matches) if (m?.symbol) symbols.add(m.symbol);
  for (const p of prev?.open ?? []) if (p?.symbol) symbols.add(p.symbol);
  if (!symbols.size) {
    console.error('paper-longterm: chart-patterns feed is empty or missing - leaving the previous file untouched');
    process.exitCode = 1;
    return;
  }
  const prices = await fetchPrices([...symbols]);
  const state = runLongTermStep(prev, feed.matches, prices, {
    generatedAt: new Date().toISOString(),
    sourceGeneratedAt: feed.generatedAt,
    asOf: feed.asOf ?? undefined,
  });
  mkdirSync(join(process.cwd(), 'frontend', 'public', 'paper'), { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(state));
  console.log(
    `paper-longterm: ${feed.matches.length} matches · ${state.summary.openPositions} open · ` +
      `${state.summary.watching} watching · ${state.summary.closedTrades} closed · ` +
      `equity ₹${state.summary.equity.toLocaleString('en-IN')} (${state.summary.totalPnl >= 0 ? '+' : ''}₹${state.summary.totalPnl.toLocaleString('en-IN')})`,
  );
}

const invokedDirectly = process.argv[1] != null && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main().catch((err) => {
    console.error('paper-longterm failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
