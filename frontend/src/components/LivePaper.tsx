import { useEffect, useState } from 'react';

interface LiveTrade {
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

interface LiveOpen {
  strategy: string;
  symbol: string;
  qty: number;
  entryPrice: number;
  lastPrice: number;
  unrealized: number;
  unrealizedPct: number;
  entryTime: string;
  entryReason: string;
}

interface LiveLeg {
  date: string;
  weekday: string;
  status: 'open' | 'closed' | 'holiday';
  startCapital: number;
  cash: number;
  realizedPnl: number;
  unrealizedPnl: number;
  dayPnl: number;
  dayPnlPct: number;
  wins: number;
  losses: number;
  open: LiveOpen[];
  trades: LiveTrade[];
  bars: number;
}

interface LiveStore {
  ts: string;
  in: LiveLeg | null;
}

const LIVE_URLS = [
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/paper/live.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/live.json',
  '/paper/live.json',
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

const EXIT_LABEL: Record<LiveTrade['exitClass'], string> = {
  entry: 'Entry',
  eod: 'Square-off',
  'signal-exit': 'Signal exit',
  'stop-loss': 'Stop-loss',
  'news-exit': 'News exit',
};

const moneyIn = (n: number | null | undefined, digits = 0): string =>
  n == null || !isFinite(n) ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: digits })}`;

const money = moneyIn;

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
  return isNaN(d.getTime()) ? date : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

function LegPanel({
  leg,
  refreshedAt,
}: {
  leg: LiveLeg | null;
  refreshedAt: string;
}) {
  const [showTrades, setShowTrades] = useState(false);
  if (!leg) return <div className="empty">No live session published yet.</div>;
  const live = leg.status === 'open';
  const sells = leg.trades.filter((t) => t.side === 'SELL');

  return (
    <div className="panel reveal" style={{ padding: '14px 18px' }}>
      <div className="panel-title" style={{ flexWrap: 'wrap', gap: 10 }}>
        <h3>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', color: '#7aa2f7', background: 'rgba(122,162,247,0.12)', borderRadius: 4, padding: '2px 7px', marginRight: 8 }}>
            NSE
          </span>
          India · NSE — fresh {money(leg.startCapital)}
        </h3>
          <span className="hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="dot" style={{ background: live ? 'var(--up)' : 'var(--down)', width: 7, height: 7, borderRadius: '50%', display: 'inline-block' }} />
          {prettyDate(leg.date)}
          {leg.status === 'open' ? ' · SESSION LIVE' : leg.status === 'closed' ? ' · CLOSED' : ' · NO SESSION'}
          {' · '}{refreshedAt}
        </span>
      </div>

      <div className="stat-grid" style={{ marginBottom: 12 }}>
        <div className="stat-card">
          <div className="stat-label">{live ? 'Day P&L (live)' : 'Day P&L'}</div>
          <div className={cls(leg.dayPnl)} style={{ fontSize: 22, fontWeight: 800 }}>{money(leg.dayPnl)}</div>
          <div className="stat-sub">{pctOf(leg.dayPnl, leg.startCapital)} of fresh {money(leg.startCapital)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Realised / Open</div>
          <div className={cls(leg.realizedPnl)}>{money(leg.realizedPnl)} <span className="muted">/</span> <span className={cls(leg.unrealizedPnl)}>{money(leg.unrealizedPnl)}</span></div>
          <div className="stat-sub">{leg.wins} won · {leg.losses} lost · {sells.length} round trips</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Open positions</div>
          <div className="mono" style={{ fontSize: 22, fontWeight: 800 }}>{leg.open.length}</div>
          <div className="stat-sub">1% stop on each · no take-profit</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Cash</div>
          <div className="mono">{money(leg.cash)}</div>
          <div className="stat-sub">{leg.bars} bars replayed today</div>
        </div>
      </div>

      {leg.open.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div className="muted" style={{ fontSize: 11, letterSpacing: '0.08em', marginBottom: 6 }}>HELD NOW — MARKED TO LATEST BAR</div>
          <div className="table">
            <div className="tr head">
              <span>Method</span><span>Symbol</span><span>Qty</span><span>Entry</span><span>Last</span><span>Unrealised</span>
            </div>
            {leg.open.map((p) => (
              <div className="tr" key={p.strategy + p.symbol}>
                <span className="muted">{STRAT_LABELS.get(p.strategy) ?? p.strategy}</span>
                <span className="mono" style={{ fontWeight: 700 }}>{p.symbol}</span>
                <span className="mono">{p.qty}</span>
                <span className="mono">{money(p.entryPrice, 2)} <small className="muted">{p.entryTime}</small></span>
                <span className="mono">{money(p.lastPrice, 2)}</span>
                <span className={cls(p.unrealized)} style={{ fontWeight: 700 }}>
                  {money(p.unrealized)} <small>({p.unrealizedPct >= 0 ? '+' : ''}{p.unrealizedPct}%)</small>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <button className="btn" style={{ fontSize: 12 }} onClick={() => setShowTrades(!showTrades)}>
        {showTrades ? 'Hide today\u2019s trades' : `Show today\u2019s trades (${leg.trades.length}) — newest first`}
      </button>
      {showTrades && (
        <div style={{ marginTop: 10, overflowX: 'auto' }}>
          {leg.trades.length ? (
            <div className="table paper-ledger" style={{ minWidth: 980 }}>
              <div className="tr head">
                <span>Time</span><span>Method</span><span>Symbol</span><span>Side</span>
                <span>Qty</span><span>Price</span><span>P&L</span><span>Exit</span><span>Technical reason</span>
              </div>
              {leg.trades.map((t, i) => (
                <div key={i} className="tr">
                  <span className="mono muted">{t.time}</span>
                  <span className="muted">{STRAT_LABELS.get(t.strategy) ?? t.strategy}</span>
                  <span className="mono" style={{ fontWeight: 700 }}>{t.symbol}</span>
                  <span className={t.side === 'BUY' ? 'up' : 'down'} style={{ fontWeight: 700 }}>{t.side}</span>
                  <span className="mono">{t.qty}</span>
                  <span className="mono">{money(t.price, 2)}</span>
                  <span className={cls(t.side === 'SELL' ? t.pnl : null)} style={{ fontWeight: 600 }}>
                    {t.side === 'SELL' ? `${money(t.pnl)}${t.retPct != null ? ` (${t.retPct >= 0 ? '+' : ''}${t.retPct}%)` : ''}` : '—'}
                  </span>
                  <span className="muted" style={{ fontSize: 11 }}>
                    {EXIT_LABEL[t.exitClass]}
                    {t.newsDriven && t.exitClass === 'entry' ? ' · NEWS' : ''}
                  </span>
                  <span style={{ fontSize: 12, lineHeight: 1.5, whiteSpace: 'normal', textAlign: 'left' }}>
                    <div>{t.reason}</div>
                    <div className="mono muted" style={{ fontSize: 11, marginTop: 3 }}>{t.tech}</div>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">No signals yet today — methods enter only when their setup triggers.</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function LivePaper() {
  const [store, setStore] = useState<LiveStore | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = async () => {
      for (const url of LIVE_URLS) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) continue;
          const data = (await res.json()) as LiveStore;
          if (!data || !('in' in data) || !data.in) continue;
          if (live) {
            setStore(data);
            setErr(null);
          }
          return;
        } catch {
          // try next mirror
        }
      }
      if (live) setErr('Live paper trading not published yet — it updates during market hours.');
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);

  if (err) return <div className="empty">{err}</div>;
  if (!store) return <div className="empty">Loading live paper trading…</div>;
  const refreshedAt = `updated ${new Date(store.ts).toLocaleTimeString('en-IN')}`;

  return (
    <div>
      <div className="panel reveal" style={{ marginBottom: 12, padding: '12px 16px' }}>
        <div className="panel-title" style={{ marginBottom: 8 }}>
          <h3>Live paper trading — {store.in?.date ? new Date(`${store.in.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'today’s NSE session'}</h3>
          <span className="hint">fresh ₹10,00,000 · long-only · buy and sell the same day · 1% stop · flat by 15:15</span>
        </div>
        <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
          The automation replays today&apos;s 5-minute NSE bars during market hours. Every buy is sold the
          same day: a 1% stop can close it early, and whatever is still open is squared off at 15:15.
          The book starts fresh at ₹10,00,000 the next session. For the last five sessions, see the
          Week Backtest tab.
        </div>
      </div>
      <div style={{ display: 'grid', gap: 12 }}>
        <LegPanel leg={store.in} refreshedAt={refreshedAt} />
      </div>
    </div>
  );
}
