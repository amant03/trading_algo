import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithTimeout } from '../api';
import { fmtSessionStamp } from '../format';
import StockLink from './StockLink';

interface LongTermPosition {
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

interface LongTermClosed {
  key: string;
  botId: string;
  botName: string;
  symbol: string;
  name: string;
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
}

interface LongTermWatch {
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

interface LongTermBot {
  id: string;
  num: number;
  name: string;
  strategy: string;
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

interface LongTermFile {
  ts: string;
  generatedAt: string;
  sourceGeneratedAt: string | null;
  asOf: string;
  config: { capitalPerBot: number; minConfidence: number; buyZonePct: number; note: string; costNote: string };
  bots: LongTermBot[];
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

const URLS = [
  '/data/paper/longterm.json',
  '/paper/longterm.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/paper/longterm.json',
];

const inr = (n: number | null | undefined, digits = 0): string =>
  n == null || !Number.isFinite(n) ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: digits })}`;
const pct = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n) ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
const cls = (n: number | null | undefined): string => (n == null ? '' : n > 0.004 ? 'up' : n < -0.004 ? 'down' : '');
const confCls = (n: number): string => (n >= 75 ? 'strong' : n >= 65 ? 'good' : 'ok');

function statusClass(status: LongTermWatch['status']): string {
  if (status === 'buy-zone') return 'buy-zone';
  if (status === 'waiting') return 'waiting';
  if (status === 'extended') return 'extended';
  if (status === 'invalidated') return 'invalidated';
  return 'target';
}

export default function LongTermPaper() {
  const [data, setData] = useState<LongTermFile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showAllWatch, setShowAllWatch] = useState(false);
  const [watchFilter, setWatchFilter] = useState<'all' | 'buy-zone' | 'waiting' | 'extended'>('all');

  useEffect(() => {
    let live = true;
    let inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const stamp = Date.now();
        const results = await Promise.all(
          URLS.map(async (url) => {
            try {
              const res = await fetchWithTimeout(`${url}${url.includes('?') ? '&' : '?'}t=${stamp}`, { cache: 'no-store' }, 12_000);
              if (!res.ok) return null;
              const ct = res.headers.get('content-type') ?? '';
              if (ct.includes('text/html')) return null;
              const json = (await res.json()) as LongTermFile;
              if (!json || !Array.isArray(json.bots) || !json.summary) return null;
              return { json, stamp: Date.parse(json.ts || json.generatedAt || '') || 0 };
            } catch {
              return null;
            }
          }),
        );
        const best = results
          .filter((r): r is { json: LongTermFile; stamp: number } => r != null)
          .sort((a, b) => b.stamp - a.stamp)[0];
        if (!live) return;
        if (best) {
          setData(best.json);
          setErr(null);
        } else if (!data) {
          setErr('The long-term pattern book has not been published yet. It updates with the market automation.');
        }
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

  if (err && !data) return <div className="empty">{err}</div>;
  if (!data) return <div className="empty">Loading the long-term pattern book…</div>;

  const s = data.summary;
  const watchRows = data.watchlist.filter((w) => watchFilter === 'all' || w.status === watchFilter);
  const shownWatch = showAllWatch ? watchRows : watchRows.slice(0, 25);

  return (
    <div className="lt-page">
      <section className="panel reveal lt-hero">
        <div className="panel-title">
          <h3>Long-term pattern paper book</h3>
          <span className="hint">
            Technical Charts daily-bar setups · trigger · stop · target · confidence
            {data.asOf ? ` · scan as of ${data.asOf}` : ''}
          </span>
        </div>
        <div className="lt-stats">
          <div><span>Equity</span><b>{inr(s.equity)}</b><small>{pct(s.totalRetPct)} on {inr(s.allocated)}</small></div>
          <div><span>Total P&amp;L</span><b className={cls(s.totalPnl)}>{inr(s.totalPnl)}</b><small>realised {inr(s.realizedPnl)} · open {inr(s.unrealizedPnl)}</small></div>
          <div><span>Open positions</span><b>{s.openPositions}</b><small>{inr(s.openValue)} marked to last price</small></div>
          <div><span>Watching setups</span><b>{s.watching}</b><small>waiting for trigger or in buy zone</small></div>
          <div><span>Closed trades</span><b>{s.closedTrades}</b><small>{s.winRate != null ? `${s.winRate}% win rate · ${s.wins}W / ${s.losses}L` : 'no closed trades yet'}</small></div>
        </div>
        <p className="lt-note">{data.config.note}</p>
      </section>

      <section className="lt-bots">
        {data.bots.map((bot) => (
          <article className="panel reveal lt-bot" key={bot.id}>
            <div className="lt-bot-head">
              <div>
                <span className="lt-bot-num">Bot {bot.num}</span>
                <h4>{bot.name}</h4>
              </div>
              <b className={cls(bot.totalPnl)}>{inr(bot.totalPnl)}</b>
            </div>
            <p className="lt-bot-tag">{bot.tagline}</p>
            <div className="lt-bot-meta">
              <span>Equity <b>{inr(bot.equity)}</b></span>
              <span>Cash <b>{inr(bot.cash)}</b></span>
              <span>Trades <b>{bot.closedCount}</b></span>
              <span>Win rate <b>{bot.winRate != null ? `${bot.winRate}%` : '—'}</b></span>
            </div>
            {bot.open ? (
              <div className="lt-bot-open">
                <span className="lt-bot-open-k">Open</span>
                <StockLink symbol={bot.open.symbol}>{bot.open.symbol}</StockLink>
                <span>{bot.open.pattern} · {bot.open.confidence}%</span>
                <b className={cls(bot.open.unrealized)}>{pct(bot.open.unrealizedPct)}</b>
              </div>
            ) : (
              <div className="lt-bot-open muted">Flat · waiting for a setup inside the buy zone</div>
            )}
          </article>
        ))}
      </section>

      <section className="panel reveal lt-section">
        <div className="panel-title">
          <h3>Open long-term positions</h3>
          <span className="hint">held across sessions until target or pattern stop · marked to last daily close</span>
        </div>
        {data.open.length ? (
          <div className="lt-table-wrap">
            <table className="lt-table">
              <thead>
                <tr>
                  <th>Stock</th><th>Pattern</th><th>Bot</th><th>Qty</th><th>Entry</th><th>Last</th><th>Stop</th><th>Target</th><th>P&amp;L</th><th>Since</th>
                </tr>
              </thead>
              <tbody>
                {data.open.map((p) => (
                  <tr key={p.key}>
                    <td>
                      <StockLink symbol={p.symbol}>{p.symbol}</StockLink>
                      <small>{p.name}</small>
                    </td>
                    <td>
                      <b>{p.pattern}</b>
                      <small><span className={`lt-conf ${confCls(p.confidence)}`}>{p.confidence}%</span> · {p.family}</small>
                    </td>
                    <td>{p.botName}</td>
                    <td className="mono">{p.qty}</td>
                    <td className="mono">{inr(p.entryPrice, 2)}</td>
                    <td className="mono">{inr(p.lastPrice, 2)}</td>
                    <td className="mono down">{inr(p.stop, 2)}</td>
                    <td className="mono up">{inr(p.target, 2)}</td>
                    <td className={`mono ${cls(p.unrealized)}`}>
                      {inr(p.unrealized)} <small>({pct(p.unrealizedPct)})</small>
                    </td>
                    <td className="mono muted">{p.entryDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No open long-term position right now. Setups in the buy zone trigger a paper entry on the next run.</div>
        )}
      </section>

      <section className="panel reveal lt-section">
        <div className="panel-title">
          <h3>Monitored setups</h3>
          <span className="hint">the Technical Charts scan once it clears the pattern trigger</span>
        </div>
        <div className="lt-filters" role="tablist" aria-label="Long-term setup filter">
          {([
            ['all', 'All'],
            ['buy-zone', 'In buy zone'],
            ['waiting', 'Waiting'],
            ['extended', 'Extended'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={watchFilter === id}
              className={watchFilter === id ? 'on' : ''}
              onClick={() => { setWatchFilter(id); setShowAllWatch(false); }}
            >
              {label}
            </button>
          ))}
        </div>
        {shownWatch.length ? (
          <div className="lt-table-wrap">
            <table className="lt-table">
              <thead>
                <tr>
                  <th>Stock</th><th>Pattern</th><th>Confidence</th><th>Price</th><th>Trigger</th><th>Buy zone</th><th>Stop</th><th>Target</th><th>R:R</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {shownWatch.map((w) => (
                  <tr key={w.key}>
                    <td>
                      <StockLink symbol={w.symbol}>{w.symbol}</StockLink>
                      <small>{w.name}</small>
                    </td>
                    <td>
                      <b>{w.pattern}</b>
                      <small>{w.family}</small>
                    </td>
                    <td><span className={`lt-conf ${confCls(w.confidence)}`}>{w.confidence}%</span></td>
                    <td className="mono">{inr(w.price, 2)}</td>
                    <td className="mono">{inr(w.trigger, 2)}</td>
                    <td className="mono muted">{inr(w.trigger, 0)} – {inr(w.trigger * (1 + data.config.buyZonePct), 0)}</td>
                    <td className="mono down">{inr(w.stop, 2)}</td>
                    <td className="mono">{inr(w.target, 2)}</td>
                    <td className="mono">{w.rr != null ? `${w.rr.toFixed(1)} : 1` : '—'}</td>
                    <td>
                      <span className={`lt-status ${statusClass(w.status)}`}>{w.statusLabel}</span>
                      <small className="mono">{pct(w.distancePct)} vs trigger</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No monitored setup matches this filter.</div>
        )}
        {watchRows.length > 25 && (
          <button type="button" className="btn slim lt-more" onClick={() => setShowAllWatch((v) => !v)}>
            {showAllWatch ? 'Show top 25' : `Show all ${watchRows.length} setups`}
          </button>
        )}
      </section>

      <section className="panel reveal lt-section">
        <div className="panel-title">
          <h3>Closed long-term trades</h3>
          <span className="hint">exits at the pattern stop or measured target</span>
        </div>
        {data.closed.length ? (
          <div className="lt-table-wrap">
            <table className="lt-table">
              <thead>
                <tr>
                  <th>Stock</th><th>Pattern</th><th>Bot</th><th>Qty</th><th>Entry</th><th>Exit</th><th>Result</th><th>P&amp;L</th><th>Held</th>
                </tr>
              </thead>
              <tbody>
                {data.closed.map((c) => (
                  <tr key={`${c.key}-${c.botId}-${c.exitDate}`}>
                    <td>
                      <StockLink symbol={c.symbol}>{c.symbol}</StockLink>
                      <small>{c.name}</small>
                    </td>
                    <td>
                      <b>{c.pattern}</b>
                      <small>{c.confidence}% · {c.family}</small>
                    </td>
                    <td>{c.botName}</td>
                    <td className="mono">{c.qty}</td>
                    <td className="mono">{inr(c.entryPrice, 2)} <small>{c.entryDate}</small></td>
                    <td className="mono">{inr(c.exitPrice, 2)} <small>{c.exitDate}</small></td>
                    <td>
                      <span className={`lt-status ${c.exitReason === 'target' ? 'target' : 'invalidated'}`}>
                        {c.exitReason === 'target' ? 'Target hit' : 'Stop hit'}
                      </span>
                    </td>
                    <td className={`mono ${cls(c.pnl)}`}>{inr(c.pnl)} <small>({pct(c.retPct)})</small></td>
                    <td className="mono muted">{c.heldDays}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No closed long-term trades yet.</div>
        )}
      </section>

      <p className="lt-foot muted">
        Patterns come from the nightly scan on <Link to="/technical-charts">Technical Charts</Link>. Trigger, stop,
        target and confidence are copied from that scan; nothing here is advice. {data.config.costNote}{' '}
        Updated {fmtSessionStamp(data.generatedAt || data.ts)} IST.
      </p>
    </div>
  );
}
