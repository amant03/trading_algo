import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import StockLink from './StockLink';
import { fetchWithTimeout } from '../api';
import { fmtCompact, fmtSessionStamp } from '../format';
import { rollupBook } from '../lib/paperBook';
import { intradayDay, isLongTermHorizon, longTermDayTotal, longTermSnapshot } from '../lib/paperHorizons';
import {
  formatIstDateTime,
  istToday,
  mergeLiveToday,
  resolveTodayDay,
  shouldPollLiveToday,
} from '../lib/agentLeagueDay';
import { withKiteCliBot } from '../lib/kiteCliBot';
import {
  formatCount,
  formatRelativeAge,
  formatWinLoss,
  joinMeta,
  sessionStatusText,
} from '../lib/paperFormat';
import Modal from './Modal';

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
  exitClass: 'entry' | 'eod' | 'stop-loss' | 'take-profit' | 'trail-stop' | 'signal-exit' | 'news-exit' | string;
  reason: string;
  tech: string;
  stopPrice: number | null;
  targetPrice: number | null;
  newsDriven?: boolean;
  setup?: SetupFeatures;
  dir?: 1 | -1;
  horizon?: 'intraday' | 'swing' | 'trend';
}

interface AgentOpen {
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
  dir?: 1 | -1;
  horizon: 'intraday' | 'swing' | 'trend';
}

interface AgentBook {
  horizon: 'intraday' | 'swing' | 'trend';
  allocated: number;
  cash: number;
  equity: number;
  realizedPnl: number;
  dayPnl: number;
  wins: number;
  losses: number;
  roundTrips: number;
}

interface AgentLongTerm {
  dayPnl: number;
  dayPnlPct?: number;
  cash: number;
  equity: number;
  allocated: number;
  realizedPnl: number;
  wins: number;
  losses: number;
  roundTrips: number;
  winRate: number | null;
  biggestWin: number;
  biggestLoss: number;
  trades: Trade[];
  open: AgentOpen[];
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
  books?: AgentBook[];
  longTerm?: AgentLongTerm;
  riskNote?: string;
  open: AgentOpen[];
}

interface DayFile {
  date: string;
  weekday: string;
  status: 'open' | 'closed' | 'holiday';
  bars: number;
  totalPnl: number;
  longTermPnl?: number;
  riskMode?: string;
  repeats?: unknown[];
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

interface ChallengeNote {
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
    intradayCapital?: number;
    longTermCapital?: number;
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
    challengers: ChallengeNote[];
    mistakes: Mistake[];
    trips?: LessonTrip[];
    featureEdges?: FeatureStat[];
    agentEdges?: Record<string, FeatureStat[]>;
    entryCutoff: Record<string, number>;
    symbolAvoid: Record<string, string[]>;
  };
}

// Read the Vercel proxy plus direct mirrors. The live workflow publishes
// every 15 minutes during the session; the freshest session/ts wins below.
const AGENT_URLS = [
  '/data/paper/agents.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/agents.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/paper/agents.json',
  '/paper/agents.json',
];

const inr = (n: number | null | undefined, digits = 0): string =>
  n == null || !isFinite(n)
    ? '—'
    : `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: digits })}`;

const cls = (n: number | null | undefined): string => (n == null ? '' : n > 0.004 ? 'up' : n < -0.004 ? 'down' : '');

/** One value that covers almost every trip cannot discriminate — drop it. */
function informativeEdges(edges: FeatureStat[]): FeatureStat[] {
  const totals = new Map<string, number>();
  for (const e of edges) totals.set(e.feature, (totals.get(e.feature) ?? 0) + e.n);
  return edges.filter((e) => e.n / Math.max(1, totals.get(e.feature) ?? e.n) <= 0.85);
}

const signedPct = (n: number | null | undefined, digits = 2): string =>
  n == null || !isFinite(n) ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;

const prettyDate = (date: string): string => {
  const d = new Date(`${date}T12:00:00`);
  return isNaN(d.getTime())
    ? date
    : d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

const shortDate = (date: string): string => {
  const d = new Date(`${date}T12:00:00`);
  return isNaN(d.getTime())
    ? date
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

/** Weekday plus the bar clock, e.g. "Thu 15:10". Trades store time only. */
const dateTime = (date: string, time: string): string => {
  const d = new Date(`${date}T12:00:00`);
  const day = isNaN(d.getTime())
    ? date
    : d.toLocaleDateString('en-IN', { weekday: 'short' });
  return time ? `${day} ${time}` : day;
};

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
  pattern_breakout: 'Pattern breakout',
  pattern_reversal: 'Pattern reversal',
  pattern_confluence: 'Pattern confluence',
  kite_cli: 'Kite CLI checklist',
};

const EXIT_LABEL: Record<string, string> = {
  entry: 'Entry',
  eod: '15:15 square-off',
  'stop-loss': '2% stop-loss',
  'take-profit': '+2.5% take-profit',
  'trail-stop': 'Trail stop',
  'signal-exit': 'Signal exit',
  'news-exit': 'News exit',
};

const strategyLabel = (id: string): string => STRAT_LABEL[id] ?? id.replace(/_/g, ' ');
const exitLabel = (t: Trade): string =>
  t.exitClass === 'entry' ? 'Entry' : EXIT_LABEL[t.exitClass] ?? t.exitClass.replace(/_/g, ' ');
const horizonLabel = (h?: string): string => (h === 'swing' ? 'Swing' : h === 'trend' ? 'Trend' : 'Intraday');
const tradeAction = (t: Trade): string => {
  if (t.dir === -1) return t.exitClass === 'entry' ? 'Shorted' : 'Covered';
  return t.side === 'BUY' ? 'Bought' : 'Sold';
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
  const gradId = `agent-eq-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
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
  const area = `M${line.replace(/ /g, ' L')} L${xOf(pts.length - 1).toFixed(1)},${height} L${xOf(0).toFixed(1)},${height} Z`;
  const up = pts[pts.length - 1] >= 0;
  const zero = yOf(0);
  const tone = up ? 'var(--up)' : 'var(--down)';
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
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone} stopOpacity="0.22" />
          <stop offset="100%" stopColor={tone} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line className="agent-equity-zero" x1={padX} x2={width - padX} y1={zero} y2={zero} />
      <path className={up ? 'agent-equity-area up' : 'agent-equity-area down'} d={area} style={{ fill: `url(#${gradId})` }} />
      <polyline className={up ? 'agent-equity-line up' : 'agent-equity-line down'} points={line} fill="none" />
      <circle className={up ? 'up' : 'down'} cx={xOf(pts.length - 1)} cy={yOf(pts[pts.length - 1])} r="2.6" />
    </svg>
  );
}

type SessionTrade = Trade & {
  sessionDate: string;
  agentId: string;
  agentNum: number;
  agentName: string;
  ord: number;
};

function sessionRows(day: DayFile): SessionTrade[] {
  const rows = day.agents.flatMap((a) =>
    a.trades.map((t, i) => ({
      ...t,
      sessionDate: day.date,
      agentId: a.id,
      agentNum: a.num,
      agentName: a.name,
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

function tradeColumns(showDate: boolean, showAgent: boolean): string {
  const parts = [
    ...(showDate ? ['5.2rem'] : []),
    showAgent ? '9.5rem' : '2.8rem',
    '4.8rem',
    '3.4rem',
    '2.1rem',
    '4.8rem',
    '5.2rem',
    '7.2rem',
    'minmax(190px, 1fr)',
  ];
  return parts.join(' ');
}

function TradesTable({
  rows,
  showDate = false,
  showAgent = false,
  empty = 'No trades recorded.',
}: {
  rows: SessionTrade[];
  showDate?: boolean;
  showAgent?: boolean;
  empty?: string;
}) {
  if (!rows.length) return <div className="empty">{empty}</div>;
  return (
    <div className="pt-trade-scroll">
      <div className="pt-trades" style={{ ['--pt-cols' as string]: tradeColumns(showDate, showAgent) }}>
        <div className="pt-tr head">
          {showDate && <span>Date</span>}
          <span>{showAgent ? 'Bot / time' : 'Time'}</span>
          <span>Symbol</span>
          <span>Action</span>
          <span className="pt-right">Qty</span>
          <span className="pt-right">Price</span>
          <span className="pt-right">P&amp;L</span>
          <span>Exit</span>
          <span>Why</span>
        </div>
        {rows.map((t) => (
          <div className="pt-tr" key={`${t.sessionDate}-${t.agentId}-${t.time}-${t.symbol}-${t.side}-${t.ord}`}>
            {showDate && <span className="mono muted pt-when">{shortDate(t.sessionDate)}</span>}
            {showAgent ? (
              <span className="pt-who pt-when">
                <b>{t.agentName}</b>
                <span className="muted">{showDate ? t.time : joinMeta([shortDate(t.sessionDate), t.time])}</span>
              </span>
            ) : (
              <span className="mono muted pt-when">{t.time}</span>
            )}
            <span>
              <StockLink className="mono" symbol={t.symbol}>{t.symbol}</StockLink>
            </span>
            <span className={t.side === 'BUY' ? 'up' : 'down'} style={{ fontWeight: 700 }}>
              {tradeAction(t)}
            </span>
            <span className="mono pt-right">{t.qty}</span>
            <span className="mono pt-right">{inr(t.price, 2)}</span>
            <span className={`${cls(t.exitClass !== 'entry' ? t.pnl : null)} pt-right`} style={{ fontWeight: 600 }}>
              {t.exitClass !== 'entry' ? `${inr(t.pnl)}${t.retPct != null ? ` (${signedPct(t.retPct)})` : ''}` : '—'}
            </span>
            <span>
              <span className={`agent-exit ${t.exitClass}`}>{exitLabel(t)}</span>
              {t.horizon && t.horizon !== 'intraday' && <span className="pt-hz">{horizonLabel(t.horizon)}</span>}
              {t.newsDriven && <span className="agent-news">News</span>}
            </span>
            <span className="pt-why">
              <span>{t.reason}</span>
              {t.setup && (
                <span className="muted pt-setup">
                  {t.setup.rsi} · {t.setup.trend} · {t.setup.volume} · {t.setup.time}
                </span>
              )}
              {t.tech && <span className="mono muted pt-tech">{t.tech}</span>}
              {t.stopPrice != null && (
                <span className="muted pt-levels">stop {inr(t.stopPrice, 2)} · target {inr(t.targetPrice, 2)}</span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OpenPositions({ agent, sessionDate }: { agent: AgentDay; sessionDate: string }) {
  if (!agent.open.length) return null;
  return (
    <div className="pt-subblock">
      <div className="pt-subhead">Held now — marked to the latest 5-minute bar</div>
      <div className="pt-open">
        <div className="pt-open-row head">
          <span>Symbol</span><span>Qty</span><span>Entry</span><span>Last</span><span>Day</span><span>Unrealised</span><span>Bought</span>
        </div>
        {agent.open.map((p) => (
          <div className="pt-open-row" key={p.symbol}>
            <span><StockLink className="mono" symbol={p.symbol}>{p.symbol}</StockLink></span>
            <span className="mono">{p.qty}</span>
            <span className="mono">{inr(p.entryPrice, 2)}</span>
            <span className="mono">
              {inr(p.lastPrice, 2)}
              <span className="stock-updated">{p.lastTs ? `NSE: ${fmtSessionStamp(p.lastTs)}` : 'NSE: —'}</span>
              <span className="stock-updated">Vol {(p.dayVolume ?? 0) > 0 ? fmtCompact(p.dayVolume ?? 0) : '—'}</span>
            </span>
            <span className={cls(p.dayChange)}>
              {p.dayChange == null ? '—' : `${p.dayChange >= 0 ? '+' : ''}${inr(p.dayChange)}`}
              {p.dayChangePct == null ? null : <small> ({signedPct(p.dayChangePct, 2)})</small>}
            </span>
            <span className={cls(p.unrealized)}>{inr(p.unrealized)}</span>
            <span className="mono muted pt-when">{dateTime(sessionDate, p.entryTime)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AllTradesModal({
  open,
  onClose,
  day,
  onOpenAgent,
}: {
  open: boolean;
  onClose: () => void;
  day: DayFile;
  onOpenAgent: (agentId: string) => void;
}) {
  const rows = useMemo(() => sessionRows(day), [day]);
  const [agentFilter, setAgentFilter] = useState('all');

  useEffect(() => {
    if (open) setAgentFilter('all');
  }, [open, day.date]);

  const tradedAgents = useMemo(() => {
    const seen = new Map<string, { num: number; name: string }>();
    for (const t of rows) if (!seen.has(t.agentId)) seen.set(t.agentId, { num: t.agentNum, name: t.agentName });
    return [...seen.entries()].sort((a, b) => a[1].num - b[1].num);
  }, [rows]);

  const shown = agentFilter === 'all' ? rows : rows.filter((t) => t.agentId === agentFilter);
  const sells = shown.filter((t) => t.side === 'SELL');
  const wins = sells.filter((t) => t.pnl > 0).length;
  const realized = sells.reduce((s, t) => s + t.pnl, 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow={`All bots · ${prettyDate(day.date)}`}
      title={`Every trade · ${rows.length} fill${rows.length === 1 ? '' : 's'}`}
      className="pt-modal"
      footer={
        <div className="pt-modal-foot">
          <span className="muted">
            {joinMeta([formatCount(sells.length, 'round trip'), formatWinLoss(wins, sells.length - wins)])} · realised{' '}
            <b className={cls(realized)}>{inr(realized)}</b>
          </span>
          <span className="muted pt-modal-hint">Newest fill first · simulated fills, 0.05% slippage per side</span>
        </div>
      }
    >
      <div className="pt-modal-toolbar">
        <label htmlFor="pt-bot-filter">Bot</label>
        <select id="pt-bot-filter" value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)}>
          <option value="all">All bots ({rows.length} fills)</option>
          {tradedAgents.map(([id, a]) => (
            <option key={id} value={id}>{a.name}</option>
          ))}
        </select>
        {agentFilter !== 'all' && (
          <button type="button" className="btn slim" onClick={() => onOpenAgent(agentFilter)}>
            Bot details
          </button>
        )}
      </div>
      <TradesTable
        rows={shown}
        showAgent
        empty="No fills in this session — every bot stayed in cash until its setup triggered."
      />
    </Modal>
  );
}

function AgentModal({
  open,
  onClose,
  agent,
  day,
  days,
  leader,
  brain,
  edges,
}: {
  open: boolean;
  onClose: () => void;
  agent: AgentDay | null;
  day: DayFile;
  days: DayFile[];
  leader: LeaderRow | undefined;
  brain: AgentBrain | undefined;
  edges: FeatureStat[] | undefined;
}) {
  const [allSessions, setAllSessions] = useState(false);

  useEffect(() => {
    if (open) setAllSessions(false);
  }, [open, agent?.id]);

  const history = useMemo<SessionTrade[]>(() => {
    if (!agent) return [];
    return days
      .flatMap((d) => {
        const a = d.agents.find((x) => x.id === agent.id);
        if (!a) return [];
        return a.trades.map((t, i) => ({
          ...t,
          sessionDate: d.date,
          agentId: a.id,
          agentNum: a.num,
          agentName: a.name,
          ord: i,
        }));
      })
      .sort((a, b) => {
        if (a.sessionDate !== b.sessionDate) return a.sessionDate < b.sessionDate ? 1 : -1;
        return a.time < b.time ? 1 : -1;
      });
  }, [agent, days]);

  if (!agent) return null;

  const thisSession: SessionTrade[] = agent.trades.map((t, i) => ({
    ...t,
    sessionDate: day.date,
    agentId: agent.id,
    agentNum: agent.num,
    agentName: agent.name,
    ord: i,
  }));
  const rows = allSessions ? history : thisSession;
  const sessionsWithTrades = new Set(history.map((t) => t.sessionDate)).size;
  const mine = informativeEdges(edges ?? []);
  const myBest = [...mine]
    .filter((e) => e.n >= 4 && (e.winRate ?? 0) >= 55 && e.avgPnl > 0)
    .sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0) || b.avgPnl - a.avgPnl)[0];
  const myWorst = [...mine]
    .filter((e) => e.n >= 4 && (e.winRate ?? 100) <= 40 && e.avgPnl < 0)
    .sort((a, b) => (a.winRate ?? 0) - (b.winRate ?? 0) || a.avgPnl - b.avgPnl)[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow={`${strategyLabel(agent.strategy)} · ${prettyDate(day.date)}`}
      title={agent.name}
      className="pt-modal"
      footer={
        <div className="pt-modal-foot">
          <span className="muted">
            {agent.rules.length} rules · max loss {inr(agent.maxLossCap)} per trade · intraday flat by 15:15 · long-term books in the Long term tab
          </span>
          <span className="muted pt-modal-hint">Simulated fills, 0.05% slippage per side</span>
        </div>
      }
    >
      <p className="pt-modal-lede">{agent.logic}</p>

      <div className="pt-stats">
        <div>
          <span>Session P&amp;L</span>
          <b className={cls(agent.dayPnl)}>
            {agent.dayPnl >= 0 ? '+' : ''}{inr(agent.dayPnl)}
          </b>
          <small>{signedPct(agent.dayPnlPct)}</small>
        </div>
        <div>
          <span>All sessions</span>
          <b className={cls(leader?.totalPnl)}>{leader ? inr(leader.totalPnl) : '—'}</b>
          <small>{leader ? `${signedPct(leader.totalRetPct)} return` : '—'}</small>
        </div>
        <div>
          <span>Record</span>
          <b>{agent.wins}–{agent.losses}</b>
          <small>{agent.winRate == null ? 'no closed trades yet' : `${formatWinLoss(agent.wins, agent.losses)}`}</small>
        </div>
        <div>
          <span>Round trips</span>
          <b>{agent.roundTrips}</b>
          <small>{agent.trades.length} fill{agent.trades.length === 1 ? '' : 's'} this session</small>
        </div>
        <div>
          <span>Best / worst</span>
          <b><span className="up">{inr(agent.biggestWin)}</span> / <span className="down">{inr(agent.biggestLoss)}</span></b>
          <small>closed trades</small>
        </div>
        <div>
          <span>Brain trust</span>
          <b>{brain ? `${brain.weight.toFixed(2)}×` : '1.00×'}</b>
          <small>{brain ? `${brain.confidence}% confidence` : 'no history yet'}</small>
        </div>
      </div>

      {agent.books && agent.books.length > 0 && (
        <div className="pt-book-grid">
          {agent.books.map((b) => (
            <div key={b.horizon}>
              <span>{horizonLabel(b.horizon)} book</span>
              <b className={cls(b.dayPnl)}>
                {b.dayPnl >= 0 ? '+' : ''}{inr(b.dayPnl)}
              </b>
              <small>
                {inr(b.realizedPnl)} realised · equity {inr(b.equity)} · {b.roundTrips} trip{b.roundTrips === 1 ? '' : 's'} today
              </small>
            </div>
          ))}
        </div>
      )}

      <div className="pt-rule-row">
        {agent.rules.map((r) => (
          <span className="agent-rule" key={r}>{r}</span>
        ))}
        <span className="agent-rule stop">max loss {inr(agent.maxLossCap)}</span>
      </div>

      {(myBest || myWorst) && (
        <div className="pt-edge-note">
          {myBest && (
            <span>
              <b>Its edge:</b> {myBest.value} — {myBest.winRate}% win over {myBest.n} of its trips ({inr(myBest.avgPnl)} avg)
            </span>
          )}
          {myWorst && (
            <span>
              <b>Its repeat-loss tape:</b> {myWorst.value} — {myWorst.winRate}% win over {myWorst.n} of its trips ({inr(myWorst.avgPnl)} avg)
            </span>
          )}
        </div>
      )}

      <OpenPositions agent={agent} sessionDate={day.date} />

      <div className="pt-modal-tabs" role="group" aria-label="Trade history range">
        <button
          type="button"
          aria-pressed={!allSessions}
          className={!allSessions ? 'active' : ''}
          onClick={() => setAllSessions(false)}
        >
          This session · {thisSession.length} fill{thisSession.length === 1 ? '' : 's'}
        </button>
        <button
          type="button"
          aria-pressed={allSessions}
          className={allSessions ? 'active' : ''}
          onClick={() => setAllSessions(true)}
        >
          All sessions · {history.length} fill{history.length === 1 ? '' : 's'}
        </button>
      </div>

      <div className="pt-modal-session muted">
        {allSessions
          ? `${sessionsWithTrades} sessions with fills · newest first`
          : prettyDate(day.date)}
      </div>

      <TradesTable
        rows={rows}
        showDate={allSessions}
        empty={
          allSessions
            ? 'No transactions stored for this agent yet.'
            : agent.riskNote ?? 'No fills this session — the bot waited for its setup and stayed in cash.'
        }
      />
    </Modal>
  );
}

function BotRow({
  agent: a,
  rank,
  leader,
  onOpen,
}: {
  agent: AgentDay;
  rank: number | null;
  leader: LeaderRow | undefined;
  onOpen: () => void;
}) {
  const sittingOut = a.trades.length === 0;
  const metaLine = sittingOut
    ? strategyLabel(a.strategy)
    : joinMeta([
        strategyLabel(a.strategy),
        formatCount(a.trades.length, 'fill'),
        a.wins + a.losses > 0 ? formatWinLoss(a.wins, a.losses) : null,
      ]);
  return (
    <tr className={`pt-bot-tr${sittingOut ? ' idle' : ''}`}>
      <td className="pt-bot-rank">{rank ?? '—'}</td>
      <td className="pt-bot-id">
        <div className="pt-bot-name">{a.name}</div>
        <div className="pt-bot-meta">{metaLine}</div>
        {sittingOut && a.riskNote && !a.riskNote.startsWith('Benched by cooloff') && (
          <div className="pt-bot-note">{a.riskNote}</div>
        )}
      </td>
      <td className="pt-num pt-bot-pnl">
        {sittingOut && Math.abs(a.dayPnl) < 0.005 ? (
          <>
            <b className="muted">—</b>
            <span className="pt-sub">No trades</span>
          </>
        ) : (
          <>
            <b className={cls(a.dayPnl)}>{a.dayPnl >= 0 ? '+' : ''}{inr(a.dayPnl)}</b>
            <span className="pt-sub">{signedPct(a.dayPnlPct)}</span>
          </>
        )}
      </td>
      <td className="pt-num pt-bot-total">
        <b className={cls(leader?.totalPnl)}>
          {leader ? `${leader.totalPnl >= 0 ? '+' : ''}${inr(leader.totalPnl)}` : '—'}
        </b>
        <span className="pt-sub">{leader ? signedPct(leader.totalRetPct) : 'No history'}</span>
      </td>
      <td className="pt-bot-trend pt-col-path">
        {leader && leader.spark.length > 1
          ? <EquityPath values={leader.spark} width={96} height={28} labelled={`${a.name} cumulative P&L`} />
          : <span className="muted">—</span>}
      </td>
      <td className="pt-col-action">
        <button
          type="button"
          className="pt-row-link"
          aria-label={`See trades for ${a.name}`}
          onClick={onOpen}
        >
          See trades
        </button>
      </td>
    </tr>
  );
}

function OverallBook({ days, onOpenDay }: { days: DayFile[]; onOpenDay: (date: string) => void }) {
  const book = useMemo(() => rollupBook(days), [days]);
  if (!book.sessions) return <div className="empty">No sessions are stored yet.</div>;
  return (
    <>
      <section className="pt-summary">
        <div className="pt-summary-main">
          <div className="pt-summary-date">
            {joinMeta([`Overall P&L across ${formatCount(book.sessions, 'session')}`, `${shortDate(book.from)} – ${shortDate(book.to)}`])}
          </div>
          <div className={`pt-summary-pnl ${cls(book.totalPnl)}`}>
            {book.totalPnl >= 0 ? '+' : ''}{inr(book.totalPnl)}
          </div>
          <p className="pt-summary-sub">
            Intraday only — every bot combined across stored sessions. Swing and trend positions are in the Long term tab; weeks run Monday to Sunday.
          </p>
        </div>
      </section>

      <div className="pt-periods">
        <section className="panel pt-period-card">
          <h3>By month</h3>
          {book.months.map((period) => (
            <div className="pt-period" key={period.key}>
              <span>{period.label}</span>
              <span className="muted">{formatCount(period.sessions, 'session')}</span>
              <b className={cls(period.pnl)}>{period.pnl >= 0 ? '+' : ''}{inr(period.pnl)}</b>
            </div>
          ))}
        </section>
        <section className="panel pt-period-card">
          <h3>By week</h3>
          {book.weeks.map((period) => (
            <div className="pt-period" key={period.key}>
              <span>{period.label}</span>
              <span className="muted">{formatCount(period.sessions, 'session')}</span>
              <b className={cls(period.pnl)}>{period.pnl >= 0 ? '+' : ''}{inr(period.pnl)}</b>
            </div>
          ))}
        </section>
      </div>

      <section className="pt-bots">
        <div className="pt-bots-head">
          <div>
            <h2>Bots by total profit</h2>
            <p className="hint">Each row shows intraday P&amp;L across every stored session. A date opens that session.</p>
          </div>
        </div>
        <div className="pt-overall-list">
          {book.bots.map((bot, i) => (
            <article className="pt-overall-bot" key={bot.id}>
              <div className="pt-overall-bot-main">
                <span className="pt-rank">{i + 1}</span>
                <div className="pt-overall-bot-name">
                  <b>{bot.name}</b>
                  <small>{strategyLabel(bot.strategy)}</small>
                </div>
                <div className="pt-overall-bot-pnl">
                  <b className={cls(bot.totalPnl)}>{bot.totalPnl >= 0 ? '+' : ''}{inr(bot.totalPnl)}</b>
                  <small>
                    {joinMeta([formatCount(bot.tradedDays.length, 'day'), formatWinLoss(bot.wins, bot.losses)])}
                  </small>
                </div>
              </div>
              <div className="pt-daychips">
                {bot.tradedDays.length === 0 ? (
                  <span className="muted">No trades in these sessions</span>
                ) : (
                  bot.tradedDays.map((traded) => (
                    <button
                      type="button"
                      key={traded.date}
                      className="pt-daychip"
                      title={prettyDate(traded.date)}
                      onClick={() => onOpenDay(traded.date)}
                    >
                      <span>{shortDate(traded.date)}</span>
                      <span className={cls(traded.pnl)}>{traded.pnl >= 0 ? '+' : ''}{inr(traded.pnl)}</span>
                    </button>
                  ))
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

export default function AgentLeague({ scope = 'history' }: { scope?: 'history' | 'today' }) {
  const [data, setData] = useState<AgentsFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const userPickedDate = useRef(false);
  const [allOpen, setAllOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState<string | null>(null);
  const [dateSpan, setDateSpan] = useState<'recent' | 'all'>('recent');
  const [bookView, setBookView] = useState<'session' | 'overall'>('session');
  const sessionListRef = useRef<HTMLDivElement>(null);
  const [canNewer, setCanNewer] = useState(false);
  const [canOlder, setCanOlder] = useState(false);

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
          // A mirror can be hours behind on the CDN. Prefer the file whose
          // newest session is later, then the later publish timestamp.
          const aDay = a.json.today?.date ?? a.json.days[0]?.date ?? '';
          const bDay = b.json.today?.date ?? b.json.days[0]?.date ?? '';
          if (aDay !== bDay) return aDay < bDay ? 1 : -1;
          return b.stamp - a.stamp;
        })[0];
      if (!live) return;
      if (best) {
        let payload = best.json;
        let payloadStamp = best.stamp;
        if (scope === 'today') {
          const publishedDays = [
            ...(payload.today ? [payload.today] : []),
            ...payload.days,
          ];
          if (shouldPollLiveToday(new Date(), publishedDays)) {
            try {
              // No cache-buster here: Vercel's CDN caches this replay for ~30s
              // so many viewers share one Yahoo fetch/replay.
              const res = await fetchWithTimeout(
                '/api/live?paper=today',
                { cache: 'no-store' },
                25_000,
              );
              if (res.ok) {
                const ct = res.headers.get('content-type') ?? '';
                if (!ct.includes('text/html')) {
                  const liveJson = (await res.json()) as { ts: string; today: DayFile | null };
                  if (liveJson?.today && liveJson.today.date === istToday()) {
                    payload = mergeLiveToday(payload, liveJson);
                    payloadStamp = Math.max(payloadStamp, Date.parse(liveJson.ts) || 0);
                  }
                }
              }
            } catch {
              // Live replay unavailable — keep the published session.
            }
          }
        }
        if (!live) return;
        setData((prev) => {
          if (!prev) return payload;
          const prevDay = prev.today?.date ?? prev.days[0]?.date ?? '';
          const nextDay = payload.today?.date ?? payload.days[0]?.date ?? '';
          if (nextDay !== prevDay) return nextDay > prevDay ? payload : prev;
          const prevStamp = Date.parse(prev.ts) || 0;
          return payloadStamp >= prevStamp ? payload : prev;
        });
        setErr(null);
        setSelectedDate((prev) => {
          const today = istToday();
          const dates = payload.days
            .map((d) => d.date)
            .filter((d) => (scope === 'today' ? d === today : d !== today))
            .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
          // Default to the newest session. Only keep an older day when the
          // person explicitly chose it from the session picker.
          if (userPickedDate.current && prev && dates.includes(prev)) return prev;
          return dates[0] ?? null;
        });
      } else {
        setErr('The bot league has not been published yet — it is generated by the automation run.');
      }
    };
    void load();
    // Today's live replay is polled faster so a fresh fill shows within ~30s.
    const t = setInterval(load, scope === 'today' ? 30_000 : 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [scope]);

  const calendarToday = istToday();
  // Paper Trades is the intraday book only. Older published days still carry
  // swing/trend P&L at the top level, so normalize every day to its intraday
  // book before anything on this page reads dayPnl/totalPnl/trades.
  const intradayDays = useMemo(() => (data ? data.days.map((d) => intradayDay(d)) : []), [data]);
  const intradayToday = useMemo(() => (data?.today ? intradayDay(data.today) : null), [data]);
  const todayDay = useMemo(() => {
    if (!data) return null;
    // data.today normally duplicates days[0]; include it so a file whose
    // days[] lags its today card still resolves to that session. Only today's
    // own session is accepted — never substitute an earlier trading day.
    const candidates = intradayToday && !intradayDays.some((d) => d.date === intradayToday.date)
      ? [intradayToday, ...intradayDays]
      : intradayDays;
    return resolveTodayDay(candidates, calendarToday);
  }, [data, intradayDays, intradayToday, calendarToday]);
  const sessionDays = useMemo(() => {
    return intradayDays.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [intradayDays]);
  const visibleSessions = useMemo(() => {
    if (dateSpan === 'all') return sessionDays;
    return sessionDays.filter((d) => d.date !== calendarToday).slice(0, 5);
  }, [sessionDays, dateSpan, calendarToday]);
  const latestSession = sessionDays[0] ?? null;
  const usingLatestFallback = scope === 'today' && !todayDay && Boolean(latestSession);
  const day = useMemo(() => {
    if (scope === 'today') return todayDay ?? latestSession;
    return visibleSessions.find((d) => d.date === selectedDate) ?? visibleSessions[0] ?? null;
  }, [scope, todayDay, latestSession, visibleSessions, selectedDate]);

  const rawDays = useMemo(() => {
    if (!data) return [];
    return data.today && !data.days.some((d) => d.date === data.today?.date)
      ? [data.today, ...data.days]
      : data.days;
  }, [data]);
  const rawDay = useMemo(() => {
    if (!rawDays.length || !day) return null;
    return rawDays.find((d) => d.date === day.date) ?? null;
  }, [rawDays, day]);

  // Same session, three books: keep the headline intraday-only, but show the
  // swing and trend fills for this exact day in their own sub-section so
  // nothing is hidden from the date view.
  const longTermDayView = useMemo(() => {
    if (!rawDay) return null;
    type BookRow = AgentBook & { agentId: string; agentNum: number; agentName: string };
    const bookRows: BookRow[] = [];
    const rows: SessionTrade[] = [];
    const openRows: (AgentOpen & { agentId: string; agentNum: number; agentName: string })[] = [];
    for (const a of rawDay.agents) {
      for (const b of (a.books ?? []).filter((book) => isLongTermHorizon(book.horizon))) {
        bookRows.push({ ...b, agentId: a.id, agentNum: a.num, agentName: a.name });
      }
      const lt = longTermSnapshot(a);
      (lt.trades as Trade[]).forEach((t, i) => {
        rows.push({
          ...t,
          sessionDate: rawDay.date,
          agentId: a.id,
          agentNum: a.num,
          agentName: a.name,
          ord: i,
        });
      });
      (lt.open as AgentOpen[]).forEach((p) => {
        openRows.push({ ...p, agentId: a.id, agentNum: a.num, agentName: a.name });
      });
    }
    rows.sort((a, b) => {
      if (a.time !== b.time) return a.time < b.time ? 1 : -1;
      if (a.agentNum !== b.agentNum) return a.agentNum - b.agentNum;
      return b.ord - a.ord;
    });
    const round = (n: number): number => Math.round(n * 100) / 100;
    const horizonRows = (h: 'swing' | 'trend'): BookRow[] => bookRows.filter((b) => b.horizon === h);
    const swingPnl = round(horizonRows('swing').reduce((s, b) => s + b.dayPnl, 0));
    const trendPnl = round(horizonRows('trend').reduce((s, b) => s + b.dayPnl, 0));
    const swingTrips = horizonRows('swing').reduce((s, b) => s + b.roundTrips, 0);
    const trendTrips = horizonRows('trend').reduce((s, b) => s + b.roundTrips, 0);
    const bookPnl = round(bookRows.reduce((s, b) => s + (b.equity - b.allocated), 0));
    const total = longTermDayTotal(rawDay);
    return {
      ...total,
      swingPnl,
      trendPnl,
      swingTrips,
      trendTrips,
      bookPnl,
      bookRows,
      rows,
      openRows,
    };
  }, [rawDay]);

  useEffect(() => {
    const el = sessionListRef.current;
    if (!el) return;
    const sync = () => {
      setCanNewer(el.scrollLeft > 4);
      setCanOlder(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    el.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    return () => {
      el.removeEventListener('scroll', sync);
      observer.disconnect();
    };
  }, [dateSpan, bookView, visibleSessions, day?.date]);

  const leaders = useMemo(() => {
    const map = new Map<string, LeaderRow>();
    for (const row of data?.leaderboard ?? []) map.set(row.id, row);
    return map;
  }, [data]);

  const lessons = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    const cleanLesson = (text: string): string => text.replace(/^Agent\s+\d+\s+/, '');
    const historical = [...(data.evolution?.lessons ?? [])].reverse().map((l) => cleanLesson(l.text));
    for (const raw of [...historical, ...data.brain.lessons.map(cleanLesson)]) {
      if (seen.has(raw)) continue;
      seen.add(raw);
      out.push(raw);
    }
    return out.slice(0, 4);
  }, [data]);

  const bestEdge = useMemo(() => {
    const edges = informativeEdges(data?.evolution?.featureEdges ?? []);
    return [...edges]
      .filter((e) => e.n >= 6 && (e.winRate ?? 0) >= 55 && e.avgPnl > 0)
      .sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0) || b.avgPnl - a.avgPnl)[0] ?? null;
  }, [data]);

  const worstEdge = useMemo(() => {
    const edges = informativeEdges(data?.evolution?.featureEdges ?? []);
    return [...edges]
      .filter((e) => e.n >= 6 && (e.winRate ?? 100) <= 40 && e.avgPnl < 0)
      .sort((a, b) => (a.winRate ?? 0) - (b.winRate ?? 0) || a.avgPnl - b.avgPnl)[0] ?? null;
  }, [data]);

  const leagueSpark = useMemo(() => {
    if (!data) return [];
    const len = Math.max(...data.leaderboard.map((r) => r.spark.length), 0);
    return Array.from({ length: len }, (_, i) =>
      data.leaderboard.reduce((s, r) => s + (r.spark[i] ?? 0), 0),
    );
  }, [data]);

  if (err) return <div className="empty">{err}</div>;
  if (!data) return <div className="empty">Loading the bot league…</div>;
  if (!day) {
    return (
      <div className="empty">
        {scope === 'today'
          ? `Today’s NSE session (${prettyDate(calendarToday)}) has not been published yet. This page refreshes every minute — the earlier sessions are on the Paper Trades tab. Last league update: ${formatIstDateTime(data.ts)} IST.`
          : `No earlier sessions are stored yet. Today’s fills are on the Today’s trades tab.`}
      </div>
    );
  }

  const totalPnl = day.totalPnl;
  const booksCapital = day.agents.reduce(
    (s, a) => s + (a.books?.find((b) => b.horizon === 'intraday')?.allocated ?? 0),
    0,
  );
  const intradayCapital = data.config.intradayCapital ?? (booksCapital > 0 ? booksCapital : data.config.totalCapital);
  const equityFromAgents = day.agents.reduce((s, a) => s + (a.equity ?? 0), 0);
  const totalEquity = equityFromAgents > 0 ? equityFromAgents : intradayCapital + totalPnl;
  const profitable = day.agents.filter((a) => a.dayPnl > 0).length;
  const losing = day.agents.filter((a) => a.dayPnl < 0).length;
  const bestLoss = Math.min(...day.agents.map((a) => a.biggestLoss), 0);
  const sortedAgents = [...day.agents].sort((a, b) => b.dayPnl - a.dayPnl);
  const tradedAgents = sortedAgents.filter((a) => a.trades.length > 0);
  const idleAgents = sortedAgents
    .filter((a) => a.trades.length === 0)
    .sort((a, b) => (leaders.get(b.id)?.totalPnl ?? 0) - (leaders.get(a.id)?.totalPnl ?? 0));
  const rankedAgents = tradedAgents.length ? tradedAgents : sortedAgents;
  const worst = rankedAgents[rankedAgents.length - 1];
  const best = rankedAgents[0];
  const totalTrips = day.agents.reduce((s, a) => s + a.roundTrips, 0);
  const wins = day.agents.reduce((s, a) => s + a.wins, 0);
  const losses = day.agents.reduce((s, a) => s + a.losses, 0);
  const fills = day.agents.reduce((s, a) => s + a.trades.length, 0);
  const tradedBots = day.agents.filter((a) => a.trades.length > 0).length;
  const ageMin = Math.max(0, Math.floor((Date.now() - (Date.parse(data.ts) || Date.now())) / 60_000));
  const staleFeed = istMarketOpen() && ageMin > 20;
  const selectedAgent = agentOpen ? day.agents.find((a) => a.id === agentOpen) ?? null : null;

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
    <div className="pt-page">
      {usingLatestFallback && day && (
        <div className="panel" style={{ marginBottom: 14, padding: '10px 14px', fontSize: 12.5 }}>
          Today’s NSE session ({prettyDate(calendarToday)}) has not started or has not been published yet. Showing the
          latest published session: {prettyDate(day.date)}. Last league update: {formatIstDateTime(data.ts)} IST.
        </div>
      )}
      {scope === 'history' && (
        <div className="pt-sessions">
          <div className="pt-sessions-tools">
            <div className="pt-filter-group">
              <span className="pt-filter-label" id="pt-dates-label">Dates</span>
              <div className="pt-choice" role="group" aria-labelledby="pt-dates-label">
                <button type="button" aria-pressed={dateSpan === 'recent'} onClick={() => setDateSpan('recent')}>
                  Recent
                </button>
                <button type="button" aria-pressed={dateSpan === 'all'} onClick={() => setDateSpan('all')}>
                  All dates
                </button>
              </div>
            </div>
            <div className="pt-filter-group">
              <span className="pt-filter-label" id="pt-view-label">View</span>
              <div className="pt-choice" role="group" aria-labelledby="pt-view-label">
                <button type="button" aria-pressed={bookView === 'session'} onClick={() => setBookView('session')}>
                  This day
                </button>
                <button type="button" aria-pressed={bookView === 'overall'} onClick={() => setBookView('overall')}>
                  Overall P&amp;L
                </button>
              </div>
            </div>
          </div>
          {bookView === 'session' && (
            <div className="pt-session-scroller">
              <button
                type="button"
                className="pt-scroll"
                aria-label="Later sessions"
                title="Later sessions"
                disabled={!canNewer}
                onClick={() => sessionListRef.current?.scrollBy({ left: -280, behavior: 'smooth' })}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M10 3.5 5.5 8 10 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <div className="pt-session-list" ref={sessionListRef} role="group" aria-label="Session date">
                {visibleSessions.map((d) => (
                  <button
                    type="button"
                    key={d.date}
                    aria-pressed={d.date === day.date}
                    className={`pt-session${d.date === day.date ? ' active' : ''}`}
                    onClick={() => {
                      userPickedDate.current = true;
                      setSelectedDate(d.date);
                    }}
                    title={prettyDate(d.date)}
                  >
                    <span className="pt-session-top">
                      <span className="pt-session-day">{d.weekday.slice(0, 3)}</span>
                      <span className="pt-session-date">{shortDate(d.date)}</span>
                    </span>
                    <span className={`pt-session-pnl ${cls(d.totalPnl)}`}>
                      {d.totalPnl >= 0 ? '+' : ''}{inr(d.totalPnl)}
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="pt-scroll"
                aria-label="Earlier sessions"
                title="Earlier sessions"
                disabled={!canOlder}
                onClick={() => sessionListRef.current?.scrollBy({ left: 280, behavior: 'smooth' })}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="m6 3.5 4.5 4.5L6 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          )}
        </div>
      )}

      {scope === 'history' && bookView === 'overall' ? (
        <OverallBook
          days={intradayDays}
          onOpenDay={(date) => {
            setDateSpan('all');
            setBookView('session');
            userPickedDate.current = true;
            setSelectedDate(date);
          }}
        />
      ) : (
      <>
      <section className="pt-summary">
        <div className="pt-summary-main">
          <div className="pt-summary-date">
            {joinMeta([
              prettyDate(day.date),
              sessionStatusText(day.status),
              staleFeed ? `${formatRelativeAge(ageMin)} (delayed)` : formatRelativeAge(ageMin),
            ])}
          </div>
          <div className={`pt-summary-pnl ${cls(totalPnl)}`}>
            {totalPnl >= 0 ? '+' : ''}{inr(totalPnl)}
            <small>{signedPct((totalPnl / Math.max(intradayCapital, 1)) * 100)}</small>
          </div>
          <p className="pt-summary-sub">
            {joinMeta([
              `${inr(totalEquity)} equity`,
              `${tradedBots} of ${day.agents.length} bots traded`,
              formatCount(totalTrips, 'round trip'),
              formatWinLoss(wins, losses),
            ])}
          </p>
        </div>

        <div className="pt-summary-side">
          <div className="pt-summary-grid">
            <div>
              <span className="pt-stat-label">Bots in profit</span>
              <b className="pt-stat-name">{profitable} of {day.agents.length}</b>
              <span className="pt-stat-note">
                {joinMeta([`${losing} in loss`, `${day.agents.length - profitable - losing} flat`])}
              </span>
            </div>
            <div>
              <span className="pt-stat-label">Best bot</span>
              <b className="pt-stat-name">{best ? best.name : '—'}</b>
              <span className={`pt-stat-fig ${cls(best?.dayPnl)}`}>
                {best ? `${best.dayPnl >= 0 ? '+' : ''}${inr(best.dayPnl)}` : 'No trades'}
              </span>
            </div>
            <div>
              <span className="pt-stat-label">{worst && worst.dayPnl < 0 ? 'Worst bot' : 'Lowest bot'}</span>
              <b className="pt-stat-name">{worst ? worst.name : '—'}</b>
              <span className={`pt-stat-fig ${cls(worst?.dayPnl)}`}>
                {worst ? `${worst.dayPnl >= 0 ? '+' : ''}${inr(worst.dayPnl)}` : 'No trades'}
              </span>
            </div>
            <div>
              <span className="pt-stat-label">Largest single loss</span>
              <b className={`pt-stat-fig${bestLoss < 0 ? ' down' : ''}`}>{bestLoss < 0 ? inr(bestLoss) : '—'}</b>
              <span
                className={`pt-stat-note${
                  bestLoss < 0 && bestLoss < -data.config.capitalPerAgent * data.config.stopLossPct - 1 ? ' warn' : ''
                }`}
              >
                {bestLoss < 0
                  ? bestLoss < -data.config.capitalPerAgent * data.config.stopLossPct - 1
                    ? `Beyond the ${inr(data.config.capitalPerAgent * data.config.stopLossPct)} cap`
                    : `Within the ${inr(data.config.capitalPerAgent * data.config.stopLossPct)} (2%) cap`
                  : 'No losing exits this session'}
              </span>
            </div>
          </div>

          {leagueSpark.length > 1 && (
            <div className="pt-summary-chart">
              <div className="pt-summary-chart-head">
                <span>League path · last {leagueSpark.length} sessions</span>
                <b className={cls(leagueSpark.reduce((s, v) => s + v, 0))}>
                  {leagueSpark.reduce((s, v) => s + v, 0) >= 0 ? '+' : ''}{inr(leagueSpark.reduce((s, v) => s + v, 0))}
                </b>
              </div>
              <EquityPath values={leagueSpark} width={480} height={44} labelled="Combined cumulative P&L across sessions" />
            </div>
          )}
        </div>
      </section>

      <section className="pt-bots">
        <div className="pt-bots-head">
          <div>
            <h2>{scope === 'today' ? `Today’s bots · ${shortDate(day.date)}` : `Bots · ${shortDate(day.date)}`}</h2>
            <p className="hint">Ranked by session P&amp;L. Select a bot to inspect its trades.</p>
          </div>
          <button
            type="button"
            className="btn slim pt-all-trades-btn"
            disabled={!fills}
            onClick={() => setAllOpen(true)}
          >
            See all trades ({fills})
          </button>
        </div>

        <div className="pt-table-wrap">
          <table className="pt-ledger-table">
            <thead>
              <tr>
                <th className="pt-col-rank" scope="col">#</th>
                <th scope="col">Bot</th>
                <th className="pt-num" scope="col">Session P&amp;L</th>
                <th className="pt-num" scope="col">All sessions</th>
                <th className="pt-col-path" scope="col">Path</th>
                <th className="pt-col-action" scope="col"><span className="sr-only">Trades</span></th>
              </tr>
            </thead>
            <tbody>
              {tradedAgents.map((a, i) => (
                <BotRow key={a.id} agent={a} rank={i + 1} leader={leaders.get(a.id)} onOpen={() => setAgentOpen(a.id)} />
              ))}
              {idleAgents.length > 0 && (
                <tr className="pt-group-row">
                  <td colSpan={6}>No trades this session · {formatCount(idleAgents.length, 'bot')}</td>
                </tr>
              )}
              {idleAgents.map((a) => (
                <BotRow key={a.id} agent={a} rank={null} leader={leaders.get(a.id)} onOpen={() => setAgentOpen(a.id)} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {longTermDayView && (
        <section className="pt-longterm-sub">
          <div className="pt-section-head">
            <h2>Same session — intraday, swing and trend · {shortDate(day.date)}</h2>
            <p className="hint">
              Swing and trend positions are held across sessions and marked to this session’s close, separate from the intraday result above.
            </p>
          </div>
          <div className="pt-summary-grid pt-books-grid">
            <div>
              <span className="pt-stat-label">Intraday</span>
              <b className={`pt-stat-fig ${cls(totalPnl)}`}>{totalPnl >= 0 ? '+' : ''}{inr(totalPnl)}</b>
              <span className="pt-stat-note">{joinMeta([formatCount(totalTrips, 'round trip'), formatWinLoss(wins, losses)])}</span>
            </div>
            <div>
              <span className="pt-stat-label">Swing</span>
              <b className={`pt-stat-fig ${cls(longTermDayView.swingPnl)}`}>
                {longTermDayView.swingPnl >= 0 ? '+' : ''}{inr(longTermDayView.swingPnl)}
              </b>
              <span className="pt-stat-note">{formatCount(longTermDayView.swingTrips, 'closed trade')} today</span>
            </div>
            <div>
              <span className="pt-stat-label">Trend</span>
              <b className={`pt-stat-fig ${cls(longTermDayView.trendPnl)}`}>
                {longTermDayView.trendPnl >= 0 ? '+' : ''}{inr(longTermDayView.trendPnl)}
              </b>
              <span className="pt-stat-note">{formatCount(longTermDayView.trendTrips, 'closed trade')} today</span>
            </div>
            <div>
              <span className="pt-stat-label">Long-term P&amp;L open now</span>
              <b className={`pt-stat-fig ${cls(longTermDayView.bookPnl)}`}>
                {longTermDayView.bookPnl >= 0 ? '+' : ''}{inr(longTermDayView.bookPnl)}
              </b>
              <span className="pt-stat-note">
                {longTermDayView.openRows.length} open positions ·{' '}
                <Link to="/paper?tab=longterm">Long term tab</Link>
              </span>
            </div>
          </div>

          {longTermDayView.rows.length > 0 ? (
            <div style={{ marginTop: 12 }}>
              <div className="pt-subhead">Swing &amp; trend fills · {longTermDayView.rows.length}</div>
              <TradesTable rows={longTermDayView.rows} showAgent />
            </div>
          ) : (
            <div className="empty" style={{ marginTop: 10 }}>No swing or trend fills on this session.</div>
          )}

          {longTermDayView.openRows.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="pt-subhead">Long-term positions held at this session close</div>
              <div className="lt-table-wrap">
                <table className="lt-table">
                  <thead>
                    <tr>
                      <th>Bot</th><th>Book</th><th>Stock</th><th>Qty</th><th>Entry</th><th>Last</th><th>Unrealised</th><th>Entry time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {longTermDayView.openRows.map((p, i) => (
                      <tr key={`${p.agentId}-${p.horizon}-${p.symbol}-${i}`}>
                        <td>{p.agentName}</td>
                        <td>{horizonLabel(p.horizon)}</td>
                        <td><StockLink symbol={p.symbol}>{p.symbol}</StockLink></td>
                        <td className="mono">{p.qty}</td>
                        <td className="mono">{inr(p.entryPrice, 2)}</td>
                        <td className="mono">{inr(p.lastPrice, 2)}</td>
                        <td className={`mono ${cls(p.unrealized)}`}>{inr(p.unrealized)}</td>
                        <td className="mono muted">{p.entryTime}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="pt-learn">
        <div className="pt-learn-head">
          <h2>What the bots learned</h2>
          <Link className="btn slim" to="/paper?tab=brain">Open Bot Brain</Link>
        </div>
        <div className="pt-counterfactual">
          <span className="pt-stat-label">If capital followed the brain’s trust</span>
          <b className={`pt-stat-fig ${cls(trustWeightedPnl)}`}>{trustWeightedPnl >= 0 ? '+' : ''}{inr(trustWeightedPnl)}</b>
          <span className="pt-stat-note">
            vs {totalPnl >= 0 ? '+' : ''}{inr(totalPnl)} equal-weight · illustration — weights are learned after the
            session, not used to trade it
          </span>
        </div>
        {(bestEdge || worstEdge) && (
          <div className="pt-edges">
            {bestEdge && (
              <span>
                <b>Best remembered tape:</b> {bestEdge.value} — {bestEdge.winRate}% win over {bestEdge.n} trips
                ({inr(bestEdge.avgPnl)} avg)
              </span>
            )}
            {worstEdge && (
              <span>
                <b>Repeat-loss tape:</b> {worstEdge.value} — {worstEdge.winRate}% win over {worstEdge.n} trips
                ({inr(worstEdge.avgPnl)} avg)
              </span>
            )}
          </div>
        )}
        <ul className="pt-lessons">
          {lessons.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </section>

      <div className="muted agent-disclaimer">
        {day.agents.length} independent bots running the intraday paper book — longs and shorts — with ₹
        {intradayCapital.toLocaleString('en-IN')} of intraday capital across the league. Every trade is capped at a{' '}
        {Math.round(data.config.stopLossPct * 100)}% hard stop. Swing and trend trades for this session are listed
        separately above and in the Long term tab. {data.config.costNote} Updated {formatIstDateTime(data.ts)} IST.
      </div>
      </>
      )}

      <AllTradesModal
        open={allOpen}
        onClose={() => setAllOpen(false)}
        day={day}
        onOpenAgent={(id) => {
          setAllOpen(false);
          setAgentOpen(id);
        }}
      />
      <AgentModal
        open={agentOpen != null}
        onClose={() => setAgentOpen(null)}
        agent={selectedAgent}
        day={day}
        days={intradayDays}
        leader={selectedAgent ? leaders.get(selectedAgent.id) : undefined}
        brain={selectedAgent ? data.brain.agents[selectedAgent.id] : undefined}
        edges={selectedAgent ? data.evolution?.agentEdges?.[selectedAgent.id] : undefined}
      />
    </div>
  );
}
