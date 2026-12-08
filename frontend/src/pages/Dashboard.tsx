import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLive } from '../ws';
import { get } from '../api';
import LivePrice from '../components/LivePrice';
import { fmtPct, fmtSessionStamp, cls } from '../format';
import type { Instrument, NewsItem, Snapshot } from '../types';
import { Sparkline } from '../components/Sparkline';
import { sessionDailyCloses } from '../lib/dailySeries';
import SignalFeed from '../components/SignalFeed';
import NewsFeed from '../components/NewsFeed';
import NewsSentimentSummary from '../components/NewsSentimentSummary';
import TopPicks from '../components/TopPicks';
import { useScreenData } from '../lib/screenData';
import FiiDiiPanel from '../components/FiiDiiPanel';
import MacroBoard from '../components/MacroBoard';
import { classifySentiment } from '../lib/sentiment';
import { DASH_SECTIONS } from '../lib/dashSections';

/** Drop the legal suffix so "Adani Ports and Special Economic Zone Limited" fits the row. */
function shortCoName(name: string): string {
  return name
    .replace(/\s+\([^)]*\)/g, '')
    .replace(/\b(private|pvt\.?|limited|ltd\.?|incorporated|inc\.?|corporation|corp\.?)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.-])/g, '$1')
    .trim();
}

/** Same rule NewsFeed uses: Google News headlines get classified, backend rows carry their own. */
function newsTone(n: NewsItem): 'bullish' | 'bearish' | 'neutral' | string {
  return n.url ? classifySentiment(n.headline) : n.sentiment;
}

function SparkHistory({ symbol, extra, up }: { symbol: string; extra?: number[]; up: boolean }) {
  // Prefer today's intraday path fetched for this row. The stored sparkline
  // is only a short session stub, and many movers have none at all.
  const stored = useLive((s) => s.sparklines[symbol]);
  const fromStore = sessionDailyCloses(stored);
  const closes = extra && extra.length >= 2 ? extra : fromStore;
  return <Sparkline points={closes} up={up} fluid />;
}

function MoverTable({
  rows,
  instruments,
  onOpen,
}: {
  rows: Snapshot[];
  instruments: Instrument[];
  onOpen: (symbol: string) => void;
}) {
  const symbolKey = rows.map((r) => r.symbol).join(',');
  const [series, setSeries] = useState<Record<string, number[]>>({});
  const started = useRef(new Set<string>());

  useEffect(() => {
    const symbols = symbolKey ? symbolKey.split(',') : [];
    const missing = symbols.filter((sym) => {
      if (started.current.has(sym)) return false;
      // The store often already carries a usable daily sparkline — only pay
      // for a full 6-month chart fetch when it doesn't (issues.md E4).
      const has = sessionDailyCloses(useLive.getState().sparklines[sym]).length >= 2;
      if (has) started.current.add(sym);
      return !has;
    });
    if (!missing.length) return;
    for (const sym of missing) started.current.add(sym);
    let cancel = false;
    Promise.all(missing.map(async (sym) => {
      try {
        const body = await get<{ rows?: { c: number }[] }>(`/api/chart?symbol=${encodeURIComponent(sym)}&range=1d`);
        const closes = (body.rows ?? []).map((row) => row.c).filter((c) => typeof c === 'number' && c > 0);
        return [sym, closes] as const;
      } catch {
        return [sym, [] as number[]] as const;
      }
    })).then((pairs) => {
      if (cancel) return;
      setSeries((prev) => {
        const next = { ...prev };
        for (const [sym, closes] of pairs) next[sym] = closes;
        return next;
      });
    });
    return () => {
      cancel = true;
    };
  }, [symbolKey]);

  return (
    <div className="table-wrap mover-table">
      <table>
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Last</th>
            <th title="Today's intraday close">Today</th>
            <th>Chg %</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const inst = instruments.find((i) => i.symbol === s.symbol);
            const full = inst?.name ?? '';
            const name = full ? shortCoName(full) : '';
            const path = series[s.symbol];
            const livePath = path?.length && s.price > 0 && path[path.length - 1] !== s.price ? [...path, s.price] : path;
            return (
              <tr
                key={s.symbol}
                onClick={() => onOpen(s.symbol)}
                tabIndex={0}
                role="link"
                aria-label={`Open ${s.symbol}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpen(s.symbol);
                  }
                }}
              >
                <td>
                  <div className="sym-cell">{s.symbol}</div>
                  <div className="name-cell" title={full}>{name}</div>
                </td>
                <td className="mono">
                  <LivePrice quoteKey={s.symbol} price={s.price} className={s.changePct >= 0 ? 'up' : 'down'} />
                </td>
                <td className="spark-cell">
                  <SparkHistory symbol={s.symbol} extra={livePath} up={s.changePct >= 0} />
                </td>
                <td className="mono"><span className={s.changePct >= 0 ? 'up' : 'down'}>{fmtPct(s.changePct)}</span></td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="dim">Waiting for market data.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Secondary market context — visible header, body on demand. */
function QuietSection({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <details id={id} className="dash-section dash-quiet">
      <summary className="dash-head">
        <h2>{title}</h2>
        <p>{note}</p>
      </summary>
      {children}
    </details>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const snapshots = useLive((s) => s.snapshots);
  const signals = useLive((s) => s.signals);
  const news = useLive((s) => s.news);
  const overview = useLive((s) => s.overview);
  const storeInstruments = useLive((s) => s.instruments);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const screen = useScreenData();

  useEffect(() => {
    setInstruments(storeInstruments);
  }, [storeInstruments]);

  // Deep links from the landing page (`/insights#flows`) land on the section.
  // Data above it loads asynchronously and shifts the page, so re-scroll once
  // the tables and top picks have settled.
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const timers = [100, 900, 1800].map((delay) =>
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, delay),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [location.hash]);

  const live = useMemo(() => {
    const list = Object.values(snapshots).filter(Boolean) as Snapshot[];
    const gainers = [...list].sort((a, b) => b.changePct - a.changePct).slice(0, 6);
    const losers = [...list].sort((a, b) => a.changePct - b.changePct).slice(0, 6);
    return { list, gainers, losers };
  }, [snapshots]);

  const total = live.list.length || overview?.market.total || 0;
  const adv = overview?.market.advancers ?? live.list.filter((s) => s.changePct > 0).length;
  const dec = overview?.market.decliners ?? live.list.filter((s) => s.changePct < 0).length;
  const breadth = total ? (adv / total) * 100 : 0;
  const index = overview?.index;

  const newsPosPct = useMemo(() => {
    if (!news.length) return null;
    const pos = news.filter((n) => {
      const t = newsTone(n);
      return t === 'bullish' || t === 'BULLISH';
    }).length;
    return Math.round((pos / news.length) * 100);
  }, [news]);

  const sectors = (overview?.sectorPerformance ?? []).map((s) => ({ ...s, pct: s.changePct }));
  const sectorMin = sectors.length ? Math.min(...sectors.map((s) => s.pct)) : 0;
  const sectorMax = sectors.length ? Math.max(...sectors.map((s) => s.pct)) : 0;

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="dash">
      <h1 style={{ marginBottom: 4 }}>Market insights</h1>
      <p className="muted" style={{ marginBottom: 16, fontSize: 13 }}>
        Today's top ideas, the movers behind them, and the news tone — details one click away.
      </p>

      <nav className="dash-jump" aria-label="Dashboard sections">
        {DASH_SECTIONS.map((s) => (
          <button key={s.id} type="button" onClick={() => jump(s.id)}>{s.label}</button>
        ))}
      </nav>

      <div className="stat-grid">
        <div className="stat-card reveal">
          <div className="stat-label">NIFTY 50 Index</div>
          <div className="stat-value mono">
            {index ? (
              <LivePrice quoteKey="NIFTY50" price={index.price} showMove className={index.changePct >= 0 ? 'up' : 'down'} />
            ) : (
              <span className="skeleton">00000</span>
            )}
          </div>
          <div className="stat-sub">
            {index ? (
              <span className={index.changePct >= 0 ? 'up' : 'down'}>{fmtPct(index.changePct)}</span>
            ) : null}
          </div>
          <div className="stock-updated" title={index?.timestamp ? `Last index quote ${new Date(index.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })} IST` : 'Waiting for the index quote'}>
            <span className="stock-venue">NSE</span>
            {index?.timestamp ? `: ${fmtSessionStamp(index.timestamp)}` : ': awaiting quote'}
          </div>
        </div>
        <div className="stat-card reveal reveal-1">
          <div className="stat-label">Advancers / Decliners</div>
          <div className="stat-value mono">
            <span className="up">{adv}</span>
            <span className="dim"> / </span>
            <span className="down">{dec}</span>
          </div>
          <div className="stat-sub">
            <span style={{ display: 'inline-block', width: 130, height: 5, background: 'rgba(15, 23, 42, 0.06)', borderRadius: 3, overflow: 'hidden' }}>
              <span style={{ display: 'block', width: `${breadth}%`, height: '100%', background: 'linear-gradient(90deg,var(--down),var(--amber),var(--up))' }} />
            </span>
            <span className="dim">{total} liquid names</span>
          </div>
        </div>
        <div className="stat-card reveal reveal-2">
          <div className="stat-label">Strong on both</div>
          <div className="stat-value mono">{screen.loading && !screen.combined.length ? <span className="skeleton">0</span> : screen.bothCount}</div>
          <div className="stat-sub">
            <span className="up">technical + fundamental</span>
            <span className="dim">agree · Buy</span>
          </div>
        </div>
        <div className="stat-card reveal reveal-3">
          <div className="stat-label">News tone</div>
          <div className="stat-value mono">{newsPosPct != null ? `${newsPosPct}%` : '—'}</div>
          <div className="stat-sub">
            <span className="up">positive</span>
            <span className="dim">in {news.length} headlines</span>
          </div>
        </div>
      </div>

      <section id="insights" className="dash-section">
        <header className="dash-head">
          <h2>Top insights</h2>
          <p>Stocks where the technical and fundamental reads agree. Click a row for the stock — open the screener for the full list and filters.</p>
        </header>
        <div className="panel">
          <TopPicks data={screen} limit={5} />
          <div style={{ marginTop: 10 }}>
            <Link to="/screener" className="btn">Open full screener →</Link>
          </div>
        </div>
      </section>

      <section id="movers" className="dash-section">
        <header className="dash-head">
          <h2>Top movers</h2>
          <p>Six strongest and six weakest names today. Click a row to open the stock.</p>
        </header>
        <div className="grid-2">
          <div className="panel">
            <div className="panel-title">
              <h3>Gainers</h3>
              <span className="hint">today</span>
            </div>
            <MoverTable rows={live.gainers} instruments={instruments} onOpen={(s) => navigate(`/stock/${s}`)} />
          </div>
          <div className="panel">
            <div className="panel-title">
              <h3>Losers</h3>
              <span className="hint">today</span>
            </div>
            <MoverTable rows={live.losers} instruments={instruments} onOpen={(s) => navigate(`/stock/${s}`)} />
          </div>
        </div>
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="panel-title">
            <h3>Sectors</h3>
            <span className="hint">average change</span>
          </div>
          <div className="sector-grid">
            {sectors.map((s) => (
              <div key={s.sector}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, gap: 8 }}>
                  <span className="muted" style={{ fontSize: 12 }}>{s.sector}</span>
                  <span className={cls('mono', s.pct >= 0 ? 'up' : 'down')} style={{ fontSize: 12, fontWeight: 600 }}>{fmtPct(s.pct)}</span>
                </div>
                <div style={{ height: 5, background: 'rgba(15, 23, 42, 0.05)', borderRadius: 3, overflow: 'hidden' }}>
                  <span
                    style={{
                      display: 'block',
                      height: '100%',
                      width: `${sectorMax !== sectorMin ? ((s.pct - sectorMin) / (sectorMax - sectorMin)) * 100 : 50}%`,
                      background: s.pct >= 0 ? 'linear-gradient(90deg,#00b877,var(--up))' : 'linear-gradient(90deg,#e04343,var(--down))',
                    }}
                  />
                </div>
              </div>
            ))}
            {sectors.length === 0 && <div className="empty">No sector data.</div>}
          </div>
          <div style={{ marginTop: 12 }}>
            <Link to="/sectors" className="btn slim">Open the sector rotation desk →</Link>
          </div>
        </div>
      </section>

      <section id="flows" className="dash-section">
        <header className="dash-head">
          <h2>Institutional activity</h2>
          <p>Daily FII/DII cash flows and F&amp;O positioning, plus the stocks and sectors where their stakes moved most last quarter.</p>
        </header>
        <FiiDiiPanel />
      </section>

      <section id="news" className="dash-section">
        <header className="dash-head">
          <h2>News</h2>
          <p>India headlines and the tone of the feed.</p>
        </header>
        <div className="panel">
          <NewsSentimentSummary />
          <div style={{ maxHeight: 320, overflowY: 'auto' }}>
            <NewsFeed items={news} limit={8} />
          </div>
        </div>
      </section>

      <QuietSection id="signals" title="Algorithmic signals" note="Latest signals from the eight strategies — open for the feed.">
        <div className="panel dash-signals">
          <SignalFeed signals={signals} limit={6} />
        </div>
      </QuietSection>

      <MacroBoard niftyPct={index?.changePct ?? null} />
    </div>
  );
}
