import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StockLink from '../components/StockLink';
import StockSearch from '../components/StockSearch';
import MarketIndices from '../components/MarketIndices';
import { useLive } from '../ws';
import { cls, fmt, fmtPct } from '../format';
import { shortCompanyName } from '../lib/companyName';
import { selectHomeMovers } from '../lib/homeMarketSummary';
import type { Snapshot } from '../types';

/** Stable shortlist: recognisable, liquid names that work as a first search. */
const STARTING_POINTS = [
  { symbol: 'RELIANCE', label: 'Reliance' },
  { symbol: 'HDFCBANK', label: 'HDFC Bank' },
  { symbol: 'TCS', label: 'TCS' },
  { symbol: 'INFY', label: 'Infosys' },
  { symbol: 'SBIN', label: 'SBI' },
  { symbol: 'ITC', label: 'ITC' },
];

const DESTINATIONS = [
  { to: '/insights', title: 'Market insights', desc: 'What moved and where breadth sits.' },
  { to: '/screener', title: 'Screener', desc: 'Rank companies by financial and chart checks.' },
  { to: '/sectors', title: 'Sectors', desc: 'Compare sector strength and momentum.' },
  { to: '/paper', title: 'Paper Trades', desc: 'Follow virtual-money strategy accounts.' },
];

function HomeMoverTable({
  rows,
  names,
  emptyText,
}: {
  rows: Snapshot[];
  names: Map<string, string>;
  emptyText: string;
}) {
  return (
    <div className="home-mover-table">
      <table>
        <thead>
          <tr>
            <th scope="col">Company</th>
            <th scope="col" className="home-num">Last</th>
            <th scope="col" className="home-num">Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const name = names.get(s.symbol) ?? '';
            return (
              <tr key={s.symbol}>
                <td>
                  <StockLink symbol={s.symbol} className="home-stock-link">
                    <span className="home-stock-sym mono">{s.symbol}</span>
                    {name ? (
                      <span className="home-stock-name" title={name}>
                        {name}
                      </span>
                    ) : null}
                  </StockLink>
                </td>
                <td className="mono home-num">{fmt(s.price)}</td>
                <td className="mono home-num">
                  <span className={s.changePct >= 0 ? 'up' : 'down'}>{fmtPct(s.changePct)}</span>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={3} className="home-mover-empty">
                {emptyText}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function Home() {
  const snapshots = useLive((s) => s.snapshots);
  const overview = useLive((s) => s.overview);
  const instruments = useLive((s) => s.instruments);
  const [mobileSide, setMobileSide] = useState<'gainers' | 'losers'>('gainers');

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const inst of instruments) {
      if (!map.has(inst.symbol)) {
        const short = shortCompanyName(inst.name);
        if (short) map.set(inst.symbol, short);
      }
    }
    return map;
  }, [instruments]);

  const movers = useMemo(() => selectHomeMovers(snapshots, overview, 5), [snapshots, overview]);
  const { breadth } = movers;
  const waiting = breadth.total === 0;

  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <h1 id="home-title">Search Indian stocks</h1>
        <p className="home-lede">
          Look up NSE and BSE companies by name, ticker or brand for live prices, financials and company research.
        </p>
        <div className="home-search">
          <StockSearch variant="hero" />
        </div>
        <div className="home-trending">
          <span className="home-trending-label">Common starting points</span>
          <ul className="home-start-list" aria-label="Common starting points">
            {STARTING_POINTS.map(({ symbol, label }) => (
              <li key={symbol}>
                <StockLink symbol={symbol} sameTab>
                  {label}
                </StockLink>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <MarketIndices />

      <section className="home-workspace" aria-label="Market movers and research destinations">
        <div className="home-movers">
          <header className="home-section-head">
            <h2>Movers in tracked stocks</h2>
            <Link to="/insights" className="home-head-link">
              Market insights
            </Link>
          </header>
          <p className="home-breadth-line">
            {waiting ? (
              'Breadth figures appear once tracked quotes arrive.'
            ) : (
              <>
                <span className="mono">{breadth.advancing}</span> advancing
                <span className="home-sep" aria-hidden="true">·</span>
                <span className="mono">{breadth.unchanged}</span> unchanged
                <span className="home-sep" aria-hidden="true">·</span>
                <span className="mono">{breadth.declining}</span> declining among{' '}
                <span className="mono">{breadth.total}</span> tracked stocks
              </>
            )}
          </p>

          <div className="home-mover-switch" role="group" aria-label="Choose gainers or losers">
            <button
              type="button"
              aria-pressed={mobileSide === 'gainers'}
              aria-controls="home-movers-gainers"
              onClick={() => setMobileSide('gainers')}
            >
              Gainers
            </button>
            <button
              type="button"
              aria-pressed={mobileSide === 'losers'}
              aria-controls="home-movers-losers"
              onClick={() => setMobileSide('losers')}
            >
              Losers
            </button>
          </div>

          <div className="home-mover-grid">
            <div
              id="home-movers-gainers"
              className={cls('home-mover-col', mobileSide === 'gainers' && 'is-mobile-active')}
            >
              <h3>Gainers</h3>
              <HomeMoverTable
                rows={movers.gainers}
                names={names}
                emptyText={waiting ? 'Waiting for tracked stock quotes.' : 'No advancing stocks in the tracked sample.'}
              />
            </div>
            <div
              id="home-movers-losers"
              className={cls('home-mover-col', mobileSide === 'losers' && 'is-mobile-active')}
            >
              <h3>Losers</h3>
              <HomeMoverTable
                rows={movers.losers}
                names={names}
                emptyText={waiting ? 'Waiting for tracked stock quotes.' : 'No declining stocks in the tracked sample.'}
              />
            </div>
          </div>
        </div>

        <aside className="home-destinations" aria-labelledby="home-ways-title">
          <h2 id="home-ways-title">Ways into the market</h2>
          <ul className="home-dest-list">
            {DESTINATIONS.map((item) => (
              <li key={item.to}>
                <Link to={item.to}>
                  <span className="home-dest-title">{item.title}</span>
                  <span className="home-dest-desc">{item.desc}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </section>
    </div>
  );
}
