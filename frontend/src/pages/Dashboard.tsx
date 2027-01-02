import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLive } from '../ws';
import LivePrice from '../components/LivePrice';
import StockLink from '../components/StockLink';
import { fmtPct, cls } from '../format';
import type { Snapshot } from '../types';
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
import { topbarCssHeight } from '../lib/stickyTopbar';
import { selectMovers } from '../lib/homeMarketSummary';

function MoverTable({
  rows,
  names,
}: {
  rows: Snapshot[];
  names: Map<string, string>;
}) {
  return (
    <div className="table-wrap mover-table">
      <table>
        <thead>
          <tr>
            <th scope="col">Company</th>
            <th scope="col" className="mover-num">Last</th>
            <th scope="col" className="mover-num">Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const name = names.get(s.symbol) ?? '';
            return (
              <tr key={s.symbol}>
                <td>
                  <StockLink
                    symbol={s.symbol}
                    className="mover-stock-link"
                    aria-label={`Open ${name ? `${name} (${s.symbol})` : s.symbol}`}
                  >
                    <span className="sym-cell mono">{s.symbol}</span>
                    {name ? (
                      <span className="name-cell" title={name}>
                        {name}
                      </span>
                    ) : null}
                  </StockLink>
                </td>
                <td className="mono mover-num">
                  <LivePrice quoteKey={s.symbol} price={s.price} className="mover-px" />
                </td>
                <td className="mono mover-num">
                  <span className={s.changePct >= 0 ? 'up' : 'down'}>{fmtPct(s.changePct)}</span>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={3} className="mover-empty">
                No tracked stocks on this side right now.
              </td>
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
        <Link to="/sectors" className="dash-text-link">All sectors</Link>
      </div>
    </>
  );
}

/** One plain section in the page's continuous scroll — no collapsibles. */
function DashSection({
  id,
  title,
  note,
  action,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="dash-section">
      <header className="dash-head">
        <h2>{title}</h2>
        {note ? <p>{note}</p> : null}
        {action}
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
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>(DASH_SECTIONS[0].id);
  const [moverSide, setMoverSide] = useState<'gainers' | 'losers'>('gainers');
  const dashRef = useRef<HTMLDivElement>(null);
  const screen = useScreenData();
  // While a hash jump/restore is settling, the scroll spy must not rewrite the
  // URL with an intermediate section.
  const spySuppressUntil = useRef(0);

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const inst of storeInstruments) {
      if (!map.has(inst.symbol) && inst.name) map.set(inst.symbol, shortCompanyName(inst.name));
    }
    return map;
  }, [storeInstruments]);

  // Bind sticky jump rail and anchor scroll margins to the real masthead height.
  useEffect(() => {
    const root = dashRef.current;
    if (!root) return;
    const bar = document.querySelector<HTMLElement>('.topbar');
    const apply = () => {
      const zoom = Number.parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
      if (bar) {
        const height = topbarCssHeight(bar.getBoundingClientRect().height, zoom);
        if (height > 0) root.style.setProperty('--insights-topbar-h', `${height}px`);
      }
      const jumpEl = root.querySelector<HTMLElement>('.dash-jump');
      if (jumpEl) {
        const jumpHeight = topbarCssHeight(jumpEl.getBoundingClientRect().height, zoom);
        if (jumpHeight > 0) root.style.setProperty('--insights-jump-h', `${jumpHeight}px`);
      }
    };
    apply();
    const timer = window.setTimeout(apply, 300);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    if (bar && observer) observer.observe(bar);
    const jumpEl = root.querySelector<HTMLElement>('.dash-jump');
    if (jumpEl && observer) observer.observe(jumpEl);
    window.addEventListener('resize', apply);
    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
      window.removeEventListener('resize', apply);
    };
  }, []);

  // Active section indicator for the jump rail (aria-current="location").
  useEffect(() => {
    let frame = 0;
    const compute = () => {
      frame = 0;
      if (window.location.pathname !== '/insights') return;
      if (Date.now() < spySuppressUntil.current) return;
      const root = dashRef.current;
      const topbarBottom = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
      const jumpHeight = root?.querySelector('.dash-jump')?.getBoundingClientRect().height ?? 44;
      const line = topbarBottom + jumpHeight + 24;
      let current = '';
      for (const section of DASH_SECTIONS) {
        const el = document.getElementById(section.id);
        if (el && el.getBoundingClientRect().top <= line) current = section.id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) {
        current = DASH_SECTIONS[DASH_SECTIONS.length - 1].id;
      }
      const next = current || DASH_SECTIONS[0].id;
      setActiveSection((prev) => (prev === next ? prev : next));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(compute);
    };
    schedule();
    const timer = window.setTimeout(compute, 600);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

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

  const live = useMemo(() => selectMovers(Object.values(snapshots), 5), [snapshots]);

  const index = overview?.index;

  const sectors = (overview?.sectorPerformance ?? []).map((s) => ({ ...s, pct: s.changePct }));
  const selectedSectorData = selectedSector
    ? sectors.find((sector) => sector.sector === selectedSector) ?? null
    : null;

  const jump = (id: string) => {
    spySuppressUntil.current = Date.now() + 4200;
    setActiveSection(id);
    navigate({ pathname: location.pathname, search: location.search, hash: `#${id}` });
  };

  return (
    <div className="dash" ref={dashRef}>
      <MarketToday />

      <nav className="dash-jump" aria-label="On this page">
        {DASH_SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className={cls(activeSection === s.id && 'is-active')}
            aria-current={activeSection === s.id ? 'location' : undefined}
            onClick={(e) => {
              e.preventDefault();
              jump(s.id);
            }}
          >
            {s.label}
          </a>
        ))}
      </nav>

      <DashSection id="movers" title="Movers & sectors">
        <div className="movers-panel">
          <div className="movers-mobile-tabs" role="group" aria-label="Choose gainers or losers">
            <button
              type="button"
              aria-pressed={moverSide === 'gainers'}
              onClick={() => setMoverSide('gainers')}
            >
              Gainers
            </button>
            <button
              type="button"
              aria-pressed={moverSide === 'losers'}
              onClick={() => setMoverSide('losers')}
            >
              Losers
            </button>
          </div>
          <div className="movers-split">
            <div className={cls('movers-pane', moverSide !== 'gainers' && 'is-mobile-off')}>
              <div className="movers-subhead">
                <h3>Gainers</h3>
              </div>
              <MoverTable rows={live.gainers} names={names} />
            </div>
            <div className={cls('movers-pane', moverSide !== 'losers' && 'is-mobile-off')}>
              <div className="movers-subhead">
                <h3>Losers</h3>
              </div>
              <MoverTable rows={live.losers} names={names} />
            </div>
          </div>
          <div className="movers-sectors">
            <div className="movers-subhead">
              <h3>Sector performance</h3>
            </div>
            <SectorBars sectors={sectors} onSelect={setSelectedSector} />
          </div>
        </div>
      </DashSection>

      <DashSection id="flows" title="Institutional flows">
        <FiiDiiPanel />
      </DashSection>

      <DashSection
        id="insights"
        title="Top ideas"
        action={<Link to="/screener" className="dash-head-link">Open screener</Link>}
      >
        <div className="dash-flat-block dash-picks">
          <TopPicks data={screen} limit={5} />
        </div>
      </DashSection>

      <div className="dash-pair">
        <DashSection id="news" title="News">
          <div className="dash-flat-block">
            <div className="dash-news-meter">
              <NewsSentimentSummary />
            </div>
            <div className="dash-news-scroll">
              <NewsFeed items={news} limit={8} />
            </div>
          </div>
        </DashSection>

        <DashSection id="signals" title="Strategy signals">
          <div className="dash-signals dash-flat-block">
            <SignalFeed signals={signals} limit={6} />
          </div>
        </DashSection>
      </div>

      <DashSection id="global" title="Global backdrop">
        <GlobalLens />
      </DashSection>

      <DashSection id="macro" title="Commodities & correlation">
        <MacroBoard niftyPct={index?.changePct ?? null} />
      </DashSection>

      <SectorPerformancePopup
        target={selectedSectorData}
        instruments={storeInstruments}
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
