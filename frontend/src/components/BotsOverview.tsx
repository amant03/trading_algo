import { useEffect, useMemo, useState } from 'react';
import { fetchWithTimeout } from '../api';
import { rollupBook } from '../lib/paperBook';
import { intradayDay } from '../lib/paperHorizons';
import { withKiteCliBot } from '../lib/kiteCliBot';
import { formatIstDateTime } from '../lib/agentLeagueDay';
import Modal from './Modal';

/**
 * Bots tab: every paper agent side by side over the last 7 or 15 sessions —
 * P&L, activity, why idle bots stayed out, major win/loss learnings, and a
 * per-bot modal with every round trip in the window.
 */

interface BotTrade {
  time: string;
  horizon?: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  price: number;
  pnl: number;
  retPct: number | null;
  exitClass: string;
  reason: string;
}

interface BotAgentDay {
  id: string;
  num: number;
  name: string;
  strategy: string;
  family: string;
  tagline: string;
  logic: string;
  rules: string[];
  startCapital: number;
  dayPnl: number;
  dayPnlPct: number;
  wins: number;
  losses: number;
  roundTrips: number;
  winRate: number | null;
  biggestWin: number;
  biggestLoss: number;
  trades: BotTrade[];
  books?: {
    horizon: string;
    allocated?: number;
    cash?: number;
    equity?: number;
    realizedPnl?: number;
    dayPnl?: number;
    wins?: number;
    losses?: number;
    roundTrips?: number;
  }[];
  riskNote?: string;
  patternStats?: { feedSymbols: number; bandSymbols: number; signals: number };
}

interface BotDay {
  date: string;
  weekday: string;
  status: 'open' | 'closed' | 'holiday';
  totalPnl: number;
  longTermPnl?: number;
  riskMode?: string;
  agents: BotAgentDay[];
}

interface FeatureStat {
  value: string;
  n: number;
  winRate: number | null;
  avgPnl: number;
}

interface Mistake {
  date: string;
  agentId: string;
  symbol: string;
  exitClass: string;
  pnl: number;
  time: string;
  note: string;
}

interface AgentsFile {
  ts: string;
  config: {
    capitalPerAgent: number;
    totalCapital: number;
    patternFeedGeneratedAt?: string | null;
  };
  today: BotDay | null;
  days: BotDay[];
  brain: {
    agents: Record<string, { weight: number; status: string; confidence: number; reason: string; n: number; expectancy: number }>;
    lessons: string[];
  };
  evolution: {
    lessons: { date: string; text: string; kind: string }[];
    mistakes: Mistake[];
    agents: Record<string, { state: string; strikes: number; lastPnl: number }>;
    agentEdges?: Record<string, FeatureStat[]>;
  };
}

const AGENT_URLS = [
  '/data/paper/agents.json',
  '/data/paper/agents.json',
  '/paper/agents.json',
];

const STRAT_LABELS = new Map([
  ['ma_cross', 'MA Cross'],
  ['rsi_reversal', 'RSI Reversal'],
  ['macd_cross', 'MACD Cross'],
  ['bb_breakout', 'Bollinger'],
  ['supertrend', 'Supertrend'],
  ['vwap_reclaim', 'VWAP'],
  ['donchian_breakout', 'Donchian'],
  ['stoch_cross', 'Stochastic'],
  ['sector_rotation', 'Sector Rotation'],
  ['news_fusion', 'News Fusion'],
  ['ensemble', 'Bot Brain Ensemble'],
  ['pattern_breakout', 'Pattern Breakout'],
  ['pattern_reversal', 'Pattern Reversal'],
  ['pattern_confluence', 'Pattern Confluence'],
  ['kite_cli', 'Kite CLI'],
]);

const inr = (n: number | null | undefined, digits = 0): string =>
  n == null || !isFinite(n) ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: digits })}`;
const cls = (n: number | null | undefined): string => (n == null ? '' : n > 0.004 ? 'up' : n < -0.004 ? 'down' : '');
const signedPct = (n: number | null | undefined): string =>
  n == null || !isFinite(n) ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
const prettyDate = (date: string): string => {
  const d = new Date(`${date}T12:00:00`);
  return isNaN(d.getTime()) ? date : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

interface TripRow {
  date: string;
  symbol: string;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  qty: number;
  retPct: number | null;
  pnl: number;
  exitClass: string;
  reason: string;
}

/** Pair BUY/SELL fills per symbol, oldest session first (display sorts newest first). */
function pairTrips(daysAsc: BotDay[], agentId: string): TripRow[] {
  const open = new Map<string, BotTrade[]>();
  const rows: TripRow[] = [];
  for (const day of daysAsc) {
    const ag = day.agents.find((a) => a.id === agentId);
    if (!ag) continue;
    const fills = [...ag.trades].sort((a, b) =>
      a.time !== b.time ? (a.time < b.time ? -1 : 1) : a.side === b.side ? 0 : a.side === 'BUY' ? -1 : 1,
    );
    for (const t of fills) {
      if (t.side === 'BUY') {
        const q = open.get(t.symbol) ?? [];
        q.push(t);
        open.set(t.symbol, q);
      } else {
        const e = open.get(t.symbol)?.shift();
        if (e) {
          rows.push({
            date: day.date,
            symbol: t.symbol,
            entryTime: e.time,
            exitTime: t.time,
            entryPrice: e.price,
            exitPrice: t.price,
            qty: t.qty,
            retPct: t.retPct,
            pnl: t.pnl,
            exitClass: t.exitClass,
            reason: t.reason,
          });
        }
      }
    }
  }
  return rows.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.exitTime < b.exitTime ? 1 : -1));
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="muted" style={{ fontSize: 11 }}>not enough sessions</span>;
  let s = 0;
  const vals = values.map((v) => (s += v));
  const w = 220;
  const h = 40;
  const min = Math.min(...vals, 0);
  const max = Math.max(...vals, 0);
  const span = Math.max(max - min, 1e-9);
  const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * w).toFixed(1)},${(h - 4 - ((v - min) / span) * (h - 8)).toFixed(1)}`).join(' ');
  const zeroY = (h - 4 - ((0 - min) / span) * (h - 8)).toFixed(1);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ width: '100%', height: 40 }} aria-hidden="true">
      <line x1="0" x2={w} y1={zeroY} y2={zeroY} stroke="rgba(148,163,184,0.35)" strokeWidth="1" strokeDasharray="3 3" />
      <polyline points={pts} fill="none" stroke="#7aa2f7" strokeWidth="2" />
    </svg>
  );
}

interface BotSummary {
  meta: BotAgentDay;
  pnl: number;
  trips: number;
  wins: number;
  losses: number;
  winRate: number | null;
  daysTraded: number;
  bestDay: number;
  worstDay: number;
  spark: number[];
  bestTrip: { symbol: string; date: string; pnl: number } | null;
  worstTrip: { symbol: string; date: string; pnl: number } | null;
  stopLossPnl: number;
  stopLossN: number;
  idleReason: string | null;
  learntWin: string | null;
  learntLoss: string | null;
  brainState: string | null;
  brainWeight: number | null;
}

export default function BotsOverview() {
  const [data, setData] = useState<AgentsFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [range, setRange] = useState<7 | 15 | 'all'>(7);
  const rangeLabel = range === 'all' ? 'all stored sessions' : `last ${range} sessions`;
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const stamp = Date.now();
      const results = await Promise.all(
        AGENT_URLS.map(async (url) => {
          try {
            const res = await fetchWithTimeout(`${url}${url.includes('?') ? '&' : '?'}t=${stamp}`, { cache: 'no-store' }, 12_000);
            if (!res.ok) return null;
            const ct = res.headers.get('content-type') ?? '';
            if (ct.includes('text/html')) return null;
            const json = withKiteCliBot((await res.json()) as AgentsFile);
            if (!json || !Array.isArray(json.days)) return null;
            return { json, stamp: Date.parse(json.ts) || 0 };
          } catch {
            return null;
          }
        }),
      );
      const best = results
        .filter((r): r is { json: AgentsFile; stamp: number } => r != null)
        .sort((a, b) => {
          const aDay = a.json.today?.date ?? a.json.days[0]?.date ?? '';
          const bDay = b.json.today?.date ?? b.json.days[0]?.date ?? '';
          if (aDay !== bDay) return aDay < bDay ? 1 : -1;
          return b.stamp - a.stamp;
        })[0];
      if (!live) return;
      if (best) {
        setData((prev) => {
          if (!prev) return best.json;
          const prevDay = prev.today?.date ?? prev.days[0]?.date ?? '';
          const nextDay = best.json.today?.date ?? best.json.days[0]?.date ?? '';
          if (nextDay !== prevDay) return nextDay > prevDay ? best.json : prev;
          return best.stamp >= (Date.parse(prev.ts) || 0) ? best.json : prev;
        });
        setErr(null);
      } else {
        setErr('The bot league has not been published yet — it is generated by the automation run.');
      }
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);

  const view = useMemo(() => {
    if (!data) return null;
    // Bots overview is the intraday league. Normalize archived days that
    // still carry combined swing/trend P&L at the top level.
    const days = data.days.map((d) => intradayDay(d)); // newest first, as published
    const slice = range === 'all' ? days : days.slice(0, range);
    const chrono = [...slice].sort((a, b) => (a.date < b.date ? -1 : 1));
    const book = rollupBook(slice);
    const sessions = slice.length;
    const capital = data.config.capitalPerAgent || 10_000;

    const feedAt = data.config.patternFeedGeneratedAt ?? null;
    const latestDate = days[0]?.date ?? '';
    const feedAgeDays = feedAt && latestDate
      ? Math.round((Date.parse(`${latestDate}T12:00:00`) - Date.parse(feedAt)) / 86_400_000)
      : null;
    const feedStale = feedAgeDays != null && feedAgeDays > 3;

    const metaById = new Map<string, BotAgentDay>();
    for (const d of days) for (const a of d.agents) if (!metaById.has(a.id)) metaById.set(a.id, a);

    const bots: BotSummary[] = book.bots.map((b) => {
      const meta = metaById.get(b.id)!;
      const sells = chrono.flatMap((day) => {
        const ag = day.agents.find((x) => x.id === b.id);
        return (ag?.trades ?? []).filter((t) => t.side === 'SELL').map((t) => ({ date: day.date, ...t }));
      });
      const sorted = [...sells].sort((x, y) => x.pnl - y.pnl);
      const daily = chrono.map((day) => day.agents.find((x) => x.id === b.id)?.dayPnl ?? 0);
      const trips = sells.length;
      const winsN = sells.filter((t) => t.pnl >= 0).length;

      // Why idle?
      let idleReason: string | null = null;
      if (trips === 0) {
        const noted = slice.map((d) => d.agents.find((x) => x.id === b.id)).find((a) => a?.riskNote);
        const stats = slice.map((d) => d.agents.find((x) => x.id === b.id)?.patternStats).find(Boolean);
        if (noted?.riskNote) {
          idleReason = `${noted.riskNote} No trades were even attempted while benched.`;
        } else if (meta.family === 'pattern' && stats) {
          idleReason =
            `No entry fired. Gate funnel: ${stats.feedSymbols} feed symbols passed the basic gates, ` +
            `${stats.bandSymbols} reached the trigger band in the morning window, ${stats.signals} signal(s) fired — ` +
            `downstream gates (learned edge, cash, namesake cap) stopped the rest.`;
        } else if (meta.family === 'pattern') {
          idleReason =
            'Pattern bot waited for a morning trigger clear that never happened in this window.' +
            (feedStale ? ' The pattern feed it reads is stale (see banner above).' : '');
        } else {
          idleReason =
            'No qualifying setup: signal, trend, volume, RSI and market-regime gates must all pass on the same 5-minute bar — none did in this window. Silence here is selectivity, not a crash.';
        }
        if (meta.family === 'pattern' && feedStale && !idleReason.includes('stale')) {
          idleReason += ' Pattern feed is stale — the nightly scan is not reaching the bots.';
        }
      }

      // Learnings per bot.
      const edges = (data.evolution.agentEdges?.[b.id] ?? []).filter((e) => e.n >= 4);
      const bestEdge = [...edges].filter((e) => e.avgPnl > 0).sort((x, y) => y.avgPnl - x.avgPnl)[0];
      const worstEdge = [...edges].filter((e) => e.avgPnl < 0).sort((x, y) => x.avgPnl - y.avgPnl)[0];
      const mistake = data.evolution.mistakes.find((m) => m.agentId === b.id);
      const brain = data.brain.agents[b.id];
      const evAge = data.evolution.agents[b.id];
      const benchLesson = [...data.evolution.lessons]
        .reverse()
        .find((l) => (l.kind === 'bench' || l.kind === 'stop') && l.text.includes(`Agent ${b.num} `));

      return {
        meta,
        pnl: b.totalPnl,
        trips,
        wins: winsN,
        losses: trips - winsN,
        winRate: trips > 0 ? Math.round((winsN / trips) * 100) : null,
        daysTraded: b.tradedDays.length,
        bestDay: daily.length ? Math.max(...daily) : 0,
        worstDay: daily.length ? Math.min(...daily) : 0,
        spark: daily,
        bestTrip: sorted.length ? { symbol: sorted[sorted.length - 1].symbol, date: sorted[sorted.length - 1].date, pnl: sorted[sorted.length - 1].pnl } : null,
        worstTrip: sorted.length ? { symbol: sorted[0].symbol, date: sorted[0].date, pnl: sorted[0].pnl } : null,
        stopLossPnl: sells.filter((t) => t.exitClass === 'stop-loss').reduce((s, t) => s + t.pnl, 0),
        stopLossN: sells.filter((t) => t.exitClass === 'stop-loss').length,
        idleReason,
        learntWin: bestEdge ? `Winning tape: ${bestEdge.value} — ${bestEdge.winRate}% win over ${bestEdge.n} trips (${inr(bestEdge.avgPnl)} avg). The brain ranks this setup higher.` : null,
        learntLoss:
          worstEdge
            ? `Repeat-loss tape: ${worstEdge.value} — ${worstEdge.winRate}% win over ${worstEdge.n} trips (${inr(worstEdge.avgPnl)} avg). Down-weighted for this bot.`
            : mistake
              ? `Costly mistake logged: ${mistake.symbol} ${mistake.exitClass} ${inr(mistake.pnl)} on ${prettyDate(mistake.date)} — ${mistake.note}`
              : benchLesson
                ? benchLesson.text
                : brain && brain.status === 'benched'
                  ? brain.reason
                  : null,
        brainState: evAge?.state ?? brain?.status ?? null,
        brainWeight: brain?.weight ?? null,
      };
    });

    // League-level learnings from every sell in the window.
    const allSells = chrono.flatMap((day) =>
      day.agents.flatMap((ag) =>
        ag.trades.filter((t) => t.side === 'SELL').map((t) => ({ date: day.date, agent: ag.name, num: ag.num, ...t })),
      ),
    );
    const byExit = new Map<string, { n: number; sum: number }>();
    for (const t of allSells) {
      const e = byExit.get(t.exitClass) ?? { n: 0, sum: 0 };
      e.n += 1;
      e.sum += t.pnl;
      byExit.set(t.exitClass, e);
    }
    const exitLines = [...byExit.entries()]
      .map(([k, v]) => ({ k, ...v, sum: Math.round(v.sum * 100) / 100 }))
      .sort((a, b) => b.sum - a.sum);
    const profitLines = [
      ...[...allSells].sort((a, b) => b.pnl - a.pnl).slice(0, 3).map(
        (t) => `Best trade: ${t.symbol} by ${t.agent} — ${inr(t.pnl)} (${t.retPct != null ? `${t.retPct >= 0 ? '+' : ''}${t.retPct}%` : '—'}) on ${prettyDate(t.date)}, exit ${t.exitClass}.`,
      ),
      ...exitLines.filter((e) => e.sum > 0).slice(0, 2).map((e) => `Profit source: ${e.n} ${e.k} exit(s) made ${inr(e.sum)} in total — keep doing that.`),
    ];
    const failureLines = [
      ...[...allSells].sort((a, b) => a.pnl - b.pnl).slice(0, 3).map(
        (t) => `Worst trade: ${t.symbol} by ${t.agent} — ${inr(t.pnl)} (${t.retPct != null ? `${t.retPct >= 0 ? '+' : ''}${t.retPct}%` : '—'}) on ${prettyDate(t.date)}, exit ${t.exitClass}.`,
      ),
      ...exitLines.filter((e) => e.sum < 0).slice(0, 2).map((e) => `Leak: ${e.n} ${e.k} exit(s) lost ${inr(e.sum)} — the pattern behind most of the damage.`),
      ...bots.filter((b) => b.brainState === 'benched' || b.brainState === 'cut').map((b) => `${b.meta.name} is ${b.brainState} by the brain — it must earn parole with clean paper trades.`),
      ...bots.filter((b) => b.trips === 0).map((b) => `${b.meta.name} never traded in this window — see its card for the exact gate that stayed shut.`),
    ];

    return { slice, chrono, book, sessions, capital, bots, profitLines, failureLines, feedAt, feedAgeDays, feedStale, latestDate };
  }, [data, range]);

  const selectedBot = useMemo(() => {
    if (!view || !selected) return null;
    return view.bots.find((b) => b.meta.id === selected) ?? null;
  }, [view, selected]);

  const modalTrips = useMemo(() => {
    if (!view || !selectedBot) return [];
    return pairTrips(view.chrono, selectedBot.meta.id);
  }, [view, selectedBot]);

  if (err && !data) return <div className="empty">{err}</div>;
  if (!view) return <div className="empty">Loading every bot…</div>;

  const leaguePnl = view.book.totalPnl;
  const leaguePct = view.capital > 0 && view.sessions > 0 ? (leaguePnl / (view.capital * view.sessions * view.bots.length)) * 100 : 0;
  const activeBots = view.bots.filter((b) => b.trips > 0).length;

  return (
    <div>
      <div className="panel reveal" style={{ marginBottom: 12, padding: '14px 18px' }}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 340px', minWidth: 260 }}>
            <div className="panel-title" style={{ marginBottom: 6 }}>
              <h3>All bots — {rangeLabel}</h3>
              <span className="hint">
                {prettyDate(view.slice[view.slice.length - 1]?.date ?? '')} – {prettyDate(view.slice[0]?.date ?? '')} · {view.sessions} of {data?.days.length ?? 0} stored sessions
              </span>
            </div>
            <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', marginBottom: 8 }}>
              <div>
                <div className="muted" style={{ fontSize: 11, letterSpacing: '0.08em' }}>LEAGUE P&amp;L · {range === 'all' ? 'ALL' : `${range}D`}</div>
                <div className={cls(leaguePnl)} style={{ fontSize: 24, fontWeight: 800 }}>
                  {leaguePnl >= 0 ? '+' : ''}{inr(leaguePnl)} <small style={{ fontSize: 13, fontWeight: 600 }}>({signedPct(leaguePct)} per day)</small>
                </div>
              </div>
              <div>
                <div className="muted" style={{ fontSize: 11, letterSpacing: '0.08em' }}>TRADING</div>
                <div style={{ fontSize: 24, fontWeight: 800 }}>{activeBots}<small style={{ fontSize: 13, fontWeight: 600 }}> / {view.bots.length} bots</small></div>
              </div>
              <div>
                <div className="muted" style={{ fontSize: 11, letterSpacing: '0.08em' }}>ROUND TRIPS</div>
                <div style={{ fontSize: 24, fontWeight: 800 }}>{view.bots.reduce((s, b) => s + b.trips, 0)}</div>
              </div>
            </div>
            <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
              Every bot, side by side — intraday book only. “Idle” always carries its reason — benched by risk mode, no qualifying setup, or (for pattern bots) the feed/gate funnel.
              Click any bot for every intraday trade it took. History grows by one session per market day; All days shows everything stored, from the first published session. Long-term swing/trend books live in the Long term tab.
            </div>
          </div>
          <div aria-label="Range in sessions" style={{ display: 'flex', gap: 8 }}>
            {(
              [
                { value: 7, label: 'Last 7 days' },
                { value: 15, label: 'Last 15 days' },
                { value: 'all', label: 'All days' },
              ] as const
            ).map((r) => (
              <button
                key={String(r.value)}
                type="button"
                className="btn slim"
                aria-selected={range === r.value}
                onClick={() => setRange(r.value)}
                style={range === r.value ? { outline: '2px solid var(--accent)', outlineOffset: -1 } : undefined}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        {view.feedStale && (
          <div className="muted" style={{ fontSize: 12.5, marginTop: 10, color: 'var(--down)' }}>
            Pattern feed generated {view.feedAt ? prettyDate(view.feedAt.slice(0, 10)) : '—'} ({view.feedAgeDays} days before the latest session) — the three pattern bots are reading stale triggers until the nightly scan lands.
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
        {view.bots.map((b) => {
          const pct = view.capital > 0 && view.sessions > 0 ? (b.pnl / (view.capital * view.sessions)) * 100 : 0;
          return (
            <div key={b.meta.id} className="panel reveal" style={{ padding: '14px 16px', minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <div style={{ fontWeight: 800, fontSize: 15 }}>
                  #{b.meta.num} {b.meta.name}
                </div>
                <span
                  className="muted"
                  style={{
                    fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em', padding: '2px 7px', borderRadius: 4,
                    color: b.trips > 0 ? 'var(--up)' : '#94a3b8',
                    background: b.trips > 0 ? 'color-mix(in srgb, var(--up) 12%, transparent)' : 'rgba(148,163,184,0.12)',
                  }}
                >
                  {b.trips > 0 ? 'TRADING' : 'IDLE'}
                </span>
              </div>
              <div className="muted" style={{ fontSize: 11.5, margin: '2px 0 8px' }}>
                {STRAT_LABELS.get(b.meta.strategy) ?? b.meta.strategy}
                {b.brainState ? ` · brain ${b.brainState}` : ''}
                {b.brainWeight != null ? ` · trust ${b.brainWeight.toFixed(2)}×` : ''}
              </div>

              <div className={cls(b.pnl)} style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1 }}>
                {b.pnl >= 0 ? '+' : ''}{inr(b.pnl)} <small style={{ fontSize: 12, fontWeight: 600 }}>({signedPct(pct)})</small>
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                {b.trips} trip{b.trips === 1 ? '' : 's'} · {b.wins}W / {b.losses}L{b.winRate != null ? ` · ${b.winRate}% win` : ''} · traded {b.daysTraded}/{view.sessions} days
              </div>

              <div style={{ margin: '8px 0 4px' }}>
                <Spark values={b.spark} />
              </div>

              <div className="muted" style={{ fontSize: 12, lineHeight: 1.55 }}>
                {b.bestTrip && <div>Best trade: <b className="up">{inr(b.bestTrip.pnl)}</b> {b.bestTrip.symbol} · {prettyDate(b.bestTrip.date)}</div>}
                {b.worstTrip && <div>Worst trade: <b className="down">{inr(b.worstTrip.pnl)}</b> {b.worstTrip.symbol} · {prettyDate(b.worstTrip.date)}</div>}
                {b.stopLossN > 0 && <div>Stops: {b.stopLossN} · {inr(b.stopLossPnl)} total</div>}
              </div>

              {b.idleReason && (
                <div style={{ fontSize: 12, lineHeight: 1.55, marginTop: 8, padding: '8px 10px', borderRadius: 6, background: 'rgba(148,163,184,0.10)' }}>
                  <b>Why idle:</b> {b.idleReason}
                </div>
              )}
              {b.learntWin && <div style={{ fontSize: 12, lineHeight: 1.55, marginTop: 8 }}><span className="up"><b>Learnt (win):</b></span> {b.learntWin}</div>}
              {b.learntLoss && <div style={{ fontSize: 12, lineHeight: 1.55, marginTop: 6 }}><span className="down"><b>Learnt (loss):</b></span> {b.learntLoss}</div>}
              {!b.idleReason && !b.learntLoss && b.trips === 0 && <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>No learnings yet — nothing traded, nothing to learn from.</div>}

              <button type="button" className="btn slim" style={{ marginTop: 10, width: '100%', fontSize: 12 }} onClick={() => setSelected(b.meta.id)}>
                View all trades · {b.trips}
              </button>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12, marginTop: 12 }}>
        <div className="panel reveal" style={{ padding: '14px 18px' }}>
          <div className="panel-title"><h3>What made money — profit learnings</h3></div>
          {view.profitLines.length ? (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
              {view.profitLines.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          ) : (
            <div className="empty">No winning trades in this window yet — nothing to learn from the profit side.</div>
          )}
        </div>
        <div className="panel reveal" style={{ padding: '14px 18px' }}>
          <div className="panel-title"><h3>What lost money — failure learnings</h3></div>
          {view.failureLines.length ? (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
              {view.failureLines.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          ) : (
            <div className="empty">No losing trades in this window — clean sheet.</div>
          )}
        </div>
      </div>

      {!!data?.brain.lessons?.length && (
        <div className="panel reveal" style={{ marginTop: 12, padding: '14px 18px' }}>
          <div className="panel-title"><h3>Brain verdict</h3></div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
            {data.brain.lessons.map((l, i) => <li key={i}>{l}</li>)}
          </ul>
        </div>
      )}

      <div className="muted" style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.65 }}>
        Simulated fills: 0.05% slippage per side; brokerage, STT, stamp duty, impact and circuit limits are not modelled.
        P&amp;L % is per-session capital (₹{view.capital.toLocaleString('en-IN')} fresh each day), averaged over the window.
        Generated {data ? `${formatIstDateTime(data.ts)} IST` : '-'}.
      </div>

      <Modal
        open={selectedBot != null}
        onClose={() => setSelected(null)}
        eyebrow={`Agent ${selectedBot?.meta.num ?? ''} · ${selectedBot ? (STRAT_LABELS.get(selectedBot.meta.strategy) ?? selectedBot.meta.strategy) : ''} · ${rangeLabel}`}
        title={selectedBot ? `${selectedBot.meta.name} — every trade` : 'Bot trades'}
        className="pt-modal"
        footer={
          <div className="pt-modal-foot">
            <span className="muted">
              {selectedBot ? `${selectedBot.trips} round trips · ${selectedBot.wins}W / ${selectedBot.losses}L · ` : ''}
              {selectedBot && <b className={cls(selectedBot.pnl)}>{selectedBot.pnl >= 0 ? '+' : ''}{inr(selectedBot.pnl)}</b>}
            </span>
            <span className="muted pt-modal-hint">Newest first · simulated fills, 0.05% slippage per side</span>
          </div>
        }
      >
        {selectedBot && (
          <>
            <p className="pt-modal-lede">{selectedBot.meta.logic}</p>
            {selectedBot.idleReason && (
              <div className="pt-rule-row" style={{ marginBottom: 10 }}>
                <span className="agent-rule stop">Idle: {selectedBot.idleReason}</span>
              </div>
            )}
            <div className="pt-rule-row" style={{ marginBottom: 10 }}>
              {selectedBot.meta.rules.map((r) => (
                <span className="agent-rule" key={r}>{r}</span>
              ))}
            </div>
            {modalTrips.length ? (
              <div style={{ overflowX: 'auto' }}>
                <div className="table paper-ledger" style={{ minWidth: 860 }}>
                  <div className="tr head">
                    <span>Date</span><span>Symbol</span><span>Entry</span><span>Exit</span>
                    <span>Qty</span><span>P&amp;L</span><span>Exit</span><span>Why</span>
                  </div>
                  {modalTrips.map((t, i) => (
                    <div className="tr" key={i}>
                      <span className="mono muted">{prettyDate(t.date)}</span>
                      <span className="mono" style={{ fontWeight: 700 }}>{t.symbol}</span>
                      <span className="mono muted">{t.entryTime} · {inr(t.entryPrice, 2)}</span>
                      <span className="mono muted">{t.exitTime} · {inr(t.exitPrice, 2)}</span>
                      <span className="mono">{t.qty}</span>
                      <span className={cls(t.pnl)} style={{ fontWeight: 700 }}>
                        {inr(t.pnl)}{t.retPct != null ? ` (${t.retPct >= 0 ? '+' : ''}${t.retPct}%)` : ''}
                      </span>
                      <span>{t.exitClass}</span>
                      <span style={{ fontSize: 12, lineHeight: 1.5, whiteSpace: 'normal', textAlign: 'left' }}>{t.reason}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="empty">
                No round trips in {range === 'all' ? 'the stored history' : `the last ${range} sessions`}.
                {selectedBot.idleReason ? ` ${selectedBot.idleReason}` : ''}
              </div>
            )}
            {selectedBot.learntWin && <p style={{ fontSize: 13, lineHeight: 1.6 }}><b className="up">Learnt (win):</b> {selectedBot.learntWin}</p>}
            {selectedBot.learntLoss && <p style={{ fontSize: 13, lineHeight: 1.6 }}><b className="down">Learnt (loss):</b> {selectedBot.learntLoss}</p>}
          </>
        )}
      </Modal>
    </div>
  );
}
