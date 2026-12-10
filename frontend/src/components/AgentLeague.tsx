import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithTimeout } from '../api';
import { fmtCompact, fmtSessionStamp } from '../format';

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
  exitClass: 'entry' | 'eod' | 'stop-loss' | 'take-profit' | 'trail-stop' | 'signal-exit' | 'news-exit';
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
  family: string;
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
  open: {
    symbol: string;
    qty: number;
    entryPrice: number;
    lastPrice: number;
    unrealized: number;
    entryTime: string;
    entryReason: string;
    lastTs?: number | null;
    dayChange?: number;
    dayChangePct?: number;
    dayVolume?: number;
  }[];
}

interface DayFile {
  date: string;
  weekday: string;
  status: 'open' | 'closed' | 'holiday';
  bars: number;
  totalPnl: number;
  agents: AgentDay[];
}

interface LeaderRow {
  id: string;
  num: number;
  name: string;
  strategy: string;
  family: string;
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

interface EvolutionLesson {
  date: string;
  text: string;
  kind: 'bench' | 'promote' | 'stop' | 'note';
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
}

interface AgentsFile {
  ts: string;
  config: {
    capitalPerAgent: number;
    totalCapital: number;
    stopLossPct: number;
    takeProfitPct: number;
    trailArmPct: number;
    trailGivebackPct: number;
    sessions: number;
    note: string;
    costNote: string;
  };
  today: DayFile | null;
  days: DayFile[];
  leaderboard: LeaderRow[];
  brain: {
    updatedAt: string;
    windowDays: number;
    agents: Record<string, AgentBrain>;
    lessons: string[];
    totals: { pnl: number; trades: number; wins: number; losses: number; winRate: number | null };
  };
  evolution: {
    runs: number;
    lessons: EvolutionLesson[];
    agents: Record<string, { strikes: number; losingRuns: number; winningRuns: number; lastPnl: number; lastWinRate: number | null; lastSeen: string; state: 'active' | 'watch' | 'cut' }>;
    champions: Record<string, Champion>;
    challengers: Challenger[];
    mistakes: Mistake[];
    entryCutoff: Record<string, number>;
    symbolAvoid: Record<string, string[]>;
    metrics?: { date: string; pnl: number; trades: number; wins: number; losses: number; winRate: number | null; riskMode?: string }[];
    research?: { topic: string; source: string; url: string; lesson: string; appliedRule: string }[];
    repeatBaseline?: { date: string; repeatSame: number; repeatDuplicate: number; lateEod: number } | null;
  };
}

// Raw GitHub first: the live workflow publishes every 15 minutes during the
// session, and jsDelivr's branch cache can lag well behind that.
const AGENT_URLS = [
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/agents.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/paper/agents.json',
  '/paper/agents.json',
];

const inr = (n: number | null | undefined, digits = 0): string =>
  n == null || !isFinite(n)
    ? '—'
    : `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: digits })}`;

const cls = (n: number | null | undefined): string => (n == null ? '' : n > 0.004 ? 'up' : n < -0.004 ? 'down' : '');

const prettyDate = (date: string): string => {
  const d = new Date(`${date}T12:00:00`);
  return isNaN(d.getTime())
    ? date
    : d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
};

/** Session date plus the bar clock, e.g. "08 Dec 15:10". Trades store time only. */
const dateTime = (date: string, time: string): string => {
  const d = new Date(`${date}T12:00:00`);
  const day = isNaN(d.getTime())
    ? date
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  return time ? `${day} ${time}` : day;
};

function istToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function istMarketOpen(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const wd = parts.find((p) => p.type === 'weekday')?.value ?? '';
  if (wd === 'Sat' || wd === 'Sun') return false;
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const hm = hour * 60 + minute;
  return hm >= 9 * 60 + 15 && hm <= 15 * 60 + 30;
}

const fmtCutoff = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const STRAT_LABEL: Record<string, string> = {
  ma_cross: 'Moving-average crossover',
  rsi_reversal: 'RSI reversal',
  macd_cross: 'MACD momentum',
  bb_breakout: 'Bollinger breakout',
  supertrend: 'Supertrend',
  vwap_reclaim: 'VWAP reclaim',
  donchian_breakout: 'Donchian channel',
  stoch_cross: 'Stochastic crossover',
  sector_rotation: 'Sector rotation',
  news_fusion: 'News + technicals',
  ensemble: 'Bot Brain ensemble',
  pattern_breakout: 'Chart pattern breakout',
  pattern_reversal: 'Chart pattern reversal',
  pattern_confluence: 'Chart pattern confluence',
};

const EXIT_LABEL: Record<Trade['exitClass'], string> = {
  entry: 'Entry',
  eod: '15:15 square-off',
  'stop-loss': '2% stop-loss',
  'take-profit': '+2.5% take-profit',
  'trail-stop': 'Trail stop',
  'signal-exit': 'Signal exit',
  'news-exit': 'News exit',
};

function cumulative(values: number[]): number[] {
  let run = 0;
  return values.map((v) => (run += v));
}

/** Session P&L drawn as a cumulative path, clipped to its own frame. */
function EquityPath({
  values,
  width,
  height,
  labelled,
}: {
  values: number[];
  width: number;
  height: number;
  labelled?: string;
}) {
  if (values.length < 2) return <span className="agent-chart-empty">—</span>;
  const pts = [0, ...cumulative(values)];
  const min = Math.min(...pts, 0);
  const max = Math.max(...pts, 0);
  const span = Math.max(max - min, 1);
  const padX = 2;
  const padY = 6;
  const yOf = (v: number) => padY + ((max - v) / span) * (height - padY * 2);
  const xOf = (i: number) => padX + (i / (pts.length - 1)) * (width - padX * 2);
  const line = pts.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
  const area = `${line} L${xOf(pts.length - 1).toFixed(1)},${height} L${xOf(0).toFixed(1)},${height} Z`;
  const up = pts[pts.length - 1] >= 0;
  const zero = yOf(0);
  return (
    <svg
      className="agent-equity"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      role="img"
      aria-label={labelled ?? (up ? 'Cumulative profit' : 'Cumulative loss')}
    >
      <line className="agent-equity-zero" x1={padX} x2={width - padX} y1={zero} y2={zero} />
      <path className={up ? 'agent-equity-area up' : 'agent-equity-area down'} d={area} />
      <polyline className={up ? 'agent-equity-line up' : 'agent-equity-line down'} points={line} fill="none" />
      <circle className={up ? 'up' : 'down'} cx={xOf(pts.length - 1)} cy={yOf(pts[pts.length - 1])} r="2.4" />
    </svg>
  );
}

function TradeTable({
  trades,
  date,
  empty = 'No trade this session — the agent waited for its setup and stayed in cash.',
}: {
  trades: (Trade & { sessionDate?: string })[];
  date?: string;
  empty?: string;
}) {
  if (!trades.length) {
    return <div className="empty">{empty}</div>;
  }
  return (
    <div className="table paper-ledger agent-trades">
      <div className="tr head">
        <span>Date / time</span>
        <span>Symbol</span>
        <span>Action</span>
        <span>Qty</span>
        <span>Price</span>
        <span>P&amp;L</span>
        <span>Exit</span>
        <span>Why / logic</span>
      </div>
      {trades.map((t, i) => (
        <div className="tr" key={`${t.sessionDate ?? date ?? ''}-${t.time}-${t.symbol}-${t.side}-${i}`}>
          <span className="mono muted agent-when">{dateTime(t.sessionDate ?? date ?? '', t.time)}</span>
          <span>
            <Link className="mono" to={`/stock/${t.symbol}`}>{t.symbol}</Link>
          </span>
          <span className={t.side === 'BUY' ? 'up' : 'down'} style={{ fontWeight: 700 }}>{t.side === 'BUY' ? 'Bought' : 'Sold'}</span>
          <span className="mono">{t.qty}</span>
          <span className="mono">{inr(t.price, 2)}</span>
          <span className={cls(t.side === 'SELL' ? t.pnl : null)}>
            {t.side === 'SELL' ? `${inr(t.pnl)}${t.retPct != null ? ` (${t.retPct >= 0 ? '+' : ''}${t.retPct}%)` : ''}` : '—'}
          </span>
          <span>
            <span className={`agent-exit ${t.exitClass}`}>{EXIT_LABEL[t.exitClass]}</span>
            {t.newsDriven && <span className="agent-news">NEWS</span>}
          </span>
          <span className="agent-why">
            <div>{t.reason}</div>
            <div className="mono muted agent-tech">{t.tech}</div>
            {t.stopPrice != null && (
              <div className="muted agent-levels">
                stop {inr(t.stopPrice, 2)} · target {inr(t.targetPrice, 2)}
              </div>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

function AgentCard({
  agent,
  rank,
  sessionDate,
  brain,
  persistent,
  active,
  onSelect,
}: {
  agent: AgentDay;
  rank: number;
  sessionDate: string;
  brain: AgentBrain | undefined;
  persistent: 'active' | 'watch' | 'cut' | undefined;
  active: boolean;
  onSelect: () => void;
}) {
  const last = [...agent.trades].sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0))[0];
  return (
    <button
      type="button"
      className={`agent-card${active ? ' active' : ''}${agent.dayPnl >= 0 ? ' win' : ' loss'}`}
      onClick={onSelect}
    >
      <div className="agent-card-head">
        <span className="agent-num">Agent {agent.num}</span>
        <span className="agent-rank">#{rank}</span>
      </div>
      <div className="agent-name">{agent.name}</div>
      <div className="agent-strat">{STRAT_LABEL[agent.strategy] ?? agent.strategy}</div>
      <div className={`agent-pnl ${cls(agent.dayPnl)}`}>
        {agent.dayPnl >= 0 ? '+' : ''}{inr(agent.dayPnl)}
        <small>{agent.dayPnlPct >= 0 ? '+' : ''}{agent.dayPnlPct.toFixed(2)}%</small>
      </div>
      <div className="agent-meta">
        <span>{agent.roundTrips} round trip{agent.roundTrips === 1 ? '' : 's'}</span>
        <span>{agent.wins}W / {agent.losses}L</span>
        <span>equity {inr(agent.equity)}</span>
      </div>
      <div className="agent-bars">
        <span>Worst loss {inr(agent.biggestLoss)}</span>
        <span className="agent-cap">cap {inr(agent.maxLossCap)}</span>
      </div>
      <div className="agent-tag">{agent.tagline}</div>
      {last && (
        <div className={`agent-last ${last.side === 'BUY' ? 'up' : 'down'}`}>
          {last.side === 'BUY' ? 'Bought' : 'Sold'} {last.symbol}
          <span> · {dateTime(sessionDate, last.time)}</span>
        </div>
      )}
      {agent.open.length > 0 && (
        <div className="agent-open-line">
          HELD {agent.open.map((p) => {
            const pct = p.dayChangePct;
            const move = pct == null || !isFinite(pct) ? '' : ` (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% day)`;
            return `${p.symbol} ${inr(p.lastPrice)}${move}`;
          }).join(' · ')}
        </div>
      )}
      {brain && (
        <div className="agent-trust">
          Brain trust{' '}
          <b>{(persistent === 'cut' ? 0.25 : persistent === 'watch' ? Math.max(0.25, brain.weight * 0.5) : brain.weight).toFixed(2)}×</b>
          <span className={persistent === 'cut' ? 'down' : ''}>
            {persistent === 'cut'
              ? 'quarter vote'
              : persistent === 'watch'
                ? 'half vote'
                : brain.status === 'benched'
                  ? 'cut next session'
                  : `${brain.confidence}% confidence`}
          </span>
        </div>
      )}
    </button>
  );
}

function sessionRows(day: DayFile) {
  const rows = day.agents.flatMap((a) =>
    a.trades.map((t, i) => ({
      ...t,
      date: day.date,
      agentNum: a.num,
      agentName: a.name,
      agentId: a.id,
      ord: i,
    })),
  );
  rows.sort((a, b) => {
    if (a.time !== b.time) return a.time < b.time ? 1 : -1;
    if (a.agentNum !== b.agentNum) return a.agentNum - b.agentNum;
    return b.ord - a.ord;
  });
  return rows;
}

function DayBook({
  day,
  selectedAgent,
  onSelectAgent,
}: {
  day: DayFile;
  selectedAgent: string | null;
  onSelectAgent: (id: string) => void;
}) {
  const rows = sessionRows(day);
  const bought = rows.filter((t) => t.side === 'BUY').length;
  const sold = rows.filter((t) => t.side === 'SELL').length;
  return (
    <div className="panel reveal agent-tape">
      <div className="panel-title" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="section-kicker">{day.status === 'open' ? 'Live session' : 'Closed session'}</span>
          <h3 style={{ margin: '2px 0 0' }}>{prettyDate(day.date)}</h3>
        </div>
        <span className="hint">
          {rows.length} fill{rows.length === 1 ? '' : 's'}
          {' · '}{bought} bought · {sold} sold
          {' · '}{day.totalPnl >= 0 ? '+' : ''}{inr(day.totalPnl)}
          {' · '}newest first
        </span>
      </div>
      {rows.length === 0 ? (
        <div className="empty">No fills this session — each agent stays in cash until its setup triggers.</div>
      ) : (
        <div className="agent-tape-scroll">
          <div className="table agent-daybook-table">
            <div className="tr head">
              <span>Date / time</span>
              <span>Bot</span>
              <span>Symbol</span>
              <span>Action</span>
              <span>Qty</span>
              <span>Price</span>
              <span>P&amp;L</span>
              <span>Exit</span>
              <span>Price action</span>
              <span>Why</span>
            </div>
            {rows.map((t) => (
              <button
                type="button"
                className={`tr agent-tape-row${selectedAgent === t.agentId ? ' active' : ''}`}
                key={`${t.date}-${t.agentId}-${t.time}-${t.symbol}-${t.side}-${t.ord}`}
                onClick={() => onSelectAgent(t.agentId)}
              >
                <span className="mono agent-when">{dateTime(t.date, t.time)}</span>
                <span className="agent-tape-who">
                  <b>Agent {t.agentNum}</b>
                  <span className="muted">{t.agentName}</span>
                  <span className="muted">{STRAT_LABEL[t.strategy] ?? t.strategy}</span>
                </span>
                <span>
                  <Link className="mono" to={`/stock/${t.symbol}`} onClick={(e) => e.stopPropagation()}>{t.symbol}</Link>
                </span>
                <span className={t.side === 'BUY' ? 'up' : 'down'} style={{ fontWeight: 700 }}>{t.side === 'BUY' ? 'Bought' : 'Sold'}</span>
                <span className="mono">{t.qty}</span>
                <span className="mono">{inr(t.price, 2)}</span>
                <span className={cls(t.side === 'SELL' ? t.pnl : null)} style={{ fontWeight: 600 }}>
                  {t.side === 'SELL' ? `${inr(t.pnl)}${t.retPct != null ? ` (${t.retPct >= 0 ? '+' : ''}${t.retPct}%)` : ''}` : '—'}
                </span>
                <span>
                  <span className={`agent-exit ${t.exitClass}`}>{t.side === 'BUY' ? 'Entry' : EXIT_LABEL[t.exitClass]}</span>
                  {t.newsDriven && <span className="agent-news">NEWS</span>}
                </span>
                <span className="mono agent-px">{t.tech || '—'}</span>
                <span className="agent-why">
                  <div>{t.reason}</div>
                  {t.stopPrice != null && (
                    <div className="muted agent-levels">
                      stop {inr(t.stopPrice, 2)} · target {inr(t.targetPrice, 2)}
                    </div>
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AgentLeague({ scope = 'history' }: { scope?: 'history' | 'today' }) {
  const [data, setData] = useState<AgentsFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const userPickedDate = useRef(false);

  useEffect(() => {
    let live = true;
    const load = async () => {
      // Read every mirror, then keep the freshest by its own `ts`. Returning
      // the first HTTP 200 used to pin the page to an old CDN copy while a
      // newer local/live file was already available.
      const stampParam = Date.now();
      const results = await Promise.all(
        AGENT_URLS.map(async (url) => {
          try {
            const res = await fetchWithTimeout(
              `${url}${url.includes('?') ? '&' : '?'}t=${stampParam}`,
              { cache: 'no-store' },
              12_000,
            );
            if (!res.ok) return null;
            const ct = res.headers.get('content-type') ?? '';
            if (ct.includes('text/html')) return null;
            const json = (await res.json()) as AgentsFile;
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
          // A mirror can be hours behind on the CDN. Prefer the file whose
          // newest session is later, then the later publish timestamp.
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
          const prevStamp = Date.parse(prev.ts) || 0;
          return best.stamp >= prevStamp ? best.json : prev;
        });
        setErr(null);
        setSelectedDate((prev) => {
          const today = istToday();
          const dates = best.json.days
            .map((d) => d.date)
            .filter((d) => (scope === 'today' ? d === today : d !== today))
            .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
          // Default to the newest session. Only keep an older day when the
          // person explicitly chose it from the session picker.
          if (userPickedDate.current && prev && dates.includes(prev)) return prev;
          return dates[0] ?? null;
        });
      } else {
        setErr('The agent league has not been published yet — it is generated by the automation run.');
      }
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [scope]);

  const calendarToday = istToday();
  const todayDay = useMemo(() => {
    if (!data) return null;
    return data.days.find((d) => d.date === calendarToday)
      ?? (data.today?.date === calendarToday ? data.today : null);
  }, [data, calendarToday]);
  const previousDays = useMemo(() => {
    if (!data) return [];
    return data.days
      .filter((d) => d.date !== calendarToday)
      .slice()
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [data, calendarToday]);
  const day = useMemo(() => {
    if (scope === 'today') return todayDay;
    return previousDays.find((d) => d.date === selectedDate) ?? previousDays[0] ?? null;
  }, [scope, todayDay, previousDays, selectedDate]);

  const dayRank = useMemo(() => {
    if (!day) return new Map<string, number>();
    return new Map([...day.agents].sort((a, b) => b.dayPnl - a.dayPnl).map((a, i) => [a.id, i + 1]));
  }, [day]);

  const lessons = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    const historical = [...(data.evolution?.lessons ?? [])].reverse().map((l) => l.text);
    for (const text of [...historical, ...data.brain.lessons]) {
      if (seen.has(text)) continue;
      seen.add(text);
      out.push(text);
    }
    return out.slice(0, 8);
  }, [data]);

  if (err) return <div className="empty">{err}</div>;
  if (!data) return <div className="empty">Loading the agent league…</div>;
  if (!day) {
    return (
      <div className="empty">
        {scope === 'today'
          ? `No session published for ${prettyDate(calendarToday)} yet. The league file was last written ${new Date(data.ts).toLocaleString('en-IN')}.`
          : `No earlier sessions are stored yet. Today’s fills are on the Today’s trades tab.`}
      </div>
    );
  }

  const totalPnl = day.totalPnl;
  const totalEquity = data.config.totalCapital + totalPnl;
  const profitable = day.agents.filter((a) => a.dayPnl > 0).length;
  const losing = day.agents.filter((a) => a.dayPnl < 0).length;
  const bestLoss = Math.min(...day.agents.map((a) => a.biggestLoss), 0);
  const worst = [...day.agents].sort((a, b) => a.dayPnl - b.dayPnl)[0];
  const best = [...day.agents].sort((a, b) => b.dayPnl - a.dayPnl)[0];
  const selected = day.agents.find((a) => a.id === selectedAgent) ?? null;
  const latestDay = data.today ?? data.days[0] ?? null;
  const showingLatest = latestDay != null && day.date === latestDay.date;
  const todayIsPublished = latestDay?.date === calendarToday;
  const latestAgent = selected && latestDay
    ? latestDay.agents.find((a) => a.id === selected.id) ?? null
    : null;
  const selectedHistory = selected
    ? data.days.flatMap((d) => {
        const agent = d.agents.find((a) => a.id === selected.id);
        if (!agent) return [];
        return agent.trades.map((t) => ({ ...t, sessionDate: d.date }));
      }).sort((a, b) => {
        if (a.sessionDate !== b.sessionDate) return a.sessionDate < b.sessionDate ? 1 : -1;
        return a.time < b.time ? 1 : -1;
      })
    : [];
  const totalTrips = day.agents.reduce((s, a) => s + a.roundTrips, 0);
  const wins = day.agents.reduce((s, a) => s + a.wins, 0);
  const losses = day.agents.reduce((s, a) => s + a.losses, 0);
  const ageMin = Math.max(0, Math.floor((Date.now() - (Date.parse(data.ts) || Date.now())) / 60_000));
  const staleFeed = istMarketOpen() && ageMin > 20;

  // Illustration only: re-size the same agents by the brain's next-session
  // trust. Weights are learned after the session, so this is not a live result;
  // it shows whether cutting the bleeders would have improved the day.
  const trust = day.agents.map((a) => Math.max(0, data.brain.agents[a.id]?.weight ?? 1));
  const trustSum = trust.reduce((s, w) => s + w, 0);
  const trustWeightedPnl =
    trustSum > 0
      ? day.agents.reduce((s, a, i) => s + a.dayPnl * ((trust[i] * day.agents.length) / trustSum), 0)
      : totalPnl;

  return (
    <div className="agent-league">
      <div className="agent-explainer panel reveal">
        <div>
          <span className="section-kicker">What this is</span>
          <h3>{day.agents.length} agents. ₹10,000 each. One clean scoreboard.</h3>
          <p>
            Every agent runs a different strategy on real NSE 5-minute bars. Each starts the session with a fresh
            <b> ₹{data.config.capitalPerAgent.toLocaleString('en-IN')}</b>, can lose at most
            <b> {Math.round(data.config.stopLossPct * 100)}% per trade</b> ({inr(data.config.capitalPerAgent * data.config.stopLossPct)}),
            and is flat by 15:15.
            {scope === 'today'
              ? ` This tab is ${prettyDate(calendarToday)} only: time, price action, which bot, price, exit and reason.`
              : ` This tab keeps every session before ${prettyDate(calendarToday)}, day by day. Today’s fills are on the Today’s trades tab.`}
          </p>
        </div>
        <div className="agent-session-pick">
          {scope === 'history' ? (
            <>
              <label htmlFor="agent-day">Earlier session</label>
              <select
                id="agent-day"
                value={day.date}
                onChange={(e) => {
                  userPickedDate.current = true;
                  setSelectedDate(e.target.value);
                  setSelectedAgent(null);
                }}
              >
                {previousDays.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.date} · {d.weekday}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <span>{prettyDate(day.date)}</span>
          )}
          <span className={`agent-status ${day.status}`}>{day.status === 'open' ? 'SESSION LIVE' : 'CLOSED'}</span>
          <span className={`agent-feed-age${staleFeed ? ' stale' : ''}`}>
            {ageMin <= 0 ? 'league file updated just now' : `league file updated ${ageMin}m ago`}
            {staleFeed ? ' · live worker has not published this session yet' : ''}
          </span>
        </div>
      </div>

      <div className="agent-summary panel reveal">
        <div className="agent-summary-main">
          <div className="muted small">
            {scope === 'today'
              ? (day.status === 'open' ? 'League P&L today' : `Today’s league · ${prettyDate(day.date)}`)
              : `Earlier session · ${prettyDate(day.date)}`}
          </div>
          <div className={`agent-summary-pnl ${cls(totalPnl)}`}>
            {totalPnl >= 0 ? '+' : ''}{inr(totalPnl)}
            <small>{totalPnl >= 0 ? '+' : ''}{((totalPnl / data.config.totalCapital) * 100).toFixed(2)}%</small>
          </div>
          <div className="muted small">
            {inr(totalEquity)} equity across {day.agents.length} agents · {totalTrips} round trips · {wins}W / {losses}L
          </div>
        </div>
        <div className="agent-summary-grid">
          <div>
            <span>Agents in profit</span>
            <b className="up">{profitable}</b>
            <small>{losing} red · {day.agents.length - profitable - losing} flat</small>
          </div>
          <div>
            <span>Best agent</span>
            <b className={cls(best?.dayPnl)}>{best ? `#${best.num} ${best.name}` : '—'}</b>
            <small>{best ? `${best.dayPnl >= 0 ? '+' : ''}${inr(best.dayPnl)} today` : ''}</small>
          </div>
          <div>
            <span>Worst agent</span>
            <b className={cls(worst?.dayPnl)}>{worst ? `#${worst.num} ${worst.name}` : '—'}</b>
            <small>{worst ? `${worst.dayPnl >= 0 ? '+' : ''}${inr(worst.dayPnl)} today` : ''}</small>
          </div>
          <div>
            <span>Worst single loss</span>
            <b className={cls(bestLoss)}>{inr(bestLoss)}</b>
            <small className={bestLoss >= -data.config.capitalPerAgent * data.config.stopLossPct - 1 ? 'up' : 'down'}>
              cap {inr(-data.config.capitalPerAgent * data.config.stopLossPct)} · inside the 2% rule
            </small>
          </div>
        </div>
      </div>

      <div className="agent-daybooks">
        {(scope === 'today' ? [day] : previousDays).map((book) => (
          <DayBook
            key={book.date}
            day={book}
            selectedAgent={selectedAgent}
            onSelectAgent={(id) => setSelectedAgent(selectedAgent === id ? null : id)}
          />
        ))}
      </div>

      <div className="agent-cards">
        {[...day.agents]
          .sort((a, b) => b.dayPnl - a.dayPnl)
          .map((a) => (
            <AgentCard
              key={a.id}
              agent={a}
              rank={dayRank.get(a.id) ?? 0}
              sessionDate={day.date}
              brain={data.brain.agents[a.id]}
              persistent={data.evolution?.agents[a.id]?.state}
              active={selectedAgent === a.id}
              onSelect={() => setSelectedAgent(selectedAgent === a.id ? null : a.id)}
            />
          ))}
      </div>

      {selected && (
        <div className="panel reveal agent-detail">
          <div className="panel-title" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span className="section-kicker">Agent {selected.num} · {STRAT_LABEL[selected.strategy] ?? selected.strategy}</span>
              <h3 style={{ margin: '2px 0 4px' }}>{selected.name}</h3>
              <div className="muted" style={{ fontSize: 12.5, maxWidth: 760, lineHeight: 1.55 }}>{selected.logic}</div>
            </div>
            <div className={`agent-detail-pnl ${cls(selected.dayPnl)}`}>
              {selected.dayPnl >= 0 ? '+' : ''}{inr(selected.dayPnl)}
              <small>{selected.dayPnlPct >= 0 ? '+' : ''}{selected.dayPnlPct.toFixed(2)}%</small>
            </div>
          </div>

          <div className="agent-rule-row">
            {selected.rules.map((r) => (
              <span className="agent-rule" key={r}>{r}</span>
            ))}
            {selected.params && Object.keys(selected.params).length > 0 && (
              <span className="agent-rule tune">
                tuned {Object.entries(selected.params).map(([k, v]) => `${k}=${v}`).join(' · ')}
                {data.evolution?.champions[selected.id]?.since ? ` · since ${data.evolution.champions[selected.id].since}` : ''}
              </span>
            )}
            {data.evolution?.entryCutoff[selected.id] ? (
              <span className="agent-rule stop">
                no new entries after {fmtCutoff(data.evolution.entryCutoff[selected.id])}
              </span>
            ) : null}
            {data.evolution?.symbolAvoid[selected.id]?.length ? (
              <span className="agent-rule stop">
                blocked next session: {data.evolution.symbolAvoid[selected.id].join(', ')}
              </span>
            ) : null}
            <span className="agent-rule stop">max loss {inr(selected.maxLossCap)}</span>
          </div>

          <div className="agent-detail-stats">
            <div><span>Start</span><b>{inr(selected.startCapital)}</b></div>
            <div><span>Equity</span><b>{inr(selected.equity)}</b></div>
            <div><span>Round trips</span><b>{selected.roundTrips}</b></div>
            <div><span>Win rate</span><b>{selected.winRate == null ? '—' : `${selected.winRate}%`}</b></div>
            <div><span>Best trade</span><b className="up">{inr(selected.biggestWin)}</b></div>
            <div><span>Worst trade</span><b className="down">{inr(selected.biggestLoss)}</b></div>
            <div><span>Brain trust</span><b>{data.brain.agents[selected.id]?.weight.toFixed(2) ?? '1.00'}×</b></div>
          </div>

          <div className="muted" style={{ fontSize: 12, margin: '4px 0 10px' }}>
            {data.brain.agents[selected.id]?.reason ?? 'No learning history yet for this agent.'}
          </div>

          {selected.open.length > 0 && (
            <div className="agent-open-block">
              <div className="muted" style={{ fontSize: 11, letterSpacing: '0.08em', marginBottom: 5 }}>
                HELD NOW — MARKED TO THE LATEST 5-MINUTE BAR
              </div>
              <div className="table">
                <div className="tr head">
                  <span>Symbol</span><span>Qty</span><span>Entry</span><span>Last</span><span>Day change</span><span>Unrealised</span><span>Bought</span>
                </div>
                {selected.open.map((p) => (
                  <div className="tr" key={p.symbol}>
                    <span><Link className="mono" to={`/stock/${p.symbol}`}>{p.symbol}</Link></span>
                    <span className="mono">{p.qty}</span>
                    <span className="mono">{inr(p.entryPrice, 2)}</span>
                    <span className="mono">
                      {inr(p.lastPrice, 2)}
                      <span className="stock-updated">
                        {p.lastTs ? `NSE: ${fmtSessionStamp(p.lastTs)}` : 'NSE: —'}
                      </span>
                      <span className="stock-updated">
                        Vol {(p.dayVolume ?? 0) > 0 ? fmtCompact(p.dayVolume ?? 0) : '—'}
                      </span>
                    </span>
                    <span className={cls(p.dayChange)}>
                      {p.dayChange == null ? '—' : `${p.dayChange >= 0 ? '+' : ''}${inr(p.dayChange)}`}
                      {p.dayChangePct == null ? null : <small> ({p.dayChangePct >= 0 ? '+' : ''}{p.dayChangePct.toFixed(2)}%)</small>}
                    </span>
                    <span className={cls(p.unrealized)}>{inr(p.unrealized)}</span>
                    <span className="mono muted agent-when">{dateTime(day.date, p.entryTime)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!showingLatest && (
            <div className="agent-open-block">
              <div className="agent-ledger-kicker">This session · {prettyDate(day.date)}</div>
              <TradeTable trades={selected.trades} date={day.date} />
            </div>
          )}

          <div className="agent-open-block">
            <div className="agent-ledger-kicker">
              {todayIsPublished ? 'Today’s trades' : 'Latest session'}
              {latestDay ? ` · ${prettyDate(latestDay.date)}` : ''}
              {!todayIsPublished && latestDay ? ' · today’s book is not published yet' : ''}
            </div>
            <TradeTable
              trades={latestAgent?.trades ?? []}
              date={latestDay?.date}
              empty={todayIsPublished
                ? 'No trades yet today — this agent stayed in cash until its setup triggers.'
                : 'No fills in the latest published session.'}
            />
          </div>

          <div className="agent-open-block">
            <div className="agent-ledger-kicker">
              All transactions · {selectedHistory.length} fill{selectedHistory.length === 1 ? '' : 's'} · {data.days.length} sessions
            </div>
            <TradeTable trades={selectedHistory} empty="No transactions stored for this agent yet." />
          </div>
        </div>
      )}

      <div className="agent-bottom">
        <div className="panel reveal agent-league-panel">
          <div className="panel-title">
            <h3>League table · last {data.days.length} sessions</h3>
            <span className="hint">cumulative, not just today</span>
          </div>
          <div className="agent-league-chart">
            <div className="agent-league-chart-label">
              <span>All agents, combined</span>
              <b className={cls(data.leaderboard.reduce((s, r) => s + r.totalPnl, 0))}>
                {inr(data.leaderboard.reduce((s, r) => s + r.totalPnl, 0))}
              </b>
            </div>
            <EquityPath
              values={Array.from({ length: Math.max(...data.leaderboard.map((r) => r.spark.length), 0) }, (_, i) =>
                data.leaderboard.reduce((s, r) => s + (r.spark[i] ?? 0), 0))}
              width={640}
              height={92}
              labelled="Combined cumulative P&L across sessions"
            />
          </div>
          <div className="table agent-leaderboard">
            <div className="tr head">
              <span>#</span><span>Agent</span><span>Total P&amp;L</span><span>Return</span><span>Record</span><span>Stops</span><span>Path</span>
            </div>
            {data.leaderboard.map((row, i) => (
              <div
                className={`tr${selectedAgent === row.id ? ' is-on' : ''}`}
                key={row.id}
                role="button"
                tabIndex={0}
                aria-label={`Show ${row.name}`}
                onClick={() => setSelectedAgent(selectedAgent === row.id ? null : row.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedAgent(selectedAgent === row.id ? null : row.id);
                  }
                }}
              >
                <span className="mono agent-lb-rank">{i + 1}</span>
                <span className="agent-lb-name" title={`Agent ${row.num} · ${row.name}`}>
                  <b>Agent {row.num}</b> <span className="muted">{row.name}</span>
                </span>
                <span className={cls(row.totalPnl)}>{inr(row.totalPnl)}</span>
                <span className={cls(row.totalRetPct)}>{row.totalRetPct >= 0 ? '+' : ''}{row.totalRetPct.toFixed(2)}%</span>
                <span className="muted">{row.wins}W / {row.losses}L{row.winRate != null ? ` · ${row.winRate}%` : ''}</span>
                <span className="muted">{row.stoppedOut}</span>
                <span className="agent-lb-trend">
                  <EquityPath values={row.spark} width={148} height={44} labelled={`${row.name} cumulative P&L`} />
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="panel reveal agent-brain-panel">
          <div className="panel-title">
            <h3>What the Bot Brain learned</h3>
            <span className="hint">
              {data.evolution?.runs ? `${data.evolution.runs} learning runs` : 'trust weights for the next session'}
            </span>
          </div>
          <div className={`agent-counterfactual ${cls(trustWeightedPnl)}`}>
            <span>If capital followed the brain's trust</span>
            <b>{trustWeightedPnl >= 0 ? '+' : ''}{inr(trustWeightedPnl)}</b>
            <small>
              vs {totalPnl >= 0 ? '+' : ''}{inr(totalPnl)} equal-weight · illustration — the weights are learned
              after the session, not used to trade it
            </small>
          </div>
          <ul className="agent-lessons">
            {lessons.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
          {data.evolution?.mistakes?.length ? (
            <div className="agent-mistake-ledger">
              <div className="agent-mistake-head">
                <span>Mistake ledger</span>
                <small>{data.evolution.mistakes.length} losing exits remembered</small>
              </div>
              {data.evolution.mistakes.slice(0, 6).map((m, i) => (
                <div className="agent-mistake-row" key={`${m.date}-${m.agentId}-${m.symbol}-${i}`}>
                  <span className="mono muted">{m.date}</span>
                  <span>Agent {m.agentNum}</span>
                  <b className="mono">{m.symbol}</b>
                  <span className={`agent-exit ${m.exitClass}`}>{m.exitClass === 'eod' ? '15:15 square-off' : m.exitClass}</span>
                  <span className="down">{inr(m.pnl)}</span>
                  <span className="muted">{m.time}</span>
                </div>
              ))}
            </div>
          ) : null}
          <div className="agent-brain-link">
            <span className="muted" style={{ fontSize: 12 }}>
              The ensemble agent (Agent 10) votes with these same weights. Accuracy is measured on closed round trips, after costs.
            </span>
            <Link className="btn slim" to="/paper?tab=brain">Open Bot Brain →</Link>
          </div>
        </div>
      </div>

      <div className="muted agent-disclaimer">
        {data.config.note} {data.config.costNote} Updated {new Date(data.ts).toLocaleString('en-IN')}.
      </div>
    </div>
  );
}
