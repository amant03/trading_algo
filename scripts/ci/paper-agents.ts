import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { pathToFileURL } from 'url';
import { join } from 'path';
import {
  AGENTS,
  CAPITAL_PER_AGENT,
  SESSIONS,
  POOL_SIZE,
  UA,
  SCORE_WINDOW,
  HISTORY_KEEP,
  SWEEP_VARIANTS,
  PAPER_UNIVERSE,
  intradayBars,
  dailyBars,
  fetchNifty,
  makeBrainRuntime,
  parseBrainLog,
  parseNewsArtifact,
  parsePatternArtifact,
  applyChampions,
  applyBrainRules,
  applyPersistentBrain,
  applyLearnedEdges,
  runLeagueReplay,
  retainHistory,
  carryPatternLiveResults,
  leaderboard,
  buildBrain,
  freshBooks,
  stepAgentDay,
  allocFor,
  dayIntradayTotal,
  dayOf,
  inr,
  r2,
  type Bar,
  type DayFile,
  type Store,
  type BrainLog,
  type BrainRuntime,
  type AgentCfg,
  type ReplayShared,
  type PatternMatch,
  type NewsItem,
  SL_PCT,
  TP_PCT,
  TRAIL_ARM_PCT,
  TRAIL_GIVEBACK_PCT,
  FEATURE_LABEL,
  RESEARCH_RULES,
  pushLesson,
  type LessonTrip,
  type Trade,
  type FeatureStat,
  type SetupFeatures,
  type BrainMetric,
  type BrainLogAgent,
  type Mistake,
} from '../../frontend/api/live.ts';
import { loadSectorRegime } from './sector-regime.js';

export * from '../../frontend/api/live.ts';

const LIVE_ONLY = process.env.PAPER_AGENT_LIVE_ONLY === '1';
const SWEEP = !LIVE_ONLY && process.env.PAPER_AGENT_SWEEP === '1';

const BRAIN_LOG_FILE = join(process.cwd(), 'frontend', 'public', 'paper', 'agent-brain.json');
const AGENTS_FILE = join(process.cwd(), 'frontend', 'public', 'paper', 'agents.json');
const PATTERN_FILE = join(process.cwd(), 'frontend', 'public', 'chart-patterns.json');
let patternFeedGeneratedAt: string | null = null;

export async function fetchJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}


function loadBrain(): BrainRuntime {
  const file = join(process.cwd(), 'frontend', 'public', 'paper', 'learning.json');
  let raw: unknown = null;
  try {
    if (existsSync(file)) raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    raw = null;
  }
  return makeBrainRuntime({ learning: raw, sector: loadSectorRegime() });
}

async function loadNews(): Promise<Map<string, NewsItem[]>> {
  const file = join(process.cwd(), 'frontend', 'public', 'news.json');
  let raw: unknown = null;
  try {
    if (existsSync(file)) raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    raw = null;
  }
  if (!raw) raw = await fetchJson<unknown>(`https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/news.json`, null);
  return parseNewsArtifact(raw);
}



function loadBrainLog(): BrainLog {
  const fresh = parseBrainLog(null);
  try {
    if (!existsSync(BRAIN_LOG_FILE)) return fresh;
    return parseBrainLog(JSON.parse(readFileSync(BRAIN_LOG_FILE, 'utf8')));
  } catch {
    return fresh;
  }
}

function saveBrainLog(log: BrainLog): void {
  log.updatedAt = new Date().toISOString();
  mkdirSync(join(process.cwd(), 'frontend', 'public', 'paper'), { recursive: true });
  writeFileSync(BRAIN_LOG_FILE, JSON.stringify(log));
}

function loadPatternMatches(): Map<string, PatternMatch[]> {
  try {
    if (!existsSync(PATTERN_FILE)) return new Map();
    const raw = JSON.parse(readFileSync(PATTERN_FILE, 'utf8'));
    const parsed = parsePatternArtifact(raw);
    patternFeedGeneratedAt = parsed.generatedAt;
    return parsed.matches;
  } catch {
    return new Map();
  }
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

/** Pair each exit with its entry so a round trip carries the entry tape.
 *  Pairing is per symbol + direction + horizon and carries across days, so
 *  swing/trend trips opened on an earlier session still pair with their exit. */
export function collectTrips(days: DayFile[], onlyHorizon?: 'intraday' | 'swing' | 'trend'): LessonTrip[] {
  const out: LessonTrip[] = [];
  const chrono = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  const agentIds = [...new Set(chrono.flatMap((d) => d.agents.map((a) => a.id)))];
  for (const agentId of agentIds) {
    const open = new Map<string, { trade: Trade; date: string }[]>();
    for (const d of chrono) {
      const a = d.agents.find((x) => x.id === agentId);
      if (!a) continue;
      const sourceTrades = onlyHorizon
        ? a.trades.filter((t) => (t.horizon ?? 'intraday') === onlyHorizon)
        : a.trades;
      const trades = [...sourceTrades].sort((x, y) => {
        if (x.time !== y.time) return x.time < y.time ? -1 : 1;
        const xe = x.exitClass === 'entry' ? 1 : 0;
        const ye = y.exitClass === 'entry' ? 1 : 0;
        return xe - ye;
      });
      for (const t of trades) {
        const dirSign = t.dir ?? (t.side === 'SELL' && t.exitClass === 'entry' ? -1 : 1);
        const horizon = t.horizon ?? 'intraday';
        const key = `${t.symbol}|${dirSign}|${horizon}`;
        if (t.exitClass === 'entry') {
          const arr = open.get(key) ?? [];
          arr.push({ trade: t, date: d.date });
          open.set(key, arr);
          continue;
        }
        const entry = open.get(key)?.pop();
        if (!entry) continue;
        const setup = entry.trade.setup ?? t.setup;
        if (!setup) continue;
        const dayGap = Math.round(
          (Date.parse(`${d.date}T00:00:00Z`) - Date.parse(`${entry.date}T00:00:00Z`)) / 86_400_000,
        );
        const mins = minutesBetween(entry.trade.time, t.time);
        out.push({
          date: d.date,
          agentId: a.id,
          agentNum: a.num,
          name: a.name,
          strategy: a.strategy,
          symbol: t.symbol,
          entryTime: entry.trade.time,
          exitTime: t.time,
          exitClass: t.exitClass,
          pnl: t.pnl,
          retPct: t.retPct ?? 0,
          heldMin: mins == null ? null : mins + dayGap * 1440,
          setup,
          dir: dirSign,
          horizon,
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
  const sells = d.agents.flatMap((a) =>
    a.trades.filter((t) => (t.horizon ?? 'intraday') === 'intraday' && t.exitClass !== 'entry'),
  );
  const wins = sells.filter((t) => t.pnl >= 0);
  const losses = sells.filter((t) => t.pnl < 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const repeats = d.repeats ?? [];
  return {
    date: d.date,
    pnl: dayIntradayTotal(d),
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
        // Exit legs only: SELL closes a long, BUY covers a short.
        if ((t.horizon ?? 'intraday') !== 'intraday') continue;
        if (t.exitClass === 'entry' || t.pnl >= 0) continue;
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
  for (const t of collectTrips(days, 'intraday')) remembered.set(tripKey(t), t);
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
  const symbols = (process.env.PAPER_AGENT_UNIVERSE ?? PAPER_UNIVERSE.join(','))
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
  const fetchedDaily: { symbol: string; bars: Bar[] }[] = [];
  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= unique.length) return;
      const symbol = unique[idx];
      const [bars, dailies] = await Promise.all([intradayBars(symbol, fetchRange), dailyBars(symbol)]);
      if (bars.length) fetched.push({ symbol, bars });
      if (dailies.length) fetchedDaily.push({ symbol, bars: dailies });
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
  const dailySeries = new Map(fetchedDaily.map((f) => [f.symbol, f.bars]));
  const previous = loadPreviousStore();
  const replay = runLeagueReplay({
    dates,
    series,
    dailySeries,
    brainLog,
    rt,
    patterns: patternMap,
    previousStore: previous,
    liveOnly: LIVE_ONLY,
    now,
  });
  const days = replay.days;
  const contexts = replay.contexts;
  for (const day of days) {
    console.log(
      `  ${day.date}: total ${day.totalPnl >= 0 ? '+' : ''}${inr(day.totalPnl)} · ` +
        day.agents.map((a) => `${a.num}:${a.dayPnl >= 0 ? '+' : ''}${Math.round(a.dayPnl)}`).join(' '),
    );
  }

  // Live runs replace only today's card. Full runs replay the short window.
  // Both fold into the published history so older sessions stay on the page.
  // The leaderboard and brain still score only that short window.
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
        const sweepBooks = freshBooks(cfg);
        const sweepShared: ReplayShared = { rt, dailySeries, dailyCache: new Map(), patterns: patternMap };
        for (const ctx of contexts.slice(-SCORE_WINDOW)) {
          const d = stepAgentDay(cfg, sweepBooks, ctx, sweepShared, { allowEntries: true, keepOpen: false });
          pnl += d.dayPnl;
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
      intradayCapital: r2(AGENTS.reduce((s, a) => s + allocFor(a, 'intraday'), 0)),
      longTermCapital: r2(AGENTS.reduce((s, a) => s + allocFor(a, 'swing') + allocFor(a, 'trend'), 0)),
      stopLossPct: SL_PCT,
      takeProfitPct: TP_PCT,
      trailArmPct: TRAIL_ARM_PCT,
      trailGivebackPct: TRAIL_GIVEBACK_PCT,
      sessions: archived.length,
      patternFeedGeneratedAt,
      agents: AGENTS,
      note: `Fourteen independent bots. Paper Trades reports each bot's intraday book only; swing and trend books are tracked separately in the Long term tab. Every trade is capped at a ${(SL_PCT * 100).toFixed(0)}% hard stop.`,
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
