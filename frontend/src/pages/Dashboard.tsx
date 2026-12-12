import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLive } from '../ws';
import { get } from '../api';
import LivePrice from '../components/LivePrice';
import { fmtPct, cls } from '../format';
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
import WatchlistPeek from '../components/WatchlistPeek';
import { DASH_SECTIONS } from '../lib/dashSections';
import { openAndScrollToId } from '../lib/dashScroll';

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

function SectorBars({ sectors }: { sectors: { sector: string; pct: number }[] }) {
  const min = sectors.length ? Math.min(...sectors.map((s) => s.pct)) : 0;
  const max = sectors.length ? Math.max(...sectors.map((s) => s.pct)) : 0;
  return (
    <>
      <div className="sector-grid">
        {sectors.map((s) => (
          <div key={s.sector}>
            <div className="sector-row-head">
              <span className="muted">{s.sector}</span>
              <span className={cls('mono', s.pct >= 0 ? 'up' : 'down')}>{fmtPct(s.pct)}</span>
            </div>
            <div className="sector-row-track">
              <span
                style={{
                  width: `${max !== min ? ((s.pct - min) / (max - min)) * 100 : 50}%`,
                  background: s.pct >= 0
                    ? 'linear-gradient(90deg,#00b877,var(--up))'
                    : 'linear-gradient(90deg,#e04343,var(--down))',
                }}
              />
            </div>
          </div>
        ))}
        {sectors.length === 0 && <div className="empty">No sector data.</div>}
      </div>
      <div className="movers-foot">
        <Link to="/sectors" className="btn slim">Open the sector rotation desk →</Link>
      </div>
    </>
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

type MoverView = 'gainers' | 'losers' | 'sectors';

const MOVER_TABS: { id: MoverView; label: string }[] = [
  { id: 'gainers', label: 'Gainers' },
  { id: 'losers', label: 'Losers' },
  { id: 'sectors', label: 'Sectors' },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const snapshots = useLive((s) => s.snapshots);
  const signals = useLive((s) => s.signals);
  const news = useLive((s) => s.news);
  const overview = useLive((s) => s.overview);
  const storeInstruments = useLive((s) => s.instruments);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [moverView, setMoverView] = useState<MoverView>('gainers');
  const screen = useScreenData();

  useEffect(() => {
    setInstruments(storeInstruments);
  }, [storeInstruments]);

  // Deep links from the landing page (`/insights#flows`) land on the section.
  // The sections below are now disclosures, so open the owner before scrolling.
  // Data above it loads asynchronously and shifts the page, so re-scroll once
  // the tables and top picks have settled.
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const timers = [100, 900, 1800].map((delay) =>
      window.setTimeout(() => {
        openAndScrollToId(id);
      }, delay),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [location.hash]);

  const live = useMemo(() => {
    const list = Object.values(snapshots).filter(Boolean) as Snapshot[];
    return {
      gainers: [...list].sort((a, b) => b.changePct - a.changePct).slice(0, 5),
      losers: [...list].sort((a, b) => a.changePct - b.changePct).slice(0, 5),
    };
  }, [snapshots]);

  const index = overview?.index;

  const sectors = (overview?.sectorPerformance ?? []).map((s) => ({ ...s, pct: s.changePct }));
  const bothCount =
    (screen.loading && !screen.combined.length) || (screen.err && !screen.combined.length)
      ? null
      : screen.bothCount;

  const jump = (id: string) => {
    openAndScrollToId(id);
  };

  return (
    <div className="dash">
      <header className="insights-head">
        <div>
          <h1>Market insights</h1>
          <p className="muted dash-intro">
            The market mood in one line, then the strongest ideas. Everything else is folded away — open a section when
            you want the working.
          </p>
        </div>
        <WatchlistPeek />
      </header>

      <MarketToday bothCount={bothCount} />

      <nav className="dash-jump" aria-label="On this page">
        <span className="dash-jump-kicker">On this page</span>
        {DASH_SECTIONS.map((s) => (
          <button key={s.id} type="button" onClick={() => jump(s.id)}>{s.label}</button>
        ))}
      </nav>

      <section id="insights" className="dash-section">
        <header className="dash-head">
          <h2>Top ideas</h2>
          <p>Stocks where the chart and the business both score well. Open one for the full story.</p>
        </header>
        <div className="panel">
          <TopPicks data={screen} limit={5} />
          <div style={{ marginTop: 10 }}>
            <Link to="/screener" className="btn">Open full screener →</Link>
          </div>
        </div>
      </section>

      <div className="mt-details-head">
        <span>Market detail</span>
        <span>open a section to see the working</span>
      </div>

      <QuietSection
        id="movers"
        title="Movers & sectors"
        note={`${live.gainers.length} gainers · ${live.losers.length} losers · ${sectors.length} sectors from the live tape.`}
      >
        <div className="panel movers-panel">
          <div className="movers-tabs" role="tablist" aria-label="Movers view">
            {MOVER_TABS.map((tab) => {
              const count =
                tab.id === 'gainers' ? live.gainers.length
                  : tab.id === 'losers' ? live.losers.length
                    : sectors.length;
              return (
                <button
                  key={tab.id}
                  id={`movers-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={moverView === tab.id}
                  aria-controls="movers-panel"
                  className={cls('movers-tab', moverView === tab.id && 'on')}
                  onClick={() => setMoverView(tab.id)}
                >
                  {tab.label} <span>{count}</span>
                </button>
              );
            })}
          </div>
          <div id="movers-panel" role="tabpanel" aria-labelledby={`movers-tab-${moverView}`}>
            {moverView === 'gainers' && (
              <MoverTable rows={live.gainers} instruments={instruments} onOpen={(s) => navigate(`/stock/${s}`)} />
            )}
            {moverView === 'losers' && (
              <MoverTable rows={live.losers} instruments={instruments} onOpen={(s) => navigate(`/stock/${s}`)} />
            )}
            {moverView === 'sectors' && <SectorBars sectors={sectors} />}
          </div>
        </div>
      </QuietSection>

      <QuietSection
        id="flows"
        title="What big investors did"
        note="Two views: daily cash for FII and DII, and where their quarterly ownership moved."
      >
        <FiiDiiPanel />
      </QuietSection>

      <QuietSection
        id="news"
        title="Today's news"
        note={news.length ? `${news.length} headlines and the overall mood of the feed.` : 'Headlines and the overall mood of the feed.'}
      >
        <div className="panel">
          <NewsSentimentSummary />
          <div className="dash-news-scroll">
            <NewsFeed items={news} limit={8} />
          </div>
        </div>
      </QuietSection>

      <QuietSection
        id="global"
        title="Global backdrop"
        note="Three views: market uncertainty, official India forecasts and global-bank headlines."
      >
        <GlobalLens />
      </QuietSection>

      <QuietSection
        id="signals"
        title="Strategy signals"
        note={signals.length ? `${signals.length} recent signals from eight strategies.` : 'Latest signals from eight strategies.'}
      >
        <div className="panel dash-signals">
          <SignalFeed signals={signals} limit={6} />
        </div>
      </QuietSection>

      <QuietSection
        id="macro"
        title="Commodities & correlation"
        note="Five benchmarks — Brent, gold, silver, copper and USD/INR — and how they usually land on India."
      >
        <MacroBoard niftyPct={index?.changePct ?? null} />
      </QuietSection>
    </div>
  );
}
