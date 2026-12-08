import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithTimeout } from '../api';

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
}

const AGENT_URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/paper/agents.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/agents.json',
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

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="muted">—</span>;
  let run = 0;
  const pts = values.map((v) => (run += v));
  const w = 96;
  const h = 28;
  const min = Math.min(...pts, 0);
  const max = Math.max(...pts, 0);
  const span = Math.max(max - min, 1);
  const line = pts
    .map((v, i) => `${((i / (pts.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`)
    .join(' ');
  const color = pts[pts.length - 1] >= 0 ? 'var(--up)' : 'var(--down)';
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="agent-spark" aria-hidden="true">
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.8" />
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
        <span>Side</span>
        <span>Qty</span>
        <span>Price</span>
        <span>P&amp;L</span>
        <span>Exit</span>
        <span>Why / logic</span>
      </div>
      {trades.map((t, i) => (
        <div className="tr" key={`${t.sessionDate ?? date ?? ''}-${t.time}-${t.symbol}-${t.side}-${i}`}>
          <span className="mono muted">{dateTime(t.sessionDate ?? date ?? '', t.time)}</span>
          <span>
            <Link className="mono" to={`/stock/${t.symbol}`}>{t.symbol}</Link>
          </span>
          <span className={t.side === 'BUY' ? 'up' : 'down'} style={{ fontWeight: 700 }}>{t.side}</span>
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
  brain,
  active,
  onSelect,
}: {
  agent: AgentDay;
  rank: number;
  brain: AgentBrain | undefined;
  active: boolean;
  onSelect: () => void;
}) {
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
      {brain && (
        <div className="agent-trust">
          Brain trust <b>{brain.weight.toFixed(2)}×</b>
          <span className={brain.status === 'benched' ? 'down' : ''}>{brain.status === 'benched' ? 'benched' : `${brain.confidence}% confidence`}</span>
        </div>
      )}
    </button>
  );
}

export default function AgentLeague() {
  const [data, setData] = useState<AgentsFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = async () => {
      for (const url of AGENT_URLS) {
        try {
          const res = await fetchWithTimeout(url, { cache: 'no-store' }, 12_000);
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const json = (await res.json()) as AgentsFile;
          if (!json || !Array.isArray(json.days)) continue;
          if (live) {
            setData(json);
            setErr(null);
            setSelectedDate((prev) => prev ?? json.today?.date ?? json.days[0]?.date ?? null);
          }
          return;
        } catch {
          // try next mirror
        }
      }
      if (live) setErr('The agent league has not been published yet — it is generated by the automation run.');
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);

  const day = useMemo(() => {
    if (!data) return null;
    return data.days.find((d) => d.date === selectedDate) ?? data.today ?? data.days[0] ?? null;
  }, [data, selectedDate]);

  const rankOf = useMemo(() => {
    if (!data) return new Map<string, number>();
    return new Map([...data.leaderboard].sort((a, b) => b.totalPnl - a.totalPnl).map((r, i) => [r.id, i + 1]));
  }, [data]);

  const dayRank = useMemo(() => {
    if (!day) return new Map<string, number>();
    return new Map([...day.agents].sort((a, b) => b.dayPnl - a.dayPnl).map((a, i) => [a.id, i + 1]));
  }, [day]);

  if (err) return <div className="empty">{err}</div>;
  if (!data || !day) return <div className="empty">Loading the 10-agent league…</div>;

  const totalPnl = day.totalPnl;
  const totalEquity = data.config.totalCapital + totalPnl;
  const profitable = day.agents.filter((a) => a.dayPnl > 0).length;
  const losing = day.agents.filter((a) => a.dayPnl < 0).length;
  const bestLoss = Math.min(...day.agents.map((a) => a.biggestLoss), 0);
  const worst = [...day.agents].sort((a, b) => a.dayPnl - b.dayPnl)[0];
  const best = [...day.agents].sort((a, b) => b.dayPnl - a.dayPnl)[0];
  const selected = day.agents.find((a) => a.id === selectedAgent) ?? null;
  const calendarToday = istToday();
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

  return (
    <div className="agent-league">
      <div className="agent-explainer panel reveal">
        <div>
          <span className="section-kicker">What this is</span>
          <h3>Ten agents. ₹10,000 each. One clean scoreboard.</h3>
          <p>
            Every agent runs a different strategy on NSE 5-minute bars. Each starts the session with a fresh
            <b> ₹{data.config.capitalPerAgent.toLocaleString('en-IN')}</b>, can lose at most
            <b> {Math.round(data.config.stopLossPct * 100)}% per trade</b> ({inr(data.config.capitalPerAgent * data.config.stopLossPct)}),
            and is flat by 15:15. Click any agent to see today’s trades, every past fill, the indicator logic, and the exit reason.
          </p>
        </div>
        <div className="agent-session-pick">
          <label htmlFor="agent-day">Session</label>
          <select
            id="agent-day"
            value={day.date}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setSelectedAgent(null);
            }}
          >
            {data.days.map((d) => (
              <option key={d.date} value={d.date}>
                {d.date} · {d.weekday}
              </option>
            ))}
          </select>
          <span className={`agent-status ${day.status}`}>{day.status === 'open' ? 'SESSION LIVE' : 'CLOSED'}</span>
        </div>
      </div>

      <div className="agent-summary panel reveal">
        <div className="agent-summary-main">
          <div className="muted small">{day.status === 'open' ? 'League P&L today' : `League P&L · ${prettyDate(day.date)}`}</div>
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

      <div className="agent-cards">
        {[...day.agents]
          .sort((a, b) => b.dayPnl - a.dayPnl)
          .map((a) => (
            <AgentCard
              key={a.id}
              agent={a}
              rank={dayRank.get(a.id) ?? 0}
              brain={data.brain.agents[a.id]}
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

      <div className="grid-2 agent-bottom">
        <div className="panel reveal">
          <div className="panel-title">
            <h3>League table · last {data.days.length} sessions</h3>
            <span className="hint">cumulative, not just today</span>
          </div>
          <div className="table agent-leaderboard">
            <div className="tr head">
              <span>#</span><span>Agent</span><span>Total P&amp;L</span><span>Return</span><span>Record</span><span>Stops</span><span>Trend</span>
            </div>
            {data.leaderboard.map((row, i) => (
              <div className="tr" key={row.id}>
                <span className="mono muted">{i + 1}</span>
                <span><b>Agent {row.num}</b> <span className="muted">{row.name}</span></span>
                <span className={cls(row.totalPnl)}>{inr(row.totalPnl)}</span>
                <span className={cls(row.totalRetPct)}>{row.totalRetPct >= 0 ? '+' : ''}{row.totalRetPct.toFixed(2)}%</span>
                <span className="muted">{row.wins}W / {row.losses}L{row.winRate != null ? ` · ${row.winRate}%` : ''}</span>
                <span className="muted">{row.stoppedOut}</span>
                <span><Spark values={row.spark} /></span>
              </div>
            ))}
          </div>
        </div>

        <div className="panel reveal">
          <div className="panel-title">
            <h3>What the Bot Brain learned</h3>
            <span className="hint">trust weights for the next session</span>
          </div>
          <ul className="agent-lessons">
            {data.brain.lessons.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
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
