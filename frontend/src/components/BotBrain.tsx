import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadSectorAnalysis, type SectorAnalysis } from '../lib/sectorAnalysis';
import './BotBrain.css';

interface StratDay { n: number; win: number; net: number; sumRet: number; sumSq: number }
interface StratLearn { weight: number; status: 'active' | 'paused'; reason: string; streak: number }
interface LearnFile {
  updatedAt: string;
  windowDays: number;
  strategies: Record<string, StratLearn>;
  allocation: Record<string, number>;
  lessons: { date: string; text: string }[];
  history: { date: string; per: Record<string, StratDay>; news: { actions: number; net: number; blocked: number } }[];
  newsTotals: { actions: number; net: number; blocked: number };
}

interface MemoryDay {
  date: string;
  n: number;
  w: number;
  net: number;
  wr: number;
  cumWr: number;
}

interface AgentRow {
  id: string;
  num: number;
  name: string;
  strategy: string;
  totalPnl: number;
  totalRetPct: number;
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  stoppedOut: number;
}

interface SetupFeatures {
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

interface FeatureStat {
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

interface LessonTrip {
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

interface AgentsBrainFile {
  ts: string;
  leaderboard: AgentRow[];
  brain: {
    windowDays: number;
    agents: Record<string, { weight: number; status: 'active' | 'benched'; confidence: number; reason: string }>;
    lessons: string[];
    totals: { pnl: number; trades: number; wins: number; losses: number; winRate: number | null };
  };
  evolution?: {
    runs: number;
    lessons: { date: string; text: string; kind: 'bench' | 'promote' | 'stop' | 'note' }[];
    agents: Record<string, { strikes: number; losingRuns: number; winningRuns: number; lastPnl: number; lastWinRate: number | null; lastSeen: string; state: 'active' | 'watch' | 'cut' }>;
    champions: Record<string, { params: Record<string, number>; since: string; pnl: number; trades: number; note: string }>;
    challengers: { date: string; agentId: string; agentNum: number; variant: Record<string, number>; pnl: number; trades: number; winRate: number | null; promoted: boolean }[];
    mistakes?: { date: string; agentId: string; agentNum: number; symbol: string; exitClass: string; pnl: number; time: string; note: string; setup?: SetupFeatures }[];
    trips?: LessonTrip[];
    featureEdges?: FeatureStat[];
    agentEdges?: Record<string, FeatureStat[]>;
    entryCutoff?: Record<string, number>;
    symbolAvoid?: Record<string, string[]>;
    metrics?: { date: string; pnl: number; trades: number; wins: number; losses: number; winRate: number | null; profitFactor: number | null; repeatSame: number; repeatDuplicate: number; lateEod: number; riskMode?: 'normal' | 'defensive' | 'cooloff' }[];
    research?: { topic: string; source: string; url: string; lesson: string; appliedRule: string }[];
    repeatBaseline?: { date: string; repeatSame: number; repeatDuplicate: number; lateEod: number } | null;
  };
}

const AGENT_BRAIN_URLS = [
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/agents.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/paper/agents.json',
  '/paper/agents.json',
];

const LEARN_URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/paper/learning.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/learning.json',
  '/paper/learning.json',
];

const STRAT_LABELS = new Map([
  ['ma_cross', 'MA Cross'],
  ['rsi_reversal', 'RSI Reversal'],
  ['macd_cross', 'MACD Cross'],
  ['bb_breakout', 'Bollinger'],
  ['supertrend', 'Supertrend'],
  ['donchian_breakout', 'Donchian'],
  ['stoch_cross', 'Stochastic'],
]);

const inr = (n: number | null | undefined, digits = 0): string =>
  n == null || !isFinite(n) ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: digits })}`;

const cls = (n: number | null | undefined): string => (n == null ? '' : n > 0.004 ? 'up' : n < -0.004 ? 'down' : '');

function dayOf(d: LearnFile['history'][number]): MemoryDay {
  const n = Object.values(d.per ?? {}).reduce((a, p) => a + p.n, 0);
  const w = Object.values(d.per ?? {}).reduce((a, p) => a + p.win, 0);
  const net = Object.values(d.per ?? {}).reduce((a, p) => a + p.net, 0);
  return { date: d.date, n, w, net, wr: n > 0 ? (w / n) * 100 : 0, cumWr: 0 };
}

function AccuracyChart({ days }: { days: MemoryDay[] }) {
  if (days.length < 2) {
    return <div className="bb-empty">Two sessions of memory are needed to draw an accuracy line.</div>;
  }

  const W = 920;
  const H = 238;
  const pad = { l: 40, r: 14, t: 14, b: 28 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (i: number): number => pad.l + (days.length === 1 ? iw / 2 : (i / (days.length - 1)) * iw);
  const y = (v: number): number => pad.t + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;
  const path = (pick: (d: MemoryDay) => number): string =>
    days.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(pick(d)).toFixed(1)}`).join(' ');
  const daily = path((d) => d.wr);
  const cumulative = path((d) => d.cumWr);
  const area = `${daily} L${x(days.length - 1).toFixed(1)},${(pad.t + ih).toFixed(1)} L${pad.l},${(pad.t + ih).toFixed(1)} Z`;
  const ticks = [0, 25, 50, 75, 100];
  const labelAt = [0, Math.floor((days.length - 1) / 2), days.length - 1];

  return (
    <svg
      className="bb-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Daily and cumulative accuracy across ${days.length} sessions`}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line className="bb-grid" x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} />
          <text x={pad.l - 8} y={y(tick) + 3} textAnchor="end">{tick}%</text>
        </g>
      ))}
      {labelAt.map((i) => (
        <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle'}>
          {days[i].date.slice(5)}
        </text>
      ))}
      <path d={area} fill="var(--accent2)" opacity="0.07" />
      <path d={cumulative} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d={daily} fill="none" stroke="var(--accent2)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {days.map((d, i) => (
        <circle key={d.date} cx={x(i)} cy={y(d.wr)} r="2.2" fill="var(--accent2)">
          <title>{`${d.date} · ${d.wr.toFixed(0)}% daily · ${d.cumWr.toFixed(0)}% memory · ${d.n} trips · ${inr(Math.round(d.net))}`}</title>
        </circle>
      ))}
    </svg>
  );
}

export default function BotBrain() {
  const [learn, setLearn] = useState<LearnFile | null>(null);
  const [agents, setAgents] = useState<AgentsBrainFile | null>(null);
  const [sector, setSector] = useState<SectorAnalysis | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadSectorAnalysis().then((data) => {
      if (alive) setSector(data);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    const load = async () => {
      for (const url of LEARN_URLS) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const data = (await res.json()) as LearnFile;
          if (!data || !Array.isArray(data.history) || !data.strategies) continue;
          if (live) {
            setLearn(data);
            setErr(null);
          }
          return;
        } catch {
          // try next mirror
        }
      }
      if (live) setErr('Bot brain has no memory yet — it forms after the first learning run.');
    };
    void load();
    const t = setInterval(load, 300_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);

  // The 10-agent league is a second view of the same learning loop. It is
  // optional: if agents.json has not been published yet, Bot Brain still works.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const stampParam = Date.now();
      const results = await Promise.all(
        AGENT_BRAIN_URLS.map(async (url) => {
          try {
            const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${stampParam}`, { cache: 'no-store' });
            if (!res.ok) return null;
            const ct = res.headers.get('content-type') ?? '';
            if (ct.includes('text/html')) return null;
            const data = (await res.json()) as AgentsBrainFile;
            if (!data?.leaderboard || !data.brain) return null;
            return { data, stamp: Date.parse(data.ts) || 0 };
          } catch {
            return null;
          }
        }),
      );
      const best = results
        .filter((r): r is { data: AgentsBrainFile; stamp: number } => r != null)
        .sort((a, b) => b.stamp - a.stamp)[0];
      if (alive && best) {
        setAgents((prev) => {
          const prevStamp = prev ? Date.parse(prev.ts) || 0 : 0;
          return best.stamp >= prevStamp ? best.data : prev;
        });
      }
    };
    void load();
    const t = setInterval(load, 300_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const agg = useMemo(() => {
    if (!learn) return null;
    const days = learn.history
      .filter((d) => Object.values(d.per ?? {}).some((p) => p.n > 0))
      .slice(-learn.windowDays);
    const per: Record<string, { n: number; win: number; net: number; sumRet: number }> = {};
    let totN = 0;
    let totW = 0;
    let totNet = 0;
    for (const d of days) {
      for (const [sid, p] of Object.entries(d.per ?? {})) {
        const a = per[sid] ?? { n: 0, win: 0, net: 0, sumRet: 0 };
        a.n += p.n;
        a.win += p.win;
        a.net = Math.round((a.net + p.net) * 100) / 100;
        a.sumRet += p.sumRet;
        per[sid] = a;
        totN += p.n;
        totW += p.win;
        totNet = Math.round((totNet + p.net) * 100) / 100;
      }
    }

    // Every session the writer stored, not just the scorecard window.
    let allN = 0;
    let allW = 0;
    let allNet = 0;
    let runningN = 0;
    let runningW = 0;
    const memory: MemoryDay[] = [];
    for (const d of learn.history) {
      const day = dayOf(d);
      if (day.n === 0) continue;
      allN += day.n;
      allW += day.w;
      allNet = Math.round((allNet + day.net) * 100) / 100;
      runningN += day.n;
      runningW += day.w;
      memory.push({ ...day, cumWr: runningN > 0 ? (runningW / runningN) * 100 : 0 });
    }

    return { per, totN, totW, totNet, days, allN, allW, allNet, memory };
  }, [learn]);

  if (err) return <div className="empty">{err}</div>;
  if (!learn || !agg) return <div className="empty">Loading bot brain…</div>;

  const winRate = agg.totN > 0 ? (agg.totW / agg.totN) * 100 : 0;
  const active = Object.entries(learn.strategies).filter(([, s]) => s.status === 'active').length;
  const allWr = agg.allN > 0 ? (agg.allW / agg.allN) * 100 : 0;

  const metrics = agents?.evolution?.metrics ?? [];
  const last5 = metrics.slice(-5);
  const pnl5 = last5.reduce((s, m) => s + m.pnl, 0);
  const trades5 = last5.reduce((s, m) => s + m.trades, 0);
  const wins5 = last5.reduce((s, m) => s + m.wins, 0);
  const losses5 = last5.reduce((s, m) => s + m.losses, 0);
  const winRate5 = trades5 ? Math.round((wins5 / trades5) * 100) : null;
  const repeatSame5 = last5.reduce((s, m) => s + m.repeatSame, 0);
  const repeatDup5 = last5.reduce((s, m) => s + m.repeatDuplicate, 0);
  const lateEod5 = last5.reduce((s, m) => s + m.lateEod, 0);
  const baseline = agents?.evolution?.repeatBaseline ?? null;
  const todayMetric = metrics[metrics.length - 1];
  let peak = 0;
  let equity = 0;
  let maxDd = 0;
  for (const m of last5) {
    equity += m.pnl;
    peak = Math.max(peak, equity);
    maxDd = Math.min(maxDd, equity - peak);
  }
  const repeatNow = repeatSame5 + repeatDup5;
  const repeatBefore = baseline ? baseline.repeatSame + baseline.repeatDuplicate : null;
  const improving = repeatBefore != null ? repeatNow < repeatBefore : null;
  const activeAgents = agents ? Object.values(agents.evolution?.agents ?? {}).filter((a) => a.state === 'active').length : 0;
  const totalAgents = agents ? Object.keys(agents.evolution?.agents ?? {}).length : 0;
  const featureEdges = agents?.evolution?.featureEdges ?? [];
  const edgeTotals = new Map<string, number>();
  for (const e of featureEdges) edgeTotals.set(e.feature, (edgeTotals.get(e.feature) ?? 0) + e.n);
  const informative = (e: FeatureStat): boolean =>
    e.n / Math.max(1, edgeTotals.get(e.feature) ?? e.n) <= 0.85;
  const goodEdges = [...featureEdges]
    .filter(informative)
    .filter((e) => e.n >= 5 && (e.winRate ?? 0) >= 55 && e.avgPnl > 0)
    .sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0) || b.avgPnl - a.avgPnl);
  const badEdges = [...featureEdges]
    .filter(informative)
    .filter((e) => e.n >= 5 && (e.winRate ?? 100) <= 40 && e.avgPnl < 0)
    .sort((a, b) => (a.winRate ?? 0) - (b.winRate ?? 0) || a.avgPnl - b.avgPnl);
  const rememberedWins = (agents?.evolution?.trips ?? []).filter((t) => t.pnl > 0 && t.setup).slice(0, 6);
  const rememberedTrips = agents?.evolution?.trips?.length ?? 0;
  const agentTapes = agents
    ? Object.entries(agents.evolution?.agentEdges ?? {})
        .flatMap(([id, rows]) => {
          const a = agents.leaderboard.find((r) => r.id === id);
          if (!a) return [];
          const totals = new Map<string, number>();
          for (const e of rows) totals.set(e.feature, (totals.get(e.feature) ?? 0) + e.n);
          const info = rows.filter((e) => e.n / Math.max(1, totals.get(e.feature) ?? e.n) <= 0.85);
          const best = [...info]
            .filter((e) => e.n >= 4 && (e.winRate ?? 0) >= 55 && e.avgPnl > 0)
            .sort((x, y) => (y.winRate ?? 0) - (x.winRate ?? 0) || y.avgPnl - x.avgPnl)[0];
          const worst = [...info]
            .filter((e) => e.n >= 4 && (e.winRate ?? 100) <= 40 && e.avgPnl < 0)
            .sort((x, y) => (x.winRate ?? 0) - (y.winRate ?? 0) || x.avgPnl - y.avgPnl)[0];
          return best || worst ? [{ a, best, worst }] : [];
        })
        .slice(0, 8)
    : [];
  const verdict = !last5.length
    ? 'warming up'
    : repeatNow === 0 && pnl5 >= 0
      ? 'no repeat mistakes — positive window'
      : repeatNow === 0
        ? 'no repeat mistakes — P&L still recovering'
        : 'still repeating — cuts applied';
  void losses5;

  return (
    <div className="botbrain">
      <section className="panel bb-hero">
        <div>
          <span className="section-kicker">Paper Lab · learning engine</span>
          <h2>Bot Brain</h2>
          <p className="bb-lede">
            A loss-first paper book: each method earns its capital from recent expectancy, bleeders are starved and
            benched, and every decision is logged. Nothing here is a black box.
          </p>
          <p className="bb-note">
            Benchmark rate is 1.00×. A stop-loss cools a method for 6 bars; two stop-outs on one symbol blacklist it
            for the day. Bearish headlines block entries and force exits.
          </p>
        </div>
        <div className="bb-meta">
          <div>
            <span>Memory</span>
            <b>{learn.history.length}</b>
            <small>sessions</small>
          </div>
          <div>
            <span>Window</span>
            <b>{learn.windowDays}</b>
            <small>sessions</small>
          </div>
          <div>
            <span>Updated</span>
            <b className="bb-updated">
              {new Date(learn.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </b>
            <small>{new Date(learn.updatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })} IST</small>
          </div>
        </div>
      </section>

      <section className="bb-kpis" aria-label="Bot brain summary">
        <article className="bb-kpi">
          <div className="bb-kpi-label">Window accuracy</div>
          <div className={`bb-kpi-value ${winRate >= 50 ? 'up' : 'down'}`}>{winRate.toFixed(0)}%</div>
          <div className="bb-kpi-sub">{agg.totW}W / {agg.totN - agg.totW}L · {agg.totN} round trips</div>
        </article>
        <article className="bb-kpi">
          <div className="bb-kpi-label">Window net</div>
          <div className={`bb-kpi-value ${cls(agg.totNet)}`}>{inr(agg.totNet)}</div>
          <div className="bb-kpi-sub">Bank small wins fast · cap losses at 1%.</div>
        </article>
        <article className="bb-kpi">
          <div className="bb-kpi-label">Methods active</div>
          <div className="bb-kpi-value">{active}/{Object.keys(learn.strategies).length}</div>
          <div className="bb-kpi-sub">Losers benched automatically</div>
        </article>
        <article className="bb-kpi">
          <div className="bb-kpi-label">News fuse</div>
          <div className={`bb-kpi-value ${cls(learn.newsTotals.net)}`}>{inr(learn.newsTotals.net)}</div>
          <div className="bb-kpi-sub">
            {learn.newsTotals.actions} actions · {learn.newsTotals.blocked} entries blocked
          </div>
          <div className="bb-kpi-note">
            Full memory: {inr(Math.round(agg.allNet))} net · {agg.allN} trips · {allWr.toFixed(0)}% win rate
          </div>
        </article>
      </section>

      {agents && (
        <>
          <section className="panel bb-health">
            <header className="bb-health-head">
              <div>
                <span className="section-kicker">Brain health · last 5 sessions</span>
                <h3>{verdict}</h3>
                <p>
                  This is the answer to “is it improving?” — P&amp;L, accuracy, drawdown and repeat mistakes over the
                  same five sessions. The repeat count is the one that matters for your rule.
                </p>
              </div>
              <span className={`bb-health-mode ${todayMetric?.riskMode ?? 'normal'}`}>
                today: {todayMetric?.riskMode ?? 'normal'}
              </span>
            </header>
            <div className="bb-health-grid">
              <div>
                <span>Window P&amp;L</span>
                <b className={cls(pnl5)}>{inr(pnl5)}</b>
                <small>{trades5} trips · {winRate5 ?? '—'}% win</small>
              </div>
              <div>
                <span>Active agents</span>
                <b>{activeAgents}/{totalAgents}</b>
                <small>cut agents still paper-trade, but vote less</small>
              </div>
              <div>
                <span>Repeat mistakes</span>
                <b className={repeatNow ? 'down' : 'up'}>{repeatNow}</b>
                <small>{repeatBefore != null ? `before rules: ${repeatBefore}` : 'first audit'}</small>
              </div>
              <div>
                <span>Same-agent re-entries</span>
                <b className={repeatSame5 ? 'down' : 'up'}>{repeatSame5}</b>
                <small>the exact “revenge trade” pattern</small>
              </div>
              <div>
                <span>Duplicate-symbol losses</span>
                <b className={repeatDup5 ? 'down' : 'up'}>{repeatDup5}</b>
                <small>two agents losing on one name</small>
              </div>
              <div>
                <span>Max drawdown</span>
                <b className="down">{inr(maxDd)}</b>
                <small>
                  {lateEod5} losses squared off at the bell
                  {baseline ? ` (was ${baseline.lateEod})` : ''}
                </small>
              </div>
            </div>
            {baseline && (
              <div className={`bb-repeat-note ${improving ? 'good' : 'bad'}`}>
                Before the cooldown/symbol rules: <b>{baseline.repeatSame}</b> same-agent re-entries and{' '}
                <b>{baseline.repeatDuplicate}</b> duplicate-symbol losses. Now: <b>{repeatSame5}</b> and{' '}
                <b>{repeatDup5}</b>.{' '}
                {improving ? 'The repetition rate is down.' : 'Still not below the old rate — cuts stay on.'}
              </div>
            )}
          </section>

          <section className="panel bb-setup">
            <header className="bb-section-head">
              <div>
                <span className="section-kicker">Setup memory</span>
                <h3>What winners had in common</h3>
                <p>
                  Every closed trip now carries the tape it was entered on — RSI zone, trend, MACD, VWAP, volume,
                  time of day, index regime, news and signal strength. The brain compares winners and losers on
                  those dimensions, so a repeat-loss tape is down-weighted and a proven edge is ranked higher.
                </p>
              </div>
              <span className="hint">{rememberedTrips} remembered trips</span>
            </header>

            <div className="bb-edge-grid">
              <div className="bb-edge-col">
                <h4>Edges the brain trusts</h4>
                {goodEdges.length ? (
                  goodEdges.slice(0, 8).map((e) => (
                    <div className="bb-edge-row" key={`${e.feature}|${e.value}`}>
                      <span className="bb-edge-feature">{e.feature}</span>
                      <b>{e.value}</b>
                      <span className="up">{e.winRate}% win</span>
                      <small>{e.n} trips · {inr(e.avgPnl)}/trip</small>
                    </div>
                  ))
                ) : (
                  <div className="bb-empty">
                    Not enough repeat setups yet. The brain needs about five trips on the same tape before it
                    trusts an edge.
                  </div>
                )}
              </div>

              <div className="bb-edge-col bad">
                <h4>Tapes that keep losing</h4>
                {badEdges.length ? (
                  badEdges.slice(0, 8).map((e) => (
                    <div className="bb-edge-row" key={`${e.feature}|${e.value}`}>
                      <span className="bb-edge-feature">{e.feature}</span>
                      <b>{e.value}</b>
                      <span className="down">{e.winRate}% win</span>
                      <small>{e.n} trips · {inr(e.avgPnl)}/trip</small>
                    </div>
                  ))
                ) : (
                  <div className="bb-empty">No well-sampled losing tape yet.</div>
                )}
              </div>
            </div>

            {agentTapes.length > 0 && (
              <div className="bb-agent-tapes">
                <h4>Per-bot memory</h4>
                {agentTapes.map(({ a, best, worst }) => (
                  <div className="bb-agent-tape" key={a.id}>
                    <span className="bb-agent-num">Agent {a.num}</span>
                    <b>{a.name}</b>
                    {best && <span className="up">edge: {best.value} · {best.winRate}% / {best.n}</span>}
                    {worst && <span className="down">avoid: {worst.value} · {worst.winRate}% / {worst.n}</span>}
                  </div>
                ))}
              </div>
            )}

            {rememberedWins.length > 0 && (
              <div className="bb-remembered-wins">
                <h4>Winning setups remembered</h4>
                {rememberedWins.map((t) => (
                  <div
                    className="bb-win-row"
                    key={`${t.date}-${t.agentId}-${t.symbol}-${t.entryTime}-${t.exitTime}`}
                  >
                    <span className="mono muted">{t.date}</span>
                    <span className="bb-win-who">
                      <b>{t.symbol}</b>
                      <small>Agent {t.agentNum} · {t.name}</small>
                    </span>
                    <b className="up">{inr(t.pnl)}</b>
                    <span className="bb-win-setup">
                      {t.setup.rsi} · {t.setup.trend} · {t.setup.time}
                    </span>
                    <small className="bb-win-more">
                      {t.setup.volume} · {t.setup.macd} · {t.setup.vwap} · {t.setup.regime}
                    </small>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <header className="bb-section-head">
              <div>
                <span className="section-kicker">Agent league</span>
                <h3>Which agents earned trust</h3>
                <p>
                  Every strategy has its own ₹10,000 account. The table is deliberately compact: rank, P&amp;L, record,
                  trust and the one-line reason. Pattern agents 11–13 trade the Technical Charts feed.
                </p>
              </div>
              <Link className="btn slim" to="/paper">Open Paper Trades →</Link>
            </header>
            <div className="bb-agent-table">
              <div className="bb-agent-line head">
                <span>#</span><span>Agent</span><span>P&amp;L</span><span>Record</span><span>Trust</span><span>Why</span>
              </div>
              {agents.leaderboard.map((row) => {
                const b = agents.brain.agents[row.id];
                const evo = agents.evolution?.agents?.[row.id]?.state;
                const cut = evo === 'cut' || (!evo && b?.status === 'benched');
                return (
                  <div key={row.id} className={`bb-agent-line${cut ? ' cut' : ''}`}>
                    <span className="bb-agent-rank">{row.num}</span>
                    <span className="bb-agent-who">
                      <b>{row.name}</b>
                      <small>{row.strategy.replace(/_/g, ' ')}</small>
                    </span>
                    <span className={cls(row.totalPnl)}>{inr(row.totalPnl)}</span>
                    <span className="muted">{row.wins}W / {row.losses}L{row.winRate != null ? ` · ${row.winRate}%` : ''}</span>
                    <span>
                      <span className={`bb-status ${cut ? 'paused' : 'active'}`}>
                        {evo === 'cut' ? 'Quarter' : evo === 'watch' ? 'Half' : b ? `${b.weight.toFixed(2)}×` : '—'}
                      </span>
                    </span>
                    <span className="bb-agent-why">{b?.reason ?? 'No learning history yet.'}</span>
                  </div>
                );
              })}
            </div>
            <ul className="bb-agent-lessons">
              {agents.brain.lessons.slice(0, 4).map((text, i) => (
                <li key={i}>{text}</li>
              ))}
            </ul>
          </section>

          {agents.evolution?.research?.length ? (
            <section className="panel bb-research">
              <header className="bb-section-head">
                <div>
                  <span className="section-kicker">Research → rule</span>
                  <h3>What the research says — and what we changed</h3>
                  <p>
                    These are the online findings that map to the ledger’s repeat patterns. Each lesson has a live
                    rule behind it, not just a note.
                  </p>
                </div>
              </header>
              <div className="bb-research-grid">
                {agents.evolution.research.map((r) => (
                  <article key={r.topic}>
                    <h4>{r.topic}</h4>
                    <p>{r.lesson}</p>
                    <div className="bb-research-rule"><b>Applied:</b> {r.appliedRule}</div>
                    <a href={r.url} target="_blank" rel="noopener noreferrer">{r.source} ↗</a>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}

      {agents?.evolution && (
        <section className="panel">
          <header className="bb-section-head">
            <div>
              <span className="section-kicker">Evolution</span>
              <h3>Build → test → promote</h3>
              <p>
                Every full run tries known parameter variants for the strategy agents. A challenger is promoted only
                when it beats the incumbent by a real margin over at least three round trips; live runs then trade the
                promoted set. Losing streaks are remembered across runs, not recomputed from scratch.
              </p>
            </div>
            <span className="hint">{agents.evolution.runs} persisted runs</span>
          </header>
          <div className="bb-evo-grid">
            <div className="bb-evo-col">
              <h4>Champion parameters</h4>
              {Object.entries(agents.evolution.champions).map(([id, c]) => {
                const row = agents.leaderboard.find((r) => r.id === id);
                const keys = Object.keys(c.params ?? {});
                return (
                  <div className="bb-evo-champ" key={id}>
                    <span className="bb-agent-num">Agent {row?.num ?? '—'}</span>
                    <b>{row?.name ?? id}</b>
                    <span className="bb-evo-params">
                      {keys.length ? keys.map((k) => `${k}=${c.params[k]}`).join(' · ') : 'fixed rule'}
                    </span>
                    <small>{c.note} · {inr(c.pnl)} over {c.trades} trips</small>
                  </div>
                );
              })}
            </div>
            <div className="bb-evo-col">
              <h4>Mistakes &amp; promotions</h4>
              <ol className="bb-evo-lessons">
                {[...(agents.evolution.lessons ?? [])].reverse().slice(0, 10).map((l, i) => (
                  <li key={`${l.date}-${i}`}>
                    <span className={`bb-evo-kind ${l.kind}`}>{l.kind}</span>
                    <p>{l.text}</p>
                    <time>{l.date}</time>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          {agents.evolution.mistakes?.length ? (
            <div className="bb-mistake-ledger">
              <h4>
                Mistake ledger <small>{agents.evolution.mistakes.length} losing exits remembered</small>
              </h4>
              <div className="bb-mistake-grid">
                {agents.evolution.mistakes.slice(0, 10).map((m, i) => (
                  <div className="bb-mistake-row" key={`${m.date}-${m.agentId}-${m.symbol}-${i}`} title={m.setup ? `Entered on: ${m.setup.rsi} · ${m.setup.trend} · ${m.setup.volume} · ${m.setup.time} · ${m.setup.regime}` : m.note}>
                    <span className="mono muted">{m.date}</span>
                    <span>Agent {m.agentNum}</span>
                    <b className="mono">{m.symbol}</b>
                    <span className={`bb-evo-kind ${m.exitClass === 'stop-loss' ? 'bench' : 'stop'}`}>
                      {m.exitClass === 'eod' ? '15:15' : m.exitClass}
                    </span>
                    <span className="down">{inr(m.pnl)}</span>
                    <span className="muted">{m.time}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      )}

      {sector && (
        <section className="panel bb-sector">
          <header className="bb-section-head">
            <div>
              <span className="section-kicker">Sector overlay</span>
              <h3>Trade with the rotating bid</h3>
              <p>
                Before a long is allowed, its basket must be leading — or improving with a positive
                rotation score. The split below is measured on this brain's own stored ledger, then on
                the longer sector history.
              </p>
            </div>
            <Link className="btn slim" to="/sectors">Open sector desk →</Link>
          </header>

          <div className="bb-sector-grid">
            <div className="bb-sector-now">
              <span className="bb-sector-label">Working now</span>
              {sector.sectors
                .filter((s) => s.quadrant === 'leading' || (s.quadrant === 'improving' && s.rotationScore > 0))
                .slice(0, 8)
                .map((s) => (
                  <div key={s.slug} className="bb-sector-row">
                    <span className={`bb-sector-dot ${s.quadrant}`} />
                    <b>{s.name}</b>
                    <span className="mono">{s.rotationScore.toFixed(0)}</span>
                    <small className={(s.monthlyReturn ?? 0) >= 0 ? 'up' : 'down'}>
                      {(s.monthlyReturn ?? 0) >= 0 ? '+' : ''}{(s.monthlyReturn ?? 0).toFixed(1)}% 1M
                    </small>
                  </div>
                ))}
              <p className="bb-sector-note">
                {sector.header.quadrants.leading} leading · {sector.header.quadrants.improving} improving ·{' '}
                {sector.header.quadrants.weakening} weakening · {sector.header.quadrants.lagging} lagging
              </p>
            </div>

            <div className="bb-sector-proof">
              <div className="bb-sector-kpis">
                <div>
                  <span>Overlay vs NIFTY</span>
                  <b className={sector.edge.overlay.excess >= 0 ? 'up' : 'down'}>
                    {sector.edge.overlay.excess >= 0 ? '+' : ''}{sector.edge.overlay.excess.toFixed(1)}%
                  </b>
                  <small>{sector.edge.overlay.days} sessions · {sector.edge.overlay.rebalance} rebalance</small>
                </div>
                <div>
                  <span>Blocks won</span>
                  <b>{sector.edge.overlay.winRate.toFixed(0)}%</b>
                  <small>vs NIFTY {sector.edge.overlay.benchmarkReturn >= 0 ? '+' : ''}{sector.edge.overlay.benchmarkReturn.toFixed(1)}%</small>
                </div>
                <div>
                  <span>Max drawdown</span>
                  <b className="down">{sector.edge.overlay.maxDrawdown.toFixed(1)}%</b>
                  <small>NIFTY {sector.edge.overlay.benchmarkMaxDrawdown.toFixed(1)}%</small>
                </div>
              </div>
              {sector.edge.brain.trades > 0 && (
                <div className="bb-sector-ledger">
                  <span className="bb-sector-label">This brain's ledger</span>
                  <p>{sector.edge.brain.verdict}</p>
                  {sector.edge.brain.uplift && (
                    <p className="bb-sector-uplift">
                      Filtering the cold baskets would have kept{' '}
                      <b className={sector.edge.brain.uplift.net >= 0 ? 'up' : 'down'}>
                        ₹{Math.round(sector.edge.brain.uplift.net).toLocaleString('en-IN')}
                      </b>{' '}
                      more and lifted the win rate by{' '}
                      <b>{sector.edge.brain.uplift.winRatePts.toFixed(0)} pts</b>.
                    </p>
                  )}
                  <div className="bb-sector-ledger-grid">
                    {sector.edge.brain.byQuadrant.map((b) => (
                      <div key={b.quadrant}>
                        <span>{b.quadrant}</span>
                        <b className={b.avgRet >= 0 ? 'up' : 'down'}>
                          {b.avgRet >= 0 ? '+' : ''}{b.avgRet.toFixed(2)}%
                        </b>
                        <small>{b.winRate.toFixed(0)}% win · {b.trades} trips</small>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="panel">
        <header className="bb-section-head">
          <div>
            <h3>Method scorecards</h3>
            <p>Weight is trust. 1.00× is default; 0× is benched. Window is the last {learn.windowDays} active sessions.</p>
          </div>
          <span className="hint">Expectancy · weight · capital share</span>
        </header>
        <div className="bb-methods">
          {Object.entries(learn.strategies).map(([id, s]) => {
            const a = agg.per[id] ?? { n: 0, win: 0, net: 0, sumRet: 0 };
            const exp = a.n > 0 ? a.sumRet / a.n : 0;
            const wr = a.n > 0 ? (a.win / a.n) * 100 : 0;
            const alloc = learn.allocation[id] ?? 0;
            const paused = s.status === 'paused';
            return (
              <article key={id} className={`bb-method${paused ? ' paused' : ''}`}>
                <header className="bb-method-head">
                  <h4>{STRAT_LABELS.get(id) ?? id}</h4>
                  <span className={`bb-status ${paused ? 'paused' : 'active'}`}>
                    {paused ? 'Benched' : `${s.weight.toFixed(2)}×`}
                  </span>
                </header>
                <div className="bb-weight" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (s.weight / 2) * 100)}%` }} />
                </div>
                <dl>
                  <div className="bb-stat"><dt>Window</dt><dd>{a.n} trips · {wr.toFixed(0)}% win</dd></div>
                  <div className="bb-stat">
                    <dt>Expectancy</dt>
                    <dd className={a.n > 0 ? cls(exp) : ''}>{a.n > 0 ? `${exp >= 0 ? '+' : ''}${exp.toFixed(2)}%/trade` : '—'}</dd>
                  </div>
                  <div className="bb-stat"><dt>Net</dt><dd className={cls(a.net)}>{inr(a.net)}</dd></div>
                  <div className="bb-stat"><dt>Capital share</dt><dd>{(alloc * 100).toFixed(0)}%</dd></div>
                </dl>
                <p className="bb-reason">{s.reason}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="panel bb-accuracy">
        <header className="bb-section-head">
          <div>
            <h3>Accuracy over the full memory</h3>
            <p>Every stored session is on this chart — daily win rate and the cumulative memory rate.</p>
          </div>
          <div className="bb-legend">
            <span><i className="bb-swatch daily" /> Daily win rate</span>
            <span><i className="bb-swatch cumulative" /> Cumulative memory</span>
          </div>
        </header>
        <div className="bb-chart-wrap">
          <AccuracyChart days={agg.memory} />
        </div>
        <div className="bb-table-scroll">
          <table className="bb-table" aria-label="Accuracy by session">
            <thead>
              <tr>
                <th>Date</th>
                <th>Trips</th>
                <th>Wins</th>
                <th>Accuracy</th>
                <th>Memory</th>
                <th>Net</th>
              </tr>
            </thead>
            <tbody>
              {[...agg.memory].reverse().map((d) => (
                <tr key={d.date}>
                  <td className="bb-date">{d.date}</td>
                  <td>{d.n}</td>
                  <td>{d.w}</td>
                  <td className={d.wr >= 50 ? 'up' : 'down'}>{d.wr.toFixed(0)}%</td>
                  <td className={d.cumWr >= 50 ? 'up' : 'down'}>{d.cumWr.toFixed(0)}%</td>
                  <td className={cls(d.net)}>{inr(Math.round(d.net))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel bb-lessons">
        <header className="bb-section-head">
          <div>
            <h3>Lessons learned</h3>
            <p>Every logged lesson, newest first.</p>
          </div>
          <span className="hint">{learn.lessons.length} lessons</span>
        </header>
        {learn.lessons.length === 0 ? (
          <div className="bb-empty">No lessons yet — the brain is still warming up.</div>
        ) : (
          <ol className="bb-lessons-list">
            {[...learn.lessons].reverse().map((l, i) => (
              <li key={`${l.date}-${i}`} className="bb-lesson">
                <time>{l.date}</time>
                <p>{l.text}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
