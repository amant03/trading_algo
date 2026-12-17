import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLive } from '../ws';
import LivePrice from '../components/LivePrice';
import { fmtPct, cls } from '../format';
import type { Instrument, Snapshot } from '../types';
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
import { openAndScrollToId } from '../lib/dashScroll';
import { shortCompanyName } from '../lib/companyName';

function MoverTable({
  rows,
  instruments,
  onOpen,
}: {
  rows: Snapshot[];
  instruments: Instrument[];
  onOpen: (symbol: string) => void;
}) {
  return (
    <div className="table-wrap mover-table">
      <table>
        <thead>
          <tr>
            <th>Company</th>
            <th className="mover-num">Last</th>
            <th className="mover-num">Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const inst = instruments.find((i) => i.symbol === s.symbol);
            const full = inst?.name ?? '';
            const name = full ? shortCompanyName(full) : '';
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
                <td className="mono mover-num">
                  <LivePrice quoteKey={s.symbol} price={s.price} className={s.changePct >= 0 ? 'up' : 'down'} />
                </td>
                <td className="mono mover-num">
                  <span className={s.changePct >= 0 ? 'up' : 'down'}>{fmtPct(s.changePct)}</span>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={3} className="dim">Waiting for market data.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function SectorBars({ sectors }: { sectors: { sector: string; pct: number }[] }) {
  const maxAbs = Math.max(1, ...sectors.map((s) => Math.abs(s.pct)));
  return (
    <>
      <div className="sector-grid">
        {sectors.map((s) => {
          const width = Math.min(50, (Math.abs(s.pct) / maxAbs) * 50);
          return (
            <div key={s.sector}>
              <div className="sector-row-head">
                <span className="muted">{s.sector}</span>
                <span className={cls('mono', s.pct >= 0 ? 'up' : 'down')}>{fmtPct(s.pct)}</span>
              </div>
              <div className="sector-row-track" aria-hidden="true">
                <span
                  className={s.pct >= 0 ? 'pos' : 'neg'}
                  style={{ width: `${width}%`, left: s.pct >= 0 ? '50%' : `${50 - width}%` }}
                />
              </div>
            </div>
          );
        })}
        {sectors.length === 0 && <div className="empty">No sector data.</div>}
      </div>
      <div className="movers-foot">
        <Link to="/sectors" className="btn slim">Open the sector rotation desk</Link>
      </div>
    </>
  );
}

/** One plain section in the page's continuous scroll — no collapsibles. */
function DashSection({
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
    <section id={id} className="dash-section">
      <header className="dash-head">
        <h2>{title}</h2>
        <p>{note}</p>
      </header>
      {children}
    </section>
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
  // Data loads asynchronously and shifts the page, so re-scroll once the
  // tables and top picks have settled.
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
  const topPick = screen.combined[0] ?? null;
  const latestSignal = signals[0] ? { symbol: signals[0].symbol, direction: signals[0].direction } : null;

  return (
    <div className="dash">
      <h1 className="sr-only">Market insights</h1>

      <MarketToday
        bothCount={bothCount}
        topPick={topPick ? { symbol: topPick.symbol, combined: topPick.combined } : null}
        signalCount={signals.length}
        latestSignal={latestSignal}
      />

      <nav className="dash-jump" aria-label="On this page">
        {DASH_SECTIONS.map((s) => (
          <button key={s.id} type="button" onClick={() => jump(s.id)}>{s.label}</button>
        ))}
      </nav>

      <DashSection
        id="movers"
        title="Movers & sectors"
        note={`Top five gainers and losers plus ${sectors.length} tracked sectors from the live tape.`}
      >
        <div className="panel movers-panel">
          <div className="movers-split">
            <div>
              <div className="movers-subhead">
                <h3>Gainers</h3>
                <span>{live.gainers.length}</span>
              </div>
              <MoverTable rows={live.gainers} instruments={instruments} onOpen={(s) => navigate(`/stock/${s}`)} />
            </div>
            <div>
              <div className="movers-subhead">
                <h3>Losers</h3>
                <span>{live.losers.length}</span>
              </div>
              <MoverTable rows={live.losers} instruments={instruments} onOpen={(s) => navigate(`/stock/${s}`)} />
            </div>
          </div>
          <div className="movers-sectors">
            <div className="movers-subhead">
              <h3>Sector performance today</h3>
              <span>{sectors.length} sectors</span>
            </div>
            <SectorBars sectors={sectors} />
          </div>
        </div>
      </DashSection>

      <DashSection
        id="flows"
        title="What big investors did"
        note="Latest session cash for FII and DII, the sectors they bought and sold, and their top five stock adds and cuts from the latest quarterly filings."
      >
        <FiiDiiPanel />
      </DashSection>

      <section id="insights" className="dash-section">
        <header className="dash-head">
          <h2>Top ideas</h2>
          <p>Stocks where the chart and the business both score well. Open one for the full story.</p>
        </header>
        <div className="panel">
          <TopPicks data={screen} limit={5} />
          <div style={{ marginTop: 10 }}>
            <Link to="/screener" className="btn">Open full screener</Link>
          </div>
        </div>
      </section>

      <div className="dash-pair">
        <DashSection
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
        </DashSection>

        <DashSection
          id="signals"
          title="Strategy signals"
          note={signals.length ? `${signals.length} recent signals from eight strategies.` : 'Latest signals from eight strategies.'}
        >
          <div className="panel dash-signals">
            <SignalFeed signals={signals} limit={6} />
          </div>
        </DashSection>
      </div>

      <DashSection
        id="global"
        title="Global backdrop"
        note="Market uncertainty and short/long-term reads. Read more for components, forecasts and global-bank headlines."
      >
        <GlobalLens />
      </DashSection>

      <DashSection
        id="macro"
        title="Commodities & correlation"
        note="Benchmark quotes and how they move India. Read more for every quote and the full driver rules."
      >
        <MacroBoard niftyPct={index?.changePct ?? null} />
      </DashSection>
    </div>
  );
}
