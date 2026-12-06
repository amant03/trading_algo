import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StockSearch from '../components/StockSearch';
import { useLive } from '../ws';
import { fmt, fmtPct } from '../format';
import { loadFiiDii, type FiiDiiFile } from '../lib/fiiDii';
import type { Snapshot } from '../types';

/** Stable shortlist: recognisable, liquid names that work as a first search. */
const TRENDING = ['RELIANCE', 'HDFCBANK', 'TCS', 'INFY', 'SBIN', 'ITC'];

const DESKS = [
  {
    to: '/screener',
    title: 'Screener',
    note: 'Rank the universe on technical and fundamental scores, then filter by sector and size.',
  },
  {
    to: '/sectors',
    title: 'Sector rotation',
    note: 'See which sectors are leading, improving, weakening or lagging — and why.',
  },
  {
    to: '/insights#flows',
    title: 'Institutional flows',
    note: 'FII and DII cash flows, F&O positioning, and the stocks and sectors they moved most.',
  },
  {
    to: '/learn',
    title: 'Learn',
    note: 'Eight short modules on charts, fundamentals, futures, options and risk.',
  },
];

const cr = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n)
    ? '—'
    : `${n >= 0 ? '+' : '−'}₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;

const flowCls = (n: number | null | undefined): string => (n == null ? '' : n < 0 ? 'down' : 'up');

export default function Home() {
  const snapshots = useLive((s) => s.snapshots);
  const overview = useLive((s) => s.overview);
  const [flows, setFlows] = useState<FiiDiiFile | null>(null);

  useEffect(() => {
    let live = true;
    loadFiiDii().then((data) => {
      if (live) setFlows(data);
    });
    return () => {
      live = false;
    };
  }, []);

  const index = overview?.index;
  const list = useMemo(() => Object.values(snapshots).filter(Boolean) as Snapshot[], [snapshots]);
  const adv = overview?.market.advancers ?? list.filter((s) => s.changePct > 0).length;
  const dec = overview?.market.decliners ?? list.filter((s) => s.changePct < 0).length;
  const latest = flows?.days.length ? flows.days[flows.days.length - 1] : null;

  return (
    <div className="home-page">
      <section className="home-hero">
        <span className="home-eyebrow">NSE · BSE · 5,000+ listed companies</span>
        <h1>
          Search any Indian stock.
          <br />
          <span>Read it like an analyst.</span>
        </h1>
        <p className="home-lede">Prices, fundamentals, ownership and institutional flows — one clean page, no noise.</p>

        <div className="home-search">
          <StockSearch variant="hero" />
        </div>

        <div className="home-trending">
          <span className="home-trending-label">Trending</span>
          {TRENDING.map((symbol) => (
            <Link key={symbol} className="home-chip" to={`/stock/${symbol}`}>
              {symbol}
            </Link>
          ))}
        </div>

        <div className="home-live" aria-label="Market now">
          <Link to="/insights" className="home-live-item">
            <span>NIFTY 50</span>
            <b className="mono">{index ? fmt(index.price) : '—'}</b>
            {index && <em className={index.changePct >= 0 ? 'up' : 'down'}>{fmtPct(index.changePct)}</em>}
          </Link>
          <Link to="/insights" className="home-live-item">
            <span>Advancers / decliners</span>
            <b className="mono">
              <span className="up">{adv}</span>
              <span className="dim"> / </span>
              <span className="down">{dec}</span>
            </b>
          </Link>
          <Link to="/insights#flows" className="home-live-item">
            <span>FII / DII cash</span>
            <b className="mono">
              <span className={flowCls(latest?.fiiCash)}>{cr(latest?.fiiCash)}</span>
              <span className="dim"> / </span>
              <span className={flowCls(latest?.diiCash)}>{cr(latest?.diiCash)}</span>
            </b>
          </Link>
        </div>
      </section>

      <section className="home-desks" aria-label="Explore TradeAlgo">
        {DESKS.map((desk, i) => (
          <Link key={desk.title} to={desk.to} className="home-desk">
            <span className="home-desk-index">{String(i + 1).padStart(2, '0')}</span>
            <span className="home-desk-body">
              <b>{desk.title}</b>
              <small>{desk.note}</small>
            </span>
            <span className="home-desk-arrow" aria-hidden="true">
              →
            </span>
          </Link>
        ))}
      </section>
    </div>
  );
}
