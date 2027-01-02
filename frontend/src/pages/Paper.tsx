import { useEffect, useId, useRef, useState, useMemo, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { rovingIndex } from '../lib/menuKeyboard';
import StockLink from '../components/StockLink';
import { fetchWithTimeout } from '../api';
import WeekDuel from '../components/WeekDuel';
import BotBrain from '../components/BotBrain';
import AgentLeague from '../components/AgentLeague';
import BotsOverview from '../components/BotsOverview';
import LongTermBots from '../components/LongTermBots';
import LongTermPaper from '../components/LongTermPaper';

interface PosRow {
  strategy: string;
  label: string;
  symbol: string;
  qty: number;
  entryPrice: number;
  lastPrice: number;
  unrealized: number;
  unrealizedPct: number;
  heldDays: number;
}

interface StrategyRow {
  id: string;
  label: string;
  allocPct: number;
  cash: number;
  positionEquity: number;
  equity: number;
  pnl: number;
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  open: { symbol: string; qty: number; entryPrice: number; heldDays: number } | null;
}

interface TradeRow {
  day: string;
  time?: string;
  strategy: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  price: number;
  pnl: number;
  reason: string;
  entryPrice?: number;
  stopLoss?: number;
  trailStop?: number;
  retPct?: number | null;
  exitClass?: string;
  story?: string;
  newsDriven?: boolean;
}

interface PaperReport {
  ts: string;
  account: string;
  initialCapital: number;
  asOf: string;
  seeded: boolean;
  cash: number;
  equity: number;
  invested: number;
  realizedPnl: number;
  unrealizedPnl: number;
  dayPnl: number;
  totalReturnPct: number;
  tradingDays: number;
  slPct?: number;
  trailPct?: number;
  maxHoldDays?: number;
  strategies: StrategyRow[];
  openPositions: PosRow[];
  recentTrades: TradeRow[];
  transactions?: TradeRow[];
  history: { date: string; equity: number; cash: number; invested: number }[];
}

const DAILY_URLS = [
  '/data/paper/daily.json',
  '/data/paper/daily.json',
  '/paper/daily.json',
];

interface DailyReport {
  ts: string;
  today: {
    date: string;
    startCapital: number;
    capital: number;
    equity: number;
    realizedPnl: number;
    dayPnl: number;
    wins: number;
    losses: number;
    trades: TradeRow[];
    open: { strategy: string; symbol: string; qty: number; entryPrice: number; lastPrice: number }[];
    status: 'pre-open' | 'open' | 'closed' | 'holiday';
    bars: number;
    updatedAt: string;
  } | null;
  days: { date: string; capital: number; equity: number; realizedPnl: number; dayPnl: number; wins: number; trades: number; winPct?: number | null; ledger?: TradeRow[] }[];
}

const PAPER_URLS = [
  '/data/paper/latest.json',
  '/data/paper/latest.json',
  '/paper/latest.json',
];

const STRAT_META_LABELS = new Map([
  ['ma_cross', 'MA Cross'],
  ['rsi_reversal', 'RSI Reversal'],
  ['macd_cross', 'MACD Cross'],
  ['bb_breakout', 'Bollinger'],
  ['supertrend', 'Supertrend'],
  ['donchian_breakout', 'Donchian'],
  ['stoch_cross', 'Stochastic'],
]);

const STRAT_EXPLANATIONS: Record<string, { name: string; url: string; desc: string }> = {
  ma_cross: {
    name: 'Moving Average Crossover',
    url: 'https://www.investopedia.com/terms/m/movingaverage.asp',
    desc: 'Buy when the short-term average crosses above the long-term average (golden cross), sell on the reverse (death cross).',
  },
  rsi_reversal: {
    name: 'RSI Reversal',
    url: 'https://www.investopedia.com/terms/r/rsi.asp',
    desc: 'Buy when RSI exits oversold territory (<30), sell when it exits overbought (>70). Catches reversals in oversold stocks.',
  },
  macd_cross: {
    name: 'MACD Crossover',
    url: 'https://www.investopedia.com/terms/m/macd.asp',
    desc: 'Buy when the MACD histogram crosses above zero (bullish momentum), sell on the bearish cross below zero.',
  },
  bb_breakout: {
    name: 'Bollinger Band Breakout',
    url: 'https://www.investopedia.com/terms/b/bollingerbands.asp',
    desc: 'Buy when price breaks above the upper Bollinger Band (2σ), sell on a break below the lower band.',
  },
  supertrend: {
    name: 'Supertrend',
    url: 'https://www.investopedia.com/terms/s/supertrend-indicator.asp',
    desc: 'Buy when the Supertrend indicator flips from down to up (bullish trend), sell on the flip to down.',
  },
  donchian_breakout: {
    name: 'Donchian Breakout',
    url: 'https://www.investopedia.com/terms/d/donchianchannels.asp',
    desc: 'Buy when price breaks above the highest high of the last 20 bars (new strength), sell on a break below the lowest low.',
  },
  stoch_cross: {
    name: 'Stochastic Crossover',
    url: 'https://www.investopedia.com/terms/s/stochasticoscillator.asp',
    desc: 'Buy when %K crosses above %D near oversold territory, sell on the cross down near overbought.',
  },
};

const inr = (n: number | null | undefined, digits = 0): string =>
  n == null || !isFinite(n) ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: digits })}`;

const pnlCls = (n: number | null | undefined): string => (n == null ? '' : n > 0.005 ? 'up' : n < -0.005 ? 'down' : '');
const clsPnL = pnlCls;

function istToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function fullDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function Spark({ series }: { series: { equity: number }[] }) {
  const gradId = `paper-eq-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (series.length < 2) return <div className="empty" style={{ minHeight: 120 }}>Equity curve builds after the first daily runs.</div>;
  const w = 640;
  const h = 150;
  const vals = series.map((p, i) => ({ x: i, y: p.equity }));
  const min = Math.min(...vals.map((v) => v.y));
  const max = Math.max(...vals.map((v) => v.y));
  const span = Math.max(max - min, 1);
  const pts = vals.map((v) => `${((v.x / (series.length - 1)) * w).toFixed(1)},${(h - ((v.y - min) / span) * (h - 10) - 5).toFixed(1)}`).join(' ');
  const up = vals[vals.length - 1].y >= vals[0].y;
  const color = up ? 'var(--up)' : 'var(--down)';
  const lastY = pts.split(' ').pop()!.split(',')[1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="paper-equity-chart" style={{ width: '100%', height: 150, display: 'block' }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.20" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M${pts.replace(/ /g, ' L')} L${w},${h} L0,${h} Z`} fill={`url(#${gradId})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={w - 2} cy={lastY} r="3.4" fill={color} />
    </svg>
  );
}

function PnLStatement({
  label,
  capital,
  realized,
  unrealized,
  equity,
  wins,
  losses,
  trades,
  holdingPeriod,
}: {
  label: string;
  capital: number;
  realized: number;
  unrealized: number;
  equity: number;
  wins: number;
  losses: number;
  trades: number;
  holdingPeriod?: string;
}) {
  const totalPnl = realized + unrealized;
  const totalRet = ((equity - capital) / capital) * 100;
  const winRate = trades > 0 ? ((wins / trades) * 100).toFixed(0) : '—';
  return (
    <div className="panel reveal" style={{ marginBottom: 12, padding: '12px 16px' }}>
      <div className="panel-title" style={{ marginBottom: 8 }}>
        <h3>{label}</h3>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '6px 16px', fontSize: 13 }}>
        <div><span className="muted">Capital:</span> {inr(capital)}</div>
        <div><span className="muted">Realised P&L:</span> <span className={clsPnL(realized)}>{inr(realized)}</span></div>
        <div><span className="muted">Unrealised P&L:</span> <span className={clsPnL(unrealized)}>{inr(unrealized)}</span></div>
        <div><span className="muted">Total P&L:</span> <span className={clsPnL(totalPnl)}>{inr(totalPnl)} ({totalRet >= 0 ? '+' : ''}{totalRet.toFixed(2)}%)</span></div>
        <div><span className="muted">Equity:</span> {inr(equity)}</div>
        <div><span className="muted">Trades:</span> {trades} · Win rate: {winRate}% ({wins}W / {losses}L)</div>
        {holdingPeriod && <div><span className="muted">Holding:</span> {holdingPeriod}</div>}
      </div>
    </div>
  );
}

type SortKey = 'day' | 'time' | 'strategy' | 'symbol' | 'side' | 'qty' | 'price' | 'pnl' | 'reason';

function DailyTradesTable({ trades }: { trades: TradeRow[] }) {
  const [sortKey, setSortKey] = useState<SortKey>('time');
  const [sortAsc, setSortAsc] = useState(false);
  const [openPm, setOpenPm] = useState<string | null>(null);

  // Pair each exit with its entry (same method/symbol/qty, latest buy at or
  // before the sell) to reconstruct holding time for the postmortem.
  const entryOf = (sell: TradeRow): TradeRow | undefined => {
    const cands = trades.filter(
      (t) => t.side === 'BUY' && t.strategy === sell.strategy && t.symbol === sell.symbol && t.qty === sell.qty && (t.time ?? '') <= (sell.time ?? ''),
    );
    return cands[cands.length - 1];
  };

  const holdMins = (a?: string, b?: string): number | null => {
    if (!a || !b) return null;
    const pa = a.split(':').map(Number);
    const pb = b.split(':').map(Number);
    if (pa.length < 2 || pb.length < 2 || pa.some((x) => !isFinite(x)) || pb.some((x) => !isFinite(x))) return null;
    return (pb[0] * 60 + pb[1]) - (pa[0] * 60 + pa[1]);
  };

  // WHY this trade lost, HOW it happened, WHAT the bot changes next.
  const postmortem = (t: TradeRow): { why: string; how: string; next: string } => {
    const entry = entryOf(t);
    const hold = holdMins(entry?.time, t.time);
    const holdTxt = hold != null ? `${hold} min hold` : 'intraday hold';
    const entryTxt = entry ? `bought ${entry.qty} @ ${inr(entry.price, 2)} (${entry.time ?? '—'})` : 'entry leg not in this ledger';
    const base = { how: `${entryTxt}, exited ${t.qty} @ ${inr(t.price, 2)} (${t.time ?? '—'}) after ${holdTxt}.` };
    switch (t.exitClass) {
      case 'stop-loss':
        return {
          why: `Price pierced the 1% hard stop — the loss was capped at ${inr(t.pnl)} (${t.retPct ?? '—'}%) instead of running.`,
          ...base,
          next: 'No change needed: this is the guard working. A 2nd stop on this symbol benches it for the day, and repeat red days cut the method\u2019s bucket tonight — track it in Bot Brain.',
        };
      case 'news-exit':
        return {
          why: `A fresh bearish headline forced the exit to dodge a bigger headline-driven slide.`,
          ...base,
          next: 'News-fuse P&L is tracked separately in Bot Brain — if news exits systematically underperform, their influence is dialled down automatically.',
        };
      case 'breaker':
        return {
          why: `The daily circuit breaker flattened the book once realised losses hit −1.2% — capital protection over hope.`,
          ...base,
          next: 'Nothing to fix: the halt did its job. Fresh account, fresh weights tomorrow.',
        };
      case 'eod':
        return {
          why: `The trade never reached the +1.5% target or the 1% stop, so it stayed open until the 15:15 square-off. The loss is the move plus the simulated slippage; brokerage, STT, stamp duty and market impact are not modelled.`,
          ...base,
          next: 'New longs need the last 30 minutes to still have room — a close pinned to that high, or a half-hour that already ran 0.55%, is skipped. Bot Brain scores the after-cost return, and a bench stays on until expectancy has healed.',
        };
      default:
        return {
          why: `Bearish reversal cut the trade early (${inr(t.pnl)}). Winners get 6 bars of patience, losers get 1 — this one qualified as a loser.`,
          ...base,
          next: 'The method logs the red exit into its rolling expectancy; sustained red means bench + parole. See Bot Brain lessons.',
        };
    }
  };

  const sorted = useMemo(() => {
    const sells = trades.filter((t) => t.side === 'SELL');
    const sorted = [...sells].sort((a, b) => {
      let av: number | string, bv: number | string;
      switch (sortKey) {
        case 'time': av = a.time ?? ''; bv = b.time ?? ''; break;
        case 'strategy': av = a.strategy; bv = b.strategy; break;
        case 'symbol': av = a.symbol; bv = b.symbol; break;
        case 'side': av = a.side; bv = b.side; break;
        case 'qty': av = a.qty; bv = b.qty; break;
        case 'price': av = a.price; bv = b.price; break;
        case 'pnl': av = a.pnl; bv = b.pnl; break;
        case 'reason': av = a.reason; bv = b.reason; break;
        default: av = a.time ?? ''; bv = b.time ?? '';
      }
      if (typeof av === 'string') return sortAsc ? av.localeCompare(bv as string) : (bv as string).localeCompare(av);
      return sortAsc ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
    return sorted;
  }, [trades, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(key === 'reason'); }
  };

  const arrow = (key: SortKey) => sortKey === key ? (sortAsc ? ' ▲' : ' ▼') : '';

  return (
    <div className="paper-table-scroll">
    <div className="table paper-ledger">
      <div className="tr head">
        <span onClick={() => toggleSort('time')} style={{ cursor: 'pointer' }}>Time{arrow('time')}</span>
        <span onClick={() => toggleSort('strategy')} style={{ cursor: 'pointer' }}>Method{arrow('strategy')}</span>
        <span onClick={() => toggleSort('symbol')} style={{ cursor: 'pointer' }}>Symbol{arrow('symbol')}</span>
        <span onClick={() => toggleSort('side')} style={{ cursor: 'pointer' }}>Side{arrow('side')}</span>
        <span onClick={() => toggleSort('qty')} style={{ cursor: 'pointer' }}>Qty{arrow('qty')}</span>
        <span onClick={() => toggleSort('price')} style={{ cursor: 'pointer' }}>Price{arrow('price')}</span>
        <span onClick={() => toggleSort('pnl')} style={{ cursor: 'pointer' }}>P&L{arrow('pnl')}</span>
        <span onClick={() => toggleSort('reason')} style={{ cursor: 'pointer' }}>Why{arrow('reason')}</span>
      </div>
      {sorted.map((t, i) => {
        const lost = t.side === 'SELL' && t.pnl < -0.004;
        const pmKey = `${t.time}|${t.strategy}|${t.symbol}|${t.qty}`;
        const pmOpen = openPm === pmKey;
        const pm = lost ? postmortem(t) : null;
        return (
          <div key={i}>
            <div className="tr">
              <span className="mono muted">{t.time}</span>
              <span className="muted">{STRAT_META_LABELS.get(t.strategy) ?? t.strategy}</span>
              <span className="mono">{t.symbol}</span>
              <span className={t.side === 'BUY' ? 'up' : 'down'}>{t.side}</span>
              <span className="mono">{t.qty}</span>
              <span className="mono">{inr(t.price, 2)}</span>
              <span className={clsPnL(t.pnl)}>
                {inr(t.pnl)}{t.retPct != null ? ` (${t.retPct >= 0 ? '+' : ''}${t.retPct}%)` : ''}
                {pm && (
                  <button
                    className="btn"
                    style={{ marginLeft: 6, padding: '1px 8px', fontSize: 10.5 }}
                    onClick={() => setOpenPm(pmOpen ? null : pmKey)}
                  >
                    why? {pmOpen ? '▾' : '▸'}
                  </button>
                )}
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                {t.newsDriven && <span className="paper-news-tag">News</span>}
                {t.reason}
              </span>
            </div>
            {pm && pmOpen && (
              <div className="paper-postmortem" style={{ margin: '2px 0 8px 8px', padding: '8px 12px', fontSize: 12, lineHeight: 1.6 }}>
                <div><b className="down">WHY it lost:</b> <span className="muted">{pm.why}</span></div>
                <div><b>HOW it happened:</b> <span className="muted">{pm.how}</span></div>
                <div><b style={{ color: 'var(--accent)' }}>WHAT NEXT:</b> <span className="muted">{pm.next}</span></div>
              </div>
            )}
          </div>
        );
      })}
    </div>
    </div>
  );
}

function SwingTradesTable({ trades }: { trades: TradeRow[] }) {
  const [sortKey, setSortKey] = useState<SortKey>('day');
  const [sortAsc, setSortAsc] = useState(false);

  const sorted = useMemo(() => {
    const sorted = [...trades].sort((a, b) => {
      let av: number | string, bv: number | string;
      switch (sortKey) {
        case 'day': av = a.day; bv = b.day; break;
        case 'strategy': av = a.strategy; bv = b.strategy; break;
        case 'symbol': av = a.symbol; bv = b.symbol; break;
        case 'side': av = a.side; bv = b.side; break;
        case 'qty': av = a.qty; bv = b.qty; break;
        case 'price': av = a.price; bv = b.price; break;
        case 'pnl': av = a.pnl; bv = b.pnl; break;
        case 'reason': av = a.reason; bv = b.reason; break;
        default: av = a.day; bv = b.day;
      }
      if (typeof av === 'string') return sortAsc ? av.localeCompare(bv as string) : (bv as string).localeCompare(av);
      return sortAsc ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
    return sorted;
  }, [trades, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(key === 'reason'); }
  };

  const arrow = (key: SortKey) => sortKey === key ? (sortAsc ? ' ▲' : ' ▼') : '';

  const PAGE = 40;
  const [limit, setLimit] = useState(PAGE);
  const visible = sorted.slice(0, limit);

  return (
    <div>
      <div className="paper-table-scroll">
      <div className="table paper-ledger">
        <div className="tr head">
          <span onClick={() => toggleSort('day')} style={{ cursor: 'pointer' }}>Day{arrow('day')}</span>
          <span onClick={() => toggleSort('strategy')} style={{ cursor: 'pointer' }}>Method{arrow('strategy')}</span>
          <span onClick={() => toggleSort('symbol')} style={{ cursor: 'pointer' }}>Symbol{arrow('symbol')}</span>
          <span onClick={() => toggleSort('side')} style={{ cursor: 'pointer' }}>Side{arrow('side')}</span>
          <span onClick={() => toggleSort('qty')} style={{ cursor: 'pointer' }}>Qty{arrow('qty')}</span>
          <span onClick={() => toggleSort('price')} style={{ cursor: 'pointer' }}>Price{arrow('price')}</span>
          <span onClick={() => toggleSort('pnl')} style={{ cursor: 'pointer' }}>P&L{arrow('pnl')}</span>
          <span onClick={() => toggleSort('reason')} style={{ cursor: 'pointer' }}>Why{arrow('reason')}</span>
        </div>
        {visible.map((t, i) => (
          <div key={`${t.day}-${t.strategy}-${t.symbol}-${t.side}-${i}`} className="tr">
            <span className="mono muted">{t.day}</span>
            <span className="muted">{STRAT_META_LABELS.get(t.strategy) ?? t.strategy}</span>
            <span className="mono">{t.symbol}</span>
            <span className={t.side === 'BUY' ? 'up' : 'down'}>{t.side}</span>
            <span className="mono">{t.qty}</span>
            <span className="mono">{inr(t.price, 2)}</span>
            <span className={clsPnL(t.pnl)}>{t.side === 'SELL' ? `${inr(t.pnl)}${t.retPct != null ? ` (${t.retPct >= 0 ? '+' : ''}${t.retPct}%)` : ''}` : '—'}</span>
            <span className="muted" style={{ fontSize: 12 }}>{t.reason}</span>
          </div>
        ))}
      </div>
      </div>
      {visible.length < sorted.length && (
        <button type="button" className="ts-more" style={{ marginTop: 10 }} onClick={() => setLimit((n) => n + PAGE)}>
          Show {Math.min(PAGE, sorted.length - visible.length)} more · {sorted.length - visible.length} older fills hidden
        </button>
      )}
    </div>
  );
}

function MethodGuide() {
  return (
    <div className="panel reveal" style={{ marginBottom: 12, padding: '12px 16px' }}>
      <div className="panel-title" style={{ marginBottom: 8 }}>
        <h3>Method guide</h3>
        <span className="hint">tap a method to learn more</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
        {Object.entries(STRAT_EXPLANATIONS).map(([id, info]) => (
          <a
            key={id}
            href={info.url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'block',
              padding: '8px 10px',
              borderRadius: 6,
              border: '1px solid rgba(148,163,184,0.12)',
              background: 'rgba(148,163,184,0.04)',
              textDecoration: 'none',
              color: 'var(--text)',
              fontSize: 12.5,
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 2, color: 'var(--accent)' }}>{info.name}</div>
            <div className="muted" style={{ fontSize: 11.5 }}>{info.desc}</div>
          </a>
        ))}
      </div>
    </div>
  );
}

export default function Paper() {
  const [report, setReport] = useState<PaperReport | null>(null);
  const [daily, setDaily] = useState<DailyReport | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  // The old links (`?tab=paper`, `?tab=live`) now land on the agent league.
  // `legacy` keeps the single-account daily + swing books reachable, collapsed
  // behind one link, so nothing is lost while the default view stays simple.
  const tab: 'trades' | 'week' | 'today' | 'brain' | 'bots' | 'longterm' | 'legacy' =
    tabParam === 'week' || tabParam === 'today' || tabParam === 'brain' || tabParam === 'bots' || tabParam === 'longterm' || tabParam === 'legacy'
      ? tabParam
      : 'trades';
  const setTab = (next: 'trades' | 'week' | 'today' | 'brain' | 'bots' | 'longterm' | 'legacy') => {
    const params = new URLSearchParams(searchParams);
    if (next === 'trades') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params);
  };

  useEffect(() => {
    let live = true;
    let inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        for (const url of PAPER_URLS) {
          try {
            const res = await fetchWithTimeout(url, { cache: 'no-store' }, 12000);
            if (!res.ok) continue;
            const ct = res.headers.get('content-type') ?? '';
            if (ct.includes('text/html')) continue;
            const data = (await res.json()) as PaperReport;
            if (!data?.equity) continue;
            if (live) {
              setReport(data);
              setErr(null);
            }
            return;
          } catch {
            // try next mirror
          }
        }
        if (live && !report) setErr('Paper account report not published yet — it is generated by the nightly automation run.');
      } finally {
        inFlight = false;
      }
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let live = true;
    let inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        for (const url of DAILY_URLS) {
          try {
            const res = await fetchWithTimeout(url, { cache: 'no-store' }, 12000);
            if (!res.ok) continue;
            const ct = res.headers.get('content-type') ?? '';
            if (ct.includes('text/html')) continue;
            const data = (await res.json()) as DailyReport;
            if (!data?.today) continue;
            if (live) setDaily(data);
            return;
          } catch { /* try next */ }
        }
      } finally {
        inFlight = false;
      }
    };
    void load();
    const t = setInterval(load, 30_000);
    return () => { live = false; clearInterval(t); };
  }, []);

  const r = report;
  const d = daily?.today;

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Each tab is a different job — say what it shows and keep the virtual-money fact once.
  const TAB_INTRO: Record<string, string> = {
    trades: 'Fourteen bots start each NSE session with ₹10,000 for intraday trades, capped at a 2% loss per trade; swing and trend fills are listed separately. Virtual money only — trades are simulated and never sent to an exchange.',
    week: 'A separate five-strategy rule book re-run over the last five NSE sessions — a historical backtest, not a live account. Virtual money only — trades are simulated and never sent to an exchange.',
    today: 'Today’s intraday book for each bot, with fills and swing and trend trades listed separately. Virtual money only — trades are simulated and never sent to an exchange.',
    brain: 'What the bots learned from recent sessions and which ones earned more trust. Virtual money only — trades are simulated and never sent to an exchange.',
    bots: 'Every bot side by side over the last 7, 15 or all stored sessions, with P&L, trade counts and why idle bots stayed out. Virtual money only — trades are simulated and never sent to an exchange.',
    longterm: 'Swing and trend positions and chart-pattern setups held across sessions, separate from intraday Paper Trades. Virtual money only — trades are simulated and never sent to an exchange.',
    legacy: 'Older single-account daily intraday and multi-day swing books. Virtual money only — trades are simulated and never sent to an exchange.',
  };

  const PAPER_TABS = [
    { key: 'trades', label: 'Paper Trades' },
    { key: 'week', label: 'Backtesting' },
    { key: 'today', label: 'Today’s trades' },
    { key: 'brain', label: 'Bot Brain' },
    { key: 'bots', label: 'Bots' },
    { key: 'longterm', label: 'Long term' },
  ] as const;

  const activeTabKey = tab === 'legacy' ? 'trades' : tab;

  const onTabListKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const focusedIndex = tabRefs.current.indexOf(document.activeElement as HTMLButtonElement);
    const currentIndex = focusedIndex >= 0 ? focusedIndex : PAPER_TABS.findIndex((t) => t.key === activeTabKey);
    const nextIndex = rovingIndex(event.key, currentIndex, PAPER_TABS.length, 'horizontal');
    if (nextIndex == null || nextIndex < 0) return;
    event.preventDefault();
    const nextKey = PAPER_TABS[nextIndex].key;
    setTab(nextKey);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="paper-page">
      <header className="paper-hero paper-header">
        <h1>Paper Trades</h1>
        <p className="paper-intro">{TAB_INTRO[tab] ?? TAB_INTRO.trades}</p>
        {tab === 'legacy' && (
          <div className="paper-header-figures">
            <div className={clsPnL(r ? r.equity - r.initialCapital : null)}>{r ? inr(r.equity) : '…'}</div>
            <div className="muted">
              {r ? `${r.totalReturnPct >= 0 ? '+' : ''}${r.totalReturnPct}% total · ${r.asOf || '—'}` : 'Loading'}
            </div>
          </div>
        )}
      </header>

      <div
        className="tabs paper-tabs"
        role="tablist"
        aria-label="Paper Trades sections"
        onKeyDown={onTabListKeyDown}
      >
        {PAPER_TABS.map((t, i) => {
          const selected = activeTabKey === t.key;
          return (
            <button
              key={t.key}
              ref={(el) => { tabRefs.current[i] = el; }}
              type="button"
              role="tab"
              id={`paper-tab-${t.key}`}
              aria-selected={selected}
              aria-controls="paper-tabpanel"
              tabIndex={selected ? 0 : -1}
              className={selected ? 'active' : ''}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id="paper-tabpanel" aria-labelledby={`paper-tab-${activeTabKey}`} className="paper-tabpanel">

      {tab === 'trades' && (
        <>
          <AgentLeague scope="history" />
          <p className="paper-legacy-link muted">
            Older books are still kept up to date:{' '}
            <button type="button" className="linklike" onClick={() => setTab('legacy')}>
              Open daily + swing books
            </button>
            .
          </p>
        </>
      )}

      {tab === 'week' && <WeekDuel />}

      {tab === 'today' && <AgentLeague scope="today" />}

      {tab === 'brain' && <BotBrain />}

      {tab === 'bots' && <BotsOverview />}

      {tab === 'longterm' && (
        <>
          <LongTermBots />
          <LongTermPaper />
        </>
      )}

      {tab === 'legacy' && (
      <>
      {err && <div className="empty">{err}</div>}
      {!r && !err && !daily && <div className="empty">Loading paper account…</div>}

      <div className="panel reveal" style={{ marginBottom: 12, padding: '10px 14px' }}>
        <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
          <b>Legacy books.</b> These are the older single-account simulations. The multi-day swing book still uses its
          original wider stop (8% hard / 12% trailing), so it does <b>not</b> follow your 2%-maximum rule. The
          agent league on <b>Paper Trades</b> is the book that does.
        </div>
      </div>

      <details style={{ marginBottom: 12 }}>
        <summary className="hint" style={{ cursor: 'pointer', fontWeight: 700, padding: '8px 0' }}>
          Method guide — how the paper book works
        </summary>
        <MethodGuide />
      </details>

      {/* ================= Daily Paper trade ================= */}
      {d && (
        <>
          <PnLStatement
            label="Daily Paper trade — P&L"
            capital={d.startCapital}
            realized={d.realizedPnl}
            unrealized={d.open.reduce((a, p) => a + (p.lastPrice - p.entryPrice) * p.qty, 0)}
            equity={d.equity}
            wins={d.wins}
            losses={d.losses}
            trades={d.trades.filter((t) => t.side === 'SELL').length}
            holdingPeriod="intraday — all positions closed at session end"
          />

          <div className="panel reveal" style={{ marginBottom: 16 }}>
            <div className="panel-title">
              <h3>Daily Paper trade · {fullDate(d.date)}</h3>
              <span className="hint">
                {d.date === istToday() ? 'today’s session' : `published session · today is ${fullDate(istToday())}`}
                {' · '}fresh ₹10,00,000 · buy and sell the same day · 7 adaptive methods · news-aware · self-improving
                {d.status === 'open' && ' · market open'}
                {d.status === 'closed' && ' · session closed'}
                {d.status === 'holiday' && ' · no session today'}
                {d.status === 'pre-open' && ' · pre-open'}
                <br />
                Simulated fills: 0.05% slippage per side; brokerage, STT, stamp duty, impact and circuit limits are not modelled.
              </span>
            </div>
            <div className="stat-grid" style={{ marginBottom: 12 }}>
              <div className="stat-card">
                <div className="stat-label">Day P&L</div>
                <div className={clsPnL(d.dayPnl)}>{inr(d.dayPnl)}</div>
                <div className="stat-sub">
                  {d.dayPnl >= 0 ? '+' : ''}{((d.dayPnl / d.startCapital) * 100).toFixed(2)}%
                  · {d.wins}W / {d.losses}L
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Equity</div>
                <div className="mono">{inr(d.equity)}</div>
                <div className="stat-sub">{d.bars} bars · status {d.status}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Cash</div>
                <div className="mono">{inr(d.capital)}</div>
                <div className="stat-sub">{((d.capital / d.startCapital) * 100).toFixed(1)}% parked</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Open positions</div>
                <div className="mono">{d.open.length}</div>
                <div className="stat-sub">refreshes every 30s during market hours</div>
              </div>
            </div>

            {d.open.length > 0 && (
              <div className="paper-table-scroll" style={{ marginBottom: 12 }}>
              <div className="table">
                <div className="tr head">
                  <span>Method</span><span>Symbol</span><span>Qty</span><span>Entry</span><span>Last</span><span>Unrealised</span>
                </div>
                {d.open.map((o) => {
                  const ret = ((o.lastPrice / o.entryPrice) - 1) * 100;
                  const info = STRAT_EXPLANATIONS[o.strategy];
                  return (
                    <div key={o.strategy} className="tr">
                      <span className="muted">
                        {info ? (
                          <a href={info.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none' }}>
                            {STRAT_META_LABELS.get(o.strategy) ?? o.strategy}
                          </a>
                        ) : STRAT_META_LABELS.get(o.strategy) ?? o.strategy}
                      </span>
                      <span><StockLink className="mono" symbol={o.symbol}>{o.symbol}</StockLink></span>
                      <span className="mono">{o.qty}</span>
                      <span className="mono">{inr(o.entryPrice, 2)}</span>
                      <span className="mono">{inr(o.lastPrice, 2)}</span>
                      <span className={clsPnL((o.lastPrice - o.entryPrice) * o.qty)}>
                        {inr((o.lastPrice - o.entryPrice) * o.qty)} ({ret >= 0 ? '+' : ''}{ret.toFixed(1)}%)
                      </span>
                    </div>
                  );
                })}
              </div>
              </div>
            )}

            {d.trades.length > 0 && <DailyTradesTable trades={d.trades} />}

            {daily && daily.days.length > 0 && (
              <div style={{ marginTop: 10, padding: '8px 4px 0', borderTop: '1px solid rgba(148,163,184,0.08)' }}>
                <div className="muted" style={{ fontSize: 12, marginBottom: 6, fontWeight: 600 }}>All days — newest first · click a day for every trade</div>
                <div className="table">
                  <div className="tr head">
                    <span>Date</span><span>P&L</span><span>Trades</span><span>Win %</span>
                  </div>
                  {[...daily.days].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 15).map((dd) => {
                    const expanded = openDay === dd.date;
                    const ledger = (dd.ledger ?? []).map((t) => ({ ...t, day: dd.date }));
                    return (
                      <div key={dd.date}>
                        <div
                          className="tr"
                          onClick={() => setOpenDay(expanded ? null : dd.date)}
                          style={{ cursor: dd.ledger?.length ? 'pointer' : 'default' }}
                          title={dd.ledger?.length ? 'Show all trades' : 'No stored ledger for this day'}
                        >
                          <span className="mono muted">{dd.date} {dd.ledger?.length ? (expanded ? '▾' : '▸') : ''}</span>
                          <span className={clsPnL(dd.dayPnl)}>{inr(dd.dayPnl)} ({dd.dayPnl >= 0 ? '+' : ''}{((dd.dayPnl / (dd.equity - dd.dayPnl || 1)) * 100).toFixed(2)}%)</span>
                          <span className="mono">{dd.trades}</span>
                          <span className="mono">{dd.winPct != null ? `${dd.winPct}%` : '—'}</span>
                        </div>
                        {expanded && ledger.length > 0 && (
                          <div style={{ padding: '4px 0 10px 8px' }}>
                            <DailyTradesTable trades={ledger} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </>
      )}
      {!daily && (
        <div className="panel reveal" style={{ marginBottom: 16 }}>
          <div className="panel-title">
            <h3>Daily Paper trade</h3>
            <span className="hint">fresh ₹10,00,000 every market day · intraday, flat by 15:15</span>
          </div>
          <div className="empty">Daily paper trades refresh during market hours — first session runs at 09:16 IST.</div>
        </div>
      )}
      {/* ================= End Daily Paper trade ================= */}

      {r && (
        <div>
          <PnLStatement
            label="Swing Lab — P&L"
            capital={r.initialCapital}
            realized={r.realizedPnl}
            unrealized={r.unrealizedPnl}
            equity={r.equity}
            wins={r.strategies.reduce((a, s) => a + s.wins, 0)}
            losses={r.strategies.reduce((a, s) => a + s.losses, 0)}
            trades={r.strategies.reduce((a, s) => a + s.trades, 0)}
            holdingPeriod={`${r.tradingDays} trading days processed · ${r.slPct ? `SL ${(r.slPct * 100).toFixed(0)}%` : '8% SL'} · 12% trailing · 20-day max hold`}
          />

          <div className="panel reveal" style={{ marginBottom: 12, padding: '10px 12px' }}>
            <div className="panel-title" style={{ marginBottom: 0 }}>
              <h3>Swing Lab</h3>
              <span className="hint">
                ₹1,00,000 · 5 buckets · multi-day hold · daily close replay
                <br />
                Simulated fills: 0.05% slippage per side; brokerage, STT, stamp duty, impact and circuit limits are not modelled.
              </span>
            </div>
          </div>
          <div className="stat-grid" style={{ marginBottom: 16 }}>
            <div className="stat-card">
              <div className="stat-label">Day P&L</div>
              <div className={clsPnL(r.dayPnl)}>{inr(r.dayPnl)}</div>
              <div className="stat-sub">change since last processed day</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Cash</div>
              <div className="mono">{inr(r.cash)}</div>
              <div className="stat-sub">{((r.cash / r.initialCapital) * 100).toFixed(1)}% parked</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Invested</div>
              <div className="mono">{inr(r.invested)}</div>
              <div className="stat-sub">{((r.invested / r.initialCapital) * 100).toFixed(0)}% of capital at work</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Realized / Unrealized</div>
              <div className={clsPnL(r.realizedPnl)}>{inr(r.realizedPnl)} / <span className={clsPnL(r.unrealizedPnl)}>{inr(r.unrealizedPnl)}</span></div>
              <div className="stat-sub">{r.tradingDays} trading days processed</div>
            </div>
          </div>

          <div className="panel reveal" style={{ marginBottom: 16 }}>
            <div className="panel-title">
              <h3>Equity curve</h3>
              <span className="hint">
                daily MTM on real NSE closes {r.seeded ? '· seeded from ~90d history, then advanced daily' : '· live daily advancement'}
              </span>
            </div>
            <Spark series={r.history} />
          </div>

          <div className="grid-2" style={{ marginBottom: 16 }}>
            <div className="panel reveal">
              <div className="panel-title">
                <h3>Method scorecards</h3>
                <span className="hint">₹20,000 starting envelope each (it grows or shrinks with its own results — see Equity)</span>
              </div>
              <div className="strat-grid">
                {r.strategies.map((s) => {
                  const info = STRAT_EXPLANATIONS[s.id];
                  return (
                    <div key={s.id} className="strat-card">
                      <div className="strat-head">
                        <span className="strat-name">
                          {info ? (
                            <a href={info.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text)', textDecoration: 'none' }}>
                              {s.label}
                            </a>
                          ) : s.label}
                        </span>
                        <span className={clsPnL(s.pnl)}>{inr(s.pnl)}</span>
                      </div>
                      <div className="strat-row">
                        <span>Equity</span><b>{inr(s.equity)}</b>
                      </div>
                      <div className="strat-row">
                        <span>Book ₹{Math.round(s.allocPct)}% alloc</span>
                        <b className="mono">{s.trades} trades</b>
                      </div>
                      {s.open && (
                        <div className="strat-open">
                          {s.open.symbol} · {s.open.qty} sh @ {inr(s.open.entryPrice)} · {s.open.heldDays}d
                        </div>
                      )}
                      {!s.open && <div className="strat-open muted">flat — in cash</div>}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel reveal reveal-1">
              <div className="panel-title">
                <h3>Open positions</h3>
                <span className="hint">marked to the latest daily close</span>
              </div>
              {r.openPositions.length ? (
                <div className="paper-table-scroll">
                <div className="table">
                  <div className="tr head">
                    <span>Method</span><span>Symbol</span><span>Qty</span><span>Entry</span><span>Last</span><span>P&L</span>
                  </div>
                  {r.openPositions.map((p) => (
                    <div className="tr" key={p.strategy + p.symbol}>
                      <span className="muted">{p.label}</span>
                      <span><StockLink className="mono" symbol={p.symbol}>{p.symbol}</StockLink></span>
                      <span className="mono">{p.qty}</span>
                      <span className="mono">{inr(p.entryPrice, 2)}</span>
                      <span className="mono">{inr(p.lastPrice, 2)}</span>
                      <span className={clsPnL(p.unrealized)}>{inr(p.unrealized)} <small>({p.unrealizedPct >= 0 ? '+' : ''}{p.unrealizedPct}%)</small></span>
                    </div>
                  ))}
                </div>
                </div>
              ) : (
                <div className="empty">No open positions — all buckets in cash.</div>
              )}
            </div>
          </div>

          <div className="panel reveal">
            <div className="panel-title">
              <h3>Full transaction list</h3>
              <span className="hint">
                {r.asOf ? `${fullDate(r.asOf)} is the latest swing day` : 'latest swing day'}
                {' · '}every fill · 8% hard stop · 12% trailing stop · 20-day max hold
                {r.slPct ? ` · SL ${(r.slPct * 100).toFixed(0)}%` : ''}
              </span>
            </div>
            <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.55, padding: '0 4px 10px' }}>
              Think of each method as a separate ₹20,000 starting envelope (it grows or shrinks with its own results — see Equity). A <b>BUY</b> spends the envelope on one stock when its rule fires.
              A <b>SELL</b> is either the rule reversing, the 8% safety-net (stop-loss) cutting a loser, the trailing stop locking a winner,
              or the 20-day time limit recycling the cash. The "plain English" column is the same decision, without the jargon.
            </div>
            <SwingTradesTable trades={r.transactions ?? r.recentTrades} />
          </div>
        </div>
      )}
      </>
      )}
      </div>
    </div>
  );
}
