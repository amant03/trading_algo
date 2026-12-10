import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLive } from '../ws';
import { get } from '../api';
import LivePrice from '../components/LivePrice';
import { fmtPct, fmtSessionStamp, cls } from '../format';
import type { Instrument, Snapshot } from '../types';
import { Sparkline } from '../components/Sparkline';
import { sessionDailyCloses } from '../lib/dailySeries';
import SignalFeed from '../components/SignalFeed';
import NewsFeed from '../components/NewsFeed';
import NewsSentimentSummary from '../components/NewsSentimentSummary';
import TopPicks from '../components/TopPicks';
import MarketToday from '../components/MarketToday';
import { useScreenData } from '../lib/screenData';
import FiiDiiPanel from '../components/FiiDiiPanel';
import MacroBoard from '../components/MacroBoard';
import GlobalLens from '../components/GlobalLens';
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

  const index = overview?.index;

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
        A short read of what the market is doing today. The detailed desks are below — open them only if you want the
        working.
      </p>

      <MarketToday />

      <nav className="dash-jump" aria-label="Dashboard sections" style={{ marginTop: 14 }}>
        {DASH_SECTIONS.map((s) => (
          <button key={s.id} type="button" onClick={() => jump(s.id)}>{s.label}</button>
        ))}
      </nav>

      <div className="mt-details-head">
        <span>Only if you want the details</span>
        <span>stocks · sectors · big money · news · signals</span>
      </div>

      <section id="insights" className="dash-section">
        <header className="dash-head">
          <h2>Ideas worth a look</h2>
          <p>Stocks our technical and fundamental checks both like. Open one to see the full page.</p>
        </header>
        <div className="panel">
          <TopPicks data={screen} limit={5} />
          <div style={{ marginTop: 10 }}>
            <Link to="/screener" className="btn">Open full screener →</Link>
          </div>
        </div>
      </section>

      <GlobalLens />

      <section id="movers" className="dash-section">
        <header className="dash-head">
          <h2>Biggest movers today</h2>
          <p>The strongest and weakest names in the live tape. Tap a row to open the stock.</p>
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
          <h2>What big investors did</h2>
          <p>Foreign funds (FII) and Indian funds (DII): the cash they moved and where it went.</p>
        </header>
        <FiiDiiPanel />
      </section>

      <section id="news" className="dash-section">
        <header className="dash-head">
          <h2>Today's news</h2>
          <p>Headlines that matter for Indian stocks, and the overall mood of the feed.</p>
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
