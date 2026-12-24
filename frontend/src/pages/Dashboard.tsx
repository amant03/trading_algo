import { useEffect, useMemo, useRef, useState } from 'react';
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
import SectorPerformancePopup from '../components/SectorPerformancePopup';
import { useScreenData } from '../lib/screenData';
import FiiDiiPanel from '../components/FiiDiiPanel';
import MacroBoard from '../components/MacroBoard';
import GlobalLens from '../components/GlobalLens';
import { DASH_SECTIONS } from '../lib/dashSections';
import { shortCompanyName } from '../lib/companyName';
import { openStock } from '../lib/stockNav';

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

function SectorBars({
  sectors,
  onSelect,
}: {
  sectors: { sector: string; pct: number; count?: number }[];
  onSelect: (sector: string) => void;
}) {
  const maxAbs = Math.max(1, ...sectors.map((s) => Math.abs(s.pct)));
  return (
    <>
      <div className="sector-grid">
        {sectors.map((s) => {
          const width = Math.min(50, (Math.abs(s.pct) / maxAbs) * 50);
          return (
            <button
              key={s.sector}
              type="button"
              className="sector-bar"
              onClick={() => onSelect(s.sector)}
              aria-label={`View ${s.sector} sector stocks, average ${fmtPct(s.pct)} today`}
            >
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
            </button>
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
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const screen = useScreenData();
  // While a hash jump/restore is settling, the scroll spy must not rewrite the
  // URL with an intermediate section.
  const spySuppressUntil = useRef(0);

  useEffect(() => {
    setInstruments(storeInstruments);
  }, [storeInstruments]);

  useEffect(() => {
    if (location.hash.length > 1) spySuppressUntil.current = Date.now() + 4200;
  }, [location.key, location.hash]);

  // Reflect the section the visitor manually scrolls to in the URL, so
  // navigating into a stock and pressing Back lands on that same section.
  useEffect(() => {
    let frame = 0;
    let lastInput = 0;
    const markInput = () => {
      lastInput = Date.now();
    };
    const onScroll = () => {
      // A route transition can leave this listener alive for a frame while the
      // next lazy page starts scrolling; never stamp an Insights hash onto it.
      if (window.location.pathname !== '/insights') return;
      if (Date.now() < spySuppressUntil.current) return;
      if (Date.now() - lastInput > 900) return;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        if (window.location.pathname !== '/insights') return;
        let active = '';
        for (const section of DASH_SECTIONS) {
          const el = document.getElementById(section.id);
          if (el && el.getBoundingClientRect().top <= 140) active = section.id;
        }
        if (!active) return;
        const nextHash = `#${active}`;
        if (window.location.hash === nextHash) return;
        const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
        window.history.replaceState(window.history.state, '', nextUrl);
      });
    };
    const inputEvents = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    for (const name of inputEvents) window.addEventListener(name, markInput, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      for (const name of inputEvents) window.removeEventListener(name, markInput);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const live = useMemo(() => {
    const list = Object.values(snapshots).filter(Boolean) as Snapshot[];
    return {
      gainers: [...list].sort((a, b) => b.changePct - a.changePct).slice(0, 5),
      losers: [...list].sort((a, b) => a.changePct - b.changePct).slice(0, 5),
    };
  }, [snapshots]);

  const index = overview?.index;

  const sectors = (overview?.sectorPerformance ?? []).map((s) => ({ ...s, pct: s.changePct }));
  const selectedSectorData = selectedSector
    ? sectors.find((sector) => sector.sector === selectedSector) ?? null
    : null;
  const bothCount =
    (screen.loading && !screen.combined.length) || (screen.err && !screen.combined.length)
      ? null
      : screen.bothCount;

  const jump = (id: string) => {
    spySuppressUntil.current = Date.now() + 4200;
    navigate({ pathname: location.pathname, search: location.search, hash: `#${id}` });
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
        onJump={jump}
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
              <MoverTable rows={live.gainers} instruments={instruments} onOpen={(s) => openStock(s)} />
            </div>
            <div>
              <div className="movers-subhead">
                <h3>Losers</h3>
                <span>{live.losers.length}</span>
              </div>
              <MoverTable rows={live.losers} instruments={instruments} onOpen={(s) => openStock(s)} />
            </div>
          </div>
          <div className="movers-sectors">
            <div className="movers-subhead">
              <h3>Sector performance today</h3>
              <span>{sectors.length} sectors</span>
            </div>
            <SectorBars sectors={sectors} onSelect={setSelectedSector} />
          </div>
        </div>
      </DashSection>

      <DashSection
        id="flows"
        title="What big investors did"
        note="Daily FII/DII cash and sector flows, named large deals, and quarterly stock holding changes."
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

      <SectorPerformancePopup
        target={selectedSectorData}
        instruments={instruments}
        snapshots={snapshots}
        onClose={() => setSelectedSector(null)}
        onOpenStock={(symbol) => {
          openStock(symbol);
          setSelectedSector(null);
        }}
      />
    </div>
  );
}
