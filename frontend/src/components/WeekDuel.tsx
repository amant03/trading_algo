import { useEffect, useId, useMemo, useState } from 'react';

interface WeekTrade {
  time: string;
  strategy: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  qty: number;
  price: number;
  pnl: number;
  retPct: number | null;
  exitClass: 'entry' | 'eod' | 'signal-exit' | 'stop-loss' | 'news-exit';
  reason: string;
  tech: string;
  newsDriven?: boolean;
}

interface DayCard {
  date: string;
  weekday: string;
  startCapital: number;
  capital: number;
  equity: number;
  realizedPnl: number;
  dayPnl: number;
  dayPnlPct: number;
  wins: number;
  losses: number;
  trades: WeekTrade[];
  status: 'open' | 'closed' | 'holiday';
  bars: number;
}

interface WeekStore {
  ts: string;
  config: {
    inCapital: number;
    stopLossPct: number;
    takeProfit: null;
    strategies: string[];
    note: string;
  };
  in: DayCard[];
}

const WEEK_URLS = [
  '/data/paper/week.json',
  '/data/paper/week.json',
  '/paper/week.json',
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

const EXIT_CHIP: Record<WeekTrade['exitClass'], { label: string; color: string; bg: string }> = {
  entry: { label: 'Entry', color: 'var(--accent2)', bg: 'color-mix(in srgb, var(--accent2) 10%, transparent)' },
  eod: { label: 'Square-off', color: '#94a3b8', bg: 'rgba(148,163,184,0.1)' },
  'signal-exit': { label: 'Signal exit', color: '#7aa2f7', bg: 'rgba(122,162,247,0.1)' },
  'stop-loss': { label: 'Stop-loss', color: '#ff5c5c', bg: 'rgba(255,92,92,0.12)' },
  'news-exit': { label: 'News exit', color: '#f72585', bg: 'rgba(247,37,133,0.12)' },
};

const inr = (n: number | null | undefined, digits = 0): string =>
  n == null || !isFinite(n) ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: digits })}`;

const cls = (n: number | null | undefined): string => (n == null ? '' : n > 0.004 ? 'up' : n < -0.004 ? 'down' : '');

/** Percent of fresh capital, sign taken from the P&L itself — the stored
 *  dayPnlPct can be 0 while dayPnl is not, so derive it here (3 dp). */
const pctOf = (part: number, whole: number): string => {
  if (!whole || !isFinite(part)) return '0%';
  const v = Math.round((part / whole) * 100_000) / 1000;
  return `${v > 0 ? '+' : ''}${v}%`;
};

const prettyDate = (date: string): string => {
  const d = new Date(`${date}T12:00:00`);
  return isNaN(d.getTime()) ? date : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

/** Cumulative week P&L sparkline (India). */
function WeekSpark({ cards }: { cards: DayCard[] }) {
  const gradId = `week-spark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (cards.length < 2) return null;
  let s = 0;
  const vals = cards.map((c) => (s += c.dayPnl));
  const w = 260;
  const h = 64;
  const min = Math.min(...vals, 0);
  const max = Math.max(...vals, 0);
  const span = Math.max(max - min, 1e-9);
  const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * w).toFixed(1)},${(h - 6 - ((v - min) / span) * (h - 12)).toFixed(1)}`).join(' ');
  const zeroY = (h - 6 - ((0 - min) / span) * (h - 12)).toFixed(1);
  const up = vals[vals.length - 1] >= 0;
  const color = up ? 'var(--up)' : 'var(--down)';
  const last = pts.split(' ').pop()!.split(',');
  return (
    <div style={{ minWidth: 220 }}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="week-spark" style={{ width: '100%', height: 64, display: 'block' }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.20" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`M${pts.replace(/ /g, ' L')} L${w},${h} L0,${h} Z`} fill={`url(#${gradId})`} />
        <line x1="0" x2={w} y1={zeroY} y2={zeroY} stroke="var(--line)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <polyline points={pts} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <circle cx={Number(last[0])} cy={Number(last[1])} r="2.4" fill={color} />
      </svg>
      <div style={{ fontSize: 11 }} className="muted">
        <span style={{ color: '#7aa2f7' }}>━</span> India cumulative P&L
      </div>
    </div>
  );
}

export default function WeekDuel() {
  const [store, setStore] = useState<WeekStore | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selDay, setSelDay] = useState<number>(-1);

  useEffect(() => {
    let live = true;
    const load = async () => {
      for (const url of WEEK_URLS) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const data = (await res.json()) as WeekStore;
          if (!data || !Array.isArray(data.in)) continue;
          if (live) {
            setStore(data);
            setErr(null);
            setSelDay((prev) => (prev < 0 ? data.in.length - 1 : prev));
          }
          return;
        } catch {
          // try next mirror
        }
      }
      if (live) setErr('Week backtest not published yet — it is generated by the automation run.');
    };
    void load();
    const t = setInterval(load, 300_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);

  const stats = useMemo(() => {
    if (!store || selDay < 0) return null;
    const card = store.in[selDay];
    if (!card) return null;
    const sells = card.trades.filter((t) => t.side === 'SELL');
    const best = sells.reduce<WeekTrade | null>((a, t) => (!a || t.pnl > a.pnl ? t : a), null);
    const worst = sells.reduce<WeekTrade | null>((a, t) => (!a || t.pnl < a.pnl ? t : a), null);
    const newsTrades = card.trades.filter((t) => t.newsDriven || t.exitClass === 'news-exit');
    return { card, sells, best, worst, newsTrades };
  }, [store, selDay]);

  if (err) return <div className="empty">{err}</div>;
  if (!store) return <div className="empty">Loading week backtest…</div>;

  const n = Math.min(Math.max(store.in.length, 1), 5);
  const idx = Array.from({ length: n }, (_, i) => i);
  const inTot = store.in.reduce((a, c) => a + c.dayPnl, 0);
  const selCard = store.in[selDay];

  const pick = (day: number) => {
    setSelDay(day);
    requestAnimationFrame(() => {
      document.getElementById('week-detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  return (
    <div>
      {/* Week summary */}
      <div className="panel reveal" style={{ marginBottom: 12, padding: '14px 18px' }}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 320px', minWidth: 260 }}>
            <div className="panel-title" style={{ marginBottom: 6 }}>
              <h3>Backtesting — last 5 NSE sessions, re-run</h3>
            </div>
            <div style={{ display: 'flex', gap: 28, marginBottom: 8 }}>
              <div>
                <div className="muted" style={{ fontSize: 11, letterSpacing: '0.08em' }}>INDIA WEEK</div>
                <div className={cls(inTot)} style={{ fontSize: 22, fontWeight: 800 }}>{inr(inTot)}</div>
              </div>
            </div>
            <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
              <b>This is a backtest, not a trading account.</b> A separate five-strategy rule book is re-run over the
              last 5 NSE sessions so you can see whether it survives different days. Each session starts with a fresh{' '}
              <b>{inr(store.config.inCapital)}</b>, every buy is sold the same day, and the stop is 1% here (the
              agent league uses the 2% cap you asked for). No orders are ever sent. For the live paper scoreboard,
              open <b>Paper Trades</b>.
            </div>
          </div>
          <WeekSpark cards={store.in} />
        </div>
      </div>

      {/* 5 day cards — P&L only */}
      <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(220px, 1fr))', gap: 12, minWidth: 1180 }}>
          {idx.map((i) => {
            const card = store.in[i];
            if (!card) return null;
            const trips = card.trades.filter((t) => t.side === 'SELL').length;
            const active = i === selDay;
            return (
              <div
                key={i}
                className="panel reveal"
                onClick={() => pick(i)}
                style={{
                  padding: '14px 16px',
                  minWidth: 0,
                  cursor: 'pointer',
                  borderTop: `3px solid ${card.dayPnl >= 0 ? 'var(--up)' : 'var(--down)'}`,
                  outline: active ? '2px solid var(--accent)' : 'none',
                  outlineOffset: -1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                  <div style={{ fontWeight: 800, fontSize: 16 }}>{card.weekday}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{prettyDate(card.date)}</div>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', color: '#7aa2f7', background: 'rgba(122,162,247,0.12)', borderRadius: 4, padding: '2px 6px' }}>
                      NSE
                    </span>
                    <span className="muted" style={{ fontSize: 11 }}>{inr(card.startCapital)} fresh</span>
                  </div>
                  <div className={cls(card.dayPnl)} style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1 }}>
                    {inr(card.dayPnl)}{' '}
                    <small style={{ fontSize: 12, fontWeight: 600 }}>
                      ({pctOf(card.dayPnl, card.startCapital)})
                    </small>
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                    {card.wins}W / {card.losses}L · {trips} round trip{trips === 1 ? '' : 's'}
                    {card.status === 'open' ? ' · live' : ''}
                  </div>
                </div>
                <button
                  className="btn"
                  style={{ marginTop: 10, width: '100%', fontSize: 12 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    pick(i);
                  }}
                >
                  {active ? 'Viewing trades below' : 'View trades'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Full-width trade detail for the selected day */}
      {stats && selCard && (
        <div id="week-detail" className="panel reveal" style={{ marginTop: 12 }}>
          <div className="panel-title" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h3>
              {selCard.weekday} {prettyDate(selCard.date)} — NSE trades
            </h3>
            <span className="hint">{stats.newsTrades.length} news-driven actions</span>
          </div>

          <div className="stat-grid" style={{ marginBottom: 12 }}>
            <div className="stat-card">
              <div className="stat-label">Day P&L</div>
              <div className={cls(selCard.dayPnl)}>{inr(selCard.dayPnl)}</div>
              <div className="stat-sub">{pctOf(selCard.dayPnl, selCard.startCapital)} of fresh capital</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Round trips</div>
              <div className="mono">{stats.sells.length}</div>
              <div className="stat-sub">{selCard.wins} won · {selCard.losses} lost</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Best trade</div>
              <div className={cls(stats.best?.pnl ?? null)}>
                {stats.best ? `${inr(stats.best.pnl)} · ${stats.best.symbol}` : '—'}
              </div>
              <div className="stat-sub">{stats.best ? STRAT_LABELS.get(stats.best.strategy) ?? stats.best.strategy : 'no exits'}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Worst trade</div>
              <div className={cls(stats.worst?.pnl ?? null)}>
                {stats.worst ? `${inr(stats.worst.pnl)} · ${stats.worst.symbol}` : '—'}
              </div>
              <div className="stat-sub">{stats.worst ? EXIT_CHIP[stats.worst.exitClass].label : 'no exits'}</div>
            </div>
          </div>

          {selCard.trades.length ? (
            <div style={{ overflowX: 'auto' }}>
              <div className="table paper-ledger" style={{ minWidth: 980 }}>
                <div className="tr head">
                  <span>Time</span><span>Method</span><span>Symbol</span><span>Side</span>
                  <span>Qty</span><span>Price</span><span>P&L</span><span>Exit</span><span>Technical reason</span>
                </div>
                {selCard.trades.map((t, i) => {
                  const chip = EXIT_CHIP[t.exitClass];
                  return (
                    <div key={i} className="tr">
                      <span className="mono muted">{t.time}</span>
                      <span className="muted">{STRAT_LABELS.get(t.strategy) ?? t.strategy}</span>
                      <span className="mono" style={{ fontWeight: 700 }}>{t.symbol}</span>
                      <span className={t.side === 'BUY' ? 'up' : 'down'} style={{ fontWeight: 700 }}>{t.side}</span>
                      <span className="mono">{t.qty}</span>
                      <span className="mono">{inr(t.price, 2)}</span>
                      <span className={cls(t.side === 'SELL' ? t.pnl : null)} style={{ fontWeight: 600 }}>
                        {t.side === 'SELL'
                          ? `${inr(t.pnl)}${t.retPct != null ? ` (${t.retPct >= 0 ? '+' : ''}${t.retPct}%)` : ''}`
                          : '—'}
                      </span>
                      <span>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: chip.color, background: chip.bg, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap' }}>
                          {chip.label}
                        </span>
                        {t.newsDriven && (
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#f72585', background: 'rgba(247,37,133,0.12)', borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap', marginLeft: 4 }}>
                            NEWS
                          </span>
                        )}
                      </span>
                      <span style={{ fontSize: 12, lineHeight: 1.5, whiteSpace: 'normal', textAlign: 'left' }}>
                        <div>{t.reason}</div>
                        <div className="mono muted" style={{ fontSize: 11, marginTop: 3 }}>{t.tech}</div>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="empty">No trades this session — no method fired a signal.</div>
          )}
        </div>
      )}

      <div className="muted" style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.65 }}>
        Generated {new Date(store.ts).toLocaleString('en-IN')} · 5-min NSE bars · intraday only, squared off daily
        <br />
        Simulated fills: 0.05% slippage per side; brokerage, STT, stamp duty, impact and circuit limits are not modelled.
        <br />
        universe = today’s large-cap list (mild survivorship)
      </div>
    </div>
  );
}
