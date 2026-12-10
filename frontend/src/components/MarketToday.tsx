import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLive } from '../ws';
import { fmt, fmtPct, cls } from '../format';
import { classifySentiment } from '../lib/sentiment';
import { latestCashDay, loadFiiDii, type FiiDiiFile } from '../lib/fiiDii';
import type { Instrument, NewsItem, Snapshot } from '../types';

interface IndexQuote {
  symbol: string;
  name: string;
  price: number;
  changePct: number;
  dayLow?: number | null;
  dayHigh?: number | null;
  prevClose?: number | null;
}

interface MacroQuote {
  id: string;
  name: string;
  price: number;
  changePct: number;
  unit: string;
}

function shortCoName(name: string): string {
  return name
    .replace(/\s+\([^)]*\)/g, '')
    .replace(/\b(private|pvt\.?|limited|ltd\.?|incorporated|inc\.?|corporation|corp\.?)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.-])/g, '$1')
    .trim();
}

function moneyCr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
}

function flowWord(value: number | null | undefined): 'bought' | 'sold' | 'moved' {
  if (value == null || !Number.isFinite(value) || value === 0) return 'moved';
  return value > 0 ? 'bought' : 'sold';
}

function headlineFor(changePct: number | null | undefined): string {
  if (changePct == null) return 'Here is what the market is doing today';
  if (changePct >= 0.75) return 'Markets are having a good day';
  if (changePct >= 0.2) return 'Markets are up a little';
  if (changePct > -0.2) return 'Markets are flat today';
  if (changePct > -0.75) return 'Markets are down a little';
  return 'Markets are having a tough day';
}

function toneOfNews(item: NewsItem): string {
  return item.url ? classifySentiment(item.headline) : item.sentiment;
}

export default function MarketToday() {
  const overview = useLive((state) => state.overview);
  const snapshots = useLive((state) => state.snapshots);
  const news = useLive((state) => state.news);
  const instruments = useLive((state) => state.instruments);
  const [indices, setIndices] = useState<Record<string, IndexQuote>>({});
  const [macro, setMacro] = useState<MacroQuote[]>([]);
  const [flows, setFlows] = useState<FiiDiiFile | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      fetch('/api/live?symbols=NIFTY,SENSEX,BANKNIFTY', { headers: { Accept: 'application/json' } })
        .then(async (res) => (res.ok ? ((await res.json()) as { quotes?: IndexQuote[] }) : null))
        .then((data) => {
          if (!live || !Array.isArray(data?.quotes)) return;
          const next: Record<string, IndexQuote> = {};
          for (const quote of data.quotes) next[quote.symbol] = quote;
          setIndices(next);
        })
        .catch(() => {
          // keep the previous levels
        });
    };
    load();
    const timer = window.setInterval(load, 30_000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let live = true;
    fetch('/api/macro', { cache: 'no-store' })
      .then(async (res) => (res.ok ? ((await res.json()) as { quotes?: MacroQuote[] }) : null))
      .then((data) => {
        if (live && Array.isArray(data?.quotes)) setMacro(data.quotes);
      })
      .catch(() => {
        // the commodity card simply stays on its loading lines
      });
    loadFiiDii().then((file) => {
      if (live) setFlows(file);
    });
    return () => {
      live = false;
    };
  }, []);

  const nifty = indices.NIFTY50 ?? indices.NIFTY ?? (overview?.index
    ? {
        symbol: 'NIFTY50',
        name: 'NIFTY 50',
        price: overview.index.price,
        changePct: overview.index.changePct,
      }
    : null);
  const sensex = indices.SENSEX ?? null;
  const bankNifty = indices.BANKNIFTY ?? null;

  const list = useMemo(() => Object.values(snapshots).filter(Boolean) as Snapshot[], [snapshots]);
  const gainers = useMemo(() => [...list].sort((a, b) => b.changePct - a.changePct).slice(0, 2), [list]);
  const losers = useMemo(() => [...list].sort((a, b) => a.changePct - b.changePct).slice(0, 2), [list]);
  const adv = overview?.market.advancers ?? list.filter((s) => s.changePct > 0).length;
  const dec = overview?.market.decliners ?? list.filter((s) => s.changePct < 0).length;
  const total = list.length || overview?.market.total || adv + dec;

  const fiiDay = flows ? latestCashDay(flows.days) : null;
  const fii = fiiDay?.fiiCash ?? null;
  const dii = fiiDay?.diiCash ?? null;

  const gold = macro.find((quote) => quote.id === 'gold') ?? null;
  const silver = macro.find((quote) => quote.id === 'silver') ?? null;
  const usdinr = macro.find((quote) => quote.id === 'usdinr') ?? null;
  const goldInr =
    gold && usdinr ? (gold.price * usdinr.price * 10) / 31.1035 : null;
  const silverInr =
    silver && usdinr ? (silver.price * usdinr.price * 1000) / 31.1035 : null;

  const newsCounts = useMemo(() => {
    let positive = 0;
    let negative = 0;
    for (const item of news) {
      const tone = toneOfNews(item);
      if (tone === 'bullish' || tone === 'BULLISH') positive += 1;
      else if (tone === 'bearish' || tone === 'BEARISH') negative += 1;
    }
    const totalNews = news.length;
    return {
      positive,
      negative,
      neutral: totalNews - positive - negative,
      total: totalNews,
      posPct: totalNews ? Math.round((positive / totalNews) * 100) : null,
      negPct: totalNews ? Math.round((negative / totalNews) * 100) : null,
    };
  }, [news]);

  const newsMood =
    newsCounts.total === 0
      ? 'Waiting for headlines'
      : newsCounts.posPct != null && newsCounts.posPct >= 45
        ? 'Mostly positive'
        : newsCounts.negPct != null && newsCounts.negPct >= 45
          ? 'Mostly negative'
          : 'Mixed';

  const sectors = overview?.sectorPerformance ?? [];
  const bestSector = sectors.length
    ? sectors.reduce((best, item) => (item.changePct > best.changePct ? item : best), sectors[0])
    : null;
  const worstSector = sectors.length
    ? sectors.reduce((worst, item) => (item.changePct < worst.changePct ? item : worst), sectors[0])
    : null;

  const nameOf = (symbol: string) => {
    const instrument = instruments.find((item) => item.symbol === symbol);
    return instrument?.name ? shortCoName(instrument.name) : symbol;
  };

  const direction = nifty?.changePct ?? null;
  const lede: string[] = [];
  if (nifty) {
    const upDown = nifty.changePct >= 0 ? 'up' : 'down';
    let line = `Nifty 50 is ${upDown} ${Math.abs(nifty.changePct).toFixed(2)}% at ${fmt(nifty.price)}`;
    if (sensex) {
      line += `; the Sensex is ${sensex.changePct >= 0 ? 'up' : 'down'} ${Math.abs(sensex.changePct).toFixed(2)}%`;
    }
    if (total) line += `. ${adv} of the ${total} most-traded stocks are up.`;
    lede.push(line);
  }
  if (fii != null || dii != null) {
    const parts: string[] = [];
    if (fii != null) parts.push(`Foreign investors ${flowWord(fii)} ${moneyCr(fii)}`);
    if (dii != null) parts.push(`Indian funds ${flowWord(dii)} ${moneyCr(dii)}`);
    lede.push(`${parts.join(', ')}.`);
  }
  if (bestSector && worstSector && bestSector.sector !== worstSector.sector) {
    lede.push(
      `${bestSector.sector} is the strongest sector (${fmtPct(bestSector.changePct)}); ${worstSector.sector} is the weakest (${fmtPct(worstSector.changePct)}).`,
    );
  }

  const dateLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });

  return (
    <section className="market-today" aria-label="Today's market summary">
      <div className="mt-hero">
        <span className="mt-kicker">Market today · {dateLabel}</span>
        <h2>{headlineFor(direction)}</h2>
        <p className="mt-lede">{lede.join(' ')}</p>
      </div>

      <div className="mt-index-row">
        {[
          { quote: nifty, label: 'NIFTY 50', market: 'NSE' },
          { quote: sensex, label: 'SENSEX', market: 'BSE' },
          { quote: bankNifty, label: 'BANK NIFTY', market: 'NSE' },
        ].map((item) => (
          <article key={item.label} className="mt-index">
            <span className="mt-index-head">
              <span className={`mt-market is-${item.market.toLowerCase()}`}>{item.market}</span>
              {item.label}
            </span>
            <b className="mono">{item.quote ? fmt(item.quote.price) : '—'}</b>
            <em className={cls('mono', (item.quote?.changePct ?? 0) >= 0 ? 'up' : 'down')}>
              {item.quote ? fmtPct(item.quote.changePct) : 'waiting'}
            </em>
            {item.quote?.dayLow != null && item.quote?.dayHigh != null ? (
              <small>
                Day {fmt(item.quote.dayLow)} – {fmt(item.quote.dayHigh)}
              </small>
            ) : (
              <small>Levels update through the session</small>
            )}
          </article>
        ))}
      </div>

      <div className="mt-tiles">
        <article className="mt-tile">
          <span className="mt-tile-k">Who's buying?</span>
          <div className="mt-flow">
            <span>Foreign investors</span>
            <b className={(fii ?? 0) >= 0 ? 'up' : 'down'}>
              {fii == null ? '—' : `${flowWord(fii)} ${moneyCr(fii)}`}
            </b>
          </div>
          <div className="mt-flow">
            <span>Indian funds</span>
            <b className={(dii ?? 0) >= 0 ? 'up' : 'down'}>
              {dii == null ? '—' : `${flowWord(dii)} ${moneyCr(dii)}`}
            </b>
          </div>
          <small>FII and DII cash, {fiiDay ? new Date(fiiDay.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'latest session'}</small>
        </article>

        <article className="mt-tile">
          <span className="mt-tile-k">Gold &amp; silver</span>
          <div className="mt-flow">
            <span>Gold</span>
            <b className="mono">
              {goldInr != null ? `₹${Math.round(goldInr).toLocaleString('en-IN')}/10g` : '—'}
            </b>
          </div>
          <div className="mt-flow">
            <span>Silver</span>
            <b className="mono">
              {silverInr != null ? `₹${Math.round(silverInr).toLocaleString('en-IN')}/kg` : '—'}
            </b>
          </div>
          <small>
            Global spot, converted at USD/INR · {gold ? fmtPct(gold.changePct) : '—'} gold,{' '}
            {silver ? fmtPct(silver.changePct) : '—'} silver
          </small>
        </article>

        <article className="mt-tile">
          <span className="mt-tile-k">News today</span>
          <b className="mt-mood">{newsMood}</b>
          <div className="mt-news-bar" aria-hidden="true">
            <span
              className="is-pos"
              style={{ width: `${newsCounts.total ? (newsCounts.positive / newsCounts.total) * 100 : 0}%` }}
            />
            <span
              className="is-neu"
              style={{ width: `${newsCounts.total ? (newsCounts.neutral / newsCounts.total) * 100 : 0}%` }}
            />
            <span
              className="is-neg"
              style={{ width: `${newsCounts.total ? (newsCounts.negative / newsCounts.total) * 100 : 0}%` }}
            />
          </div>
          <small>
            {newsCounts.total
              ? `${newsCounts.positive} good · ${newsCounts.negative} bad · ${newsCounts.neutral} neutral of ${newsCounts.total} headlines`
              : 'Headlines arrive with the news feed'}
          </small>
        </article>

        <article className="mt-tile">
          <span className="mt-tile-k">Biggest movers today</span>
          <div className="mt-movers">
            <div>
              {gainers.map((row) => (
                <Link key={row.symbol} className="mt-mover" to={`/stock/${row.symbol}`}>
                  <span>{nameOf(row.symbol)}</span>
                  <b className="up">{fmtPct(row.changePct)}</b>
                </Link>
              ))}
              {!gainers.length && <small>Waiting for the live tape.</small>}
            </div>
            <div>
              {losers.map((row) => (
                <Link key={row.symbol} className="mt-mover" to={`/stock/${row.symbol}`}>
                  <span>{nameOf(row.symbol)}</span>
                  <b className="down">{fmtPct(row.changePct)}</b>
                </Link>
              ))}
              {!losers.length && <small>Waiting for the live tape.</small>}
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
