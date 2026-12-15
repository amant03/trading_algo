import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLive } from '../ws';
import { fmt, fmtPct, fmtSessionStamp, cls } from '../format';
import { classifySentiment } from '../lib/sentiment';
import { marketMood, moodOf, type MoodFactor } from '../lib/marketMood';
import { openAndScrollToId } from '../lib/dashScroll';
import { shortCompanyName } from '../lib/companyName';
import LivePrice from './LivePrice';
import type { Instrument, NewsItem, Snapshot } from '../types';

interface IndexQuote {
  symbol: string;
  price: number;
  changePct: number;
}

function toneOfNews(item: NewsItem): string {
  return item.url ? classifySentiment(item.headline) : item.sentiment;
}

function newsWord(positive: number, negative: number, total: number): string {
  if (!total) return 'waiting for headlines';
  if (positive / total >= 0.45) return 'mostly positive';
  if (negative / total >= 0.45) return 'mostly negative';
  if (positive >= Math.max(2, negative * 2)) return 'slightly positive';
  if (negative >= Math.max(2, positive * 2)) return 'slightly negative';
  return 'mixed';
}

function movePhrase(changePct: number): string {
  if (changePct > 0.01) return `up ${changePct.toFixed(2)}%`;
  if (changePct < -0.01) return `down ${Math.abs(changePct).toFixed(2)}%`;
  return 'flat';
}

function factorTone(factor: MoodFactor): 'up' | 'amber' | 'down' | '' {
  const mood = moodOf(factor.score);
  if (mood === 'positive' || mood === 'leaning-positive') return 'up';
  if (mood === 'mixed') return 'amber';
  if (mood === 'leaning-cautious' || mood === 'cautious') return 'down';
  return '';
}

/** Count-up only for the first reading; live updates afterwards land directly. */
function useMoodScore(score: number | null): number | null {
  const [shown, setShown] = useState<number | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (score == null || !Number.isFinite(score)) {
      started.current = false;
      setShown(null);
      return;
    }
    const target = Math.round(score);
    if (started.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      started.current = true;
      setShown(target);
      return;
    }
    started.current = true;
    const duration = 900;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [score]);
  return shown;
}

const GAUGE_LEN = Math.PI * 48;

function MoodGauge({ score }: { score: number | null }) {
  const shown = useMoodScore(score);
  const pct = shown ?? 0;
  const theta = Math.PI * (1 - pct / 100);
  const needleX = 60 + 38 * Math.cos(theta);
  const needleY = 62 - 38 * Math.sin(theta);
  return (
    <svg className="mks-gauge" viewBox="0 0 120 78" role="img" aria-label={shown == null ? 'Market mood waiting for data' : `Market mood ${shown} out of 100`}>
      <path className="mks-gauge-track" d="M12 62 A48 48 0 0 1 108 62" />
      <path
        className="mks-gauge-arc"
        d="M12 62 A48 48 0 0 1 108 62"
        strokeDasharray={`${GAUGE_LEN}`}
        strokeDashoffset={shown == null ? GAUGE_LEN : GAUGE_LEN * (1 - pct / 100)}
      />
      {shown != null ? <line className="mks-gauge-needle" x1="60" y1="62" x2={needleX} y2={needleY} /> : null}
      <circle className="mks-gauge-hub" cx="60" cy="62" r="4" />
      <text className="mks-gauge-score" x="60" y="52" textAnchor="middle">
        {shown ?? '—'}
      </text>
      <text className="mks-gauge-end" x="12" y="76" textAnchor="middle">Cautious</text>
      <text className="mks-gauge-end" x="108" y="76" textAnchor="middle">Positive</text>
    </svg>
  );
}

function IndexRow({ label, quote, ready }: { label: string; quote: IndexQuote | null; ready: boolean }) {
  const pct = quote?.changePct ?? 0;
  const clamped = Math.max(-2, Math.min(2, pct));
  const fillPct = (Math.abs(clamped) / 2) * 50;
  return (
    <div className="mks-index">
      <span className="mks-index-k">{label}</span>
      <span className="mks-index-v">
        <LivePrice quoteKey={quote?.symbol ?? label} price={quote?.price ?? null} live={ready && quote != null} className="mono" />
        <small className={quote ? (pct >= 0 ? 'up' : 'down') : 'dim'}>{quote ? fmtPct(pct) : 'waiting'}</small>
      </span>
      <span className="mks-index-bar" aria-hidden="true">
        <i
          className={pct >= 0 ? 'up' : 'down'}
          style={
            pct >= 0
              ? { left: '50%', width: ready ? `${fillPct}%` : '0%' }
              : { right: '50%', width: ready ? `${fillPct}%` : '0%' }
          }
        />
      </span>
    </div>
  );
}

export default function MarketToday({ bothCount }: { bothCount: number | null }) {
  const overview = useLive((state) => state.overview);
  const snapshots = useLive((state) => state.snapshots);
  const news = useLive((state) => state.news);
  const instruments = useLive((state) => state.instruments);
  const [indices, setIndices] = useState<Record<string, IndexQuote>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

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

  const nifty = indices.NIFTY50 ?? indices.NIFTY ?? (overview?.index
    ? {
        symbol: 'NIFTY50',
        price: overview.index.price,
        changePct: overview.index.changePct,
      }
    : null);
  const sensex = indices.SENSEX ?? null;
  const bankNifty = indices.BANKNIFTY ?? null;

  const list = useMemo(() => Object.values(snapshots).filter(Boolean) as Snapshot[], [snapshots]);
  const overviewBreadth = (overview?.market.advancers ?? 0) + (overview?.market.decliners ?? 0);
  const adv = overviewBreadth > 0 ? overview!.market.advancers : list.filter((s) => s.changePct > 0).length;
  const dec = overviewBreadth > 0 ? overview!.market.decliners : list.filter((s) => s.changePct < 0).length;
  const flat = overviewBreadth > 0 ? overview!.market.unchanged ?? 0 : Math.max(0, list.length - adv - dec);
  const directional = adv + dec;
  const breadthTotal = adv + dec + flat;

  const newsCounts = useMemo(() => {
    let positive = 0;
    let negative = 0;
    for (const item of news) {
      const tone = String(toneOfNews(item)).toLowerCase();
      if (tone === 'bullish') positive += 1;
      else if (tone === 'bearish') negative += 1;
    }
    const total = news.length;
    return {
      positive,
      negative,
      neutral: total - positive - negative,
      total,
    };
  }, [news]);

  const mood = useMemo(
    () =>
      marketMood({
        indexChangePct: nifty?.changePct ?? null,
        advancers: adv,
        decliners: dec,
        newsPositive: newsCounts.positive,
        newsNegative: newsCounts.negative,
        newsNeutral: newsCounts.neutral,
      }),
    [nifty?.changePct, adv, dec, newsCounts],
  );

  const gainers = useMemo(() => {
    const source = list.length ? list : overview?.gainers ?? [];
    return [...source]
      .filter((row) => row.changePct > 0)
      .sort((a, b) => b.changePct - a.changePct)
      .slice(0, 3);
  }, [list, overview]);

  const losers = useMemo(() => {
    const source = list.length ? list : overview?.losers ?? [];
    return [...source]
      .filter((row) => row.changePct < 0)
      .sort((a, b) => a.changePct - b.changePct)
      .slice(0, 3);
  }, [list, overview]);

  // The five most major headlines: high impact first, then directional tone,
  // keeping feed order inside each tier.
  const topNews = useMemo(() => {
    const rank = (item: NewsItem): number => {
      const imp = String(item.impact ?? '').toUpperCase();
      const tone = String(toneOfNews(item)).toLowerCase();
      const directional = tone === 'bullish' || tone === 'bearish' ? 0 : 1;
      return (imp === 'HIGH' ? 0 : imp === 'MEDIUM' ? 1 : 2) * 10 + directional;
    };
    return news
      .map((item, index) => ({ item, index }))
      .sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index)
      .slice(0, 5)
      .map((entry) => entry.item);
  }, [news]);

  const sectors = useMemo(
    () => [...(overview?.sectorPerformance ?? [])].sort((a, b) => b.changePct - a.changePct),
    [overview],
  );

  const nameOf = (symbol: string) => {
    const instrument = instruments.find((item: Instrument) => item.symbol === symbol);
    return instrument?.name ? shortCompanyName(instrument.name) : symbol;
  };

  const newsTone = newsWord(newsCounts.positive, newsCounts.negative, newsCounts.total);
  const lede: string[] = [];
  if (nifty) {
    lede.push(`Nifty 50 is ${movePhrase(nifty.changePct)} at ${fmt(nifty.price)}`);
  }
  if (directional > 0) {
    lede.push(`${adv} of ${directional} tracked stocks are up`);
  }
  if (newsCounts.total > 0) {
    lede.push(`news is ${newsTone}`);
  }
  const ledeText = lede.join(' · ');
  const ledeSentence = ledeText
    ? `${ledeText.charAt(0).toUpperCase()}${ledeText.slice(1)}.`
    : 'Waiting for the latest market data.';

  const dateLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
  const indexStamp = overview?.index.timestamp ? fmtSessionStamp(overview.index.timestamp) : null;
  const advPct = breadthTotal > 0 ? Math.round((adv / breadthTotal) * 100) : null;
  const maxGain = gainers.length ? Math.max(...gainers.map((row) => row.changePct)) : 0;
  const maxLoss = losers.length ? Math.max(...losers.map((row) => Math.abs(row.changePct))) : 0;
  const seg = (n: number) => (breadthTotal > 0 && ready ? `${(n / breadthTotal) * 100}%` : '0%');

  return (
    <section className={cls('mks', `mks--${mood.mood}`)} aria-labelledby="mks-title">
      <div className="mks-grid">
        <div className="mks-gauge-col">
          <MoodGauge score={mood.score} />
          <div className="mks-mood-word">{mood.label}</div>
          <div className="mks-mood-of">mood score</div>
          <div className="mks-topnews">
            <span className="mks-sub-label">Top news</span>
            {topNews.map((item, index) => (
              <div className="mks-news-item" key={`${item.id}-${index}`}>
                {item.url ? (
                  <a href={item.url} target="_blank" rel="noreferrer">
                    {item.headline}
                  </a>
                ) : (
                  <span>{item.headline}</span>
                )}
                <small>
                  {item.source}
                  {item.publishedAt ? ` · ${fmtSessionStamp(item.publishedAt)}` : ''}
                </small>
              </div>
            ))}
            {!topNews.length && <span className="dim mks-empty">No headlines yet.</span>}
          </div>
        </div>

        <div className="mks-main">
          <div className="mks-head">
            <div className="mks-head-copy">
              <h2 id="mks-title">{mood.headline}</h2>
              <p className="mks-lede">{ledeSentence}</p>
              <p className="mks-stamp">
                Market today · {dateLabel}
                {indexStamp ? ` · as of ${indexStamp} IST` : ''}
              </p>
            </div>
            <div className="mks-indices">
              <IndexRow label="Nifty 50" quote={nifty} ready={ready} />
              <IndexRow label="Sensex" quote={sensex} ready={ready} />
              <IndexRow label="Bank Nifty" quote={bankNifty} ready={ready} />
            </div>
          </div>

          <div className="mks-breadth">
            <div className="mks-breadth-labels">
              <span>
                <b className="up">{directional > 0 ? `${adv} advancing` : '— advancing'}</b>
                {breadthTotal > 0 ? <span className="dim"> · {flat} flat · </span> : null}
                <b className="down">{directional > 0 ? `${dec} declining` : '— declining'}</b>
              </span>
              <span className="mks-breadth-pct mono">{advPct == null ? '—' : `${advPct}% up`}</span>
            </div>
            <div
              className="mks-breadth-bar"
              role="img"
              aria-label={directional > 0 ? `${adv} stocks advancing, ${flat} flat, ${dec} declining` : 'Breadth waiting for data'}
            >
              <i className="up" style={{ width: seg(adv) }} />
              <i className="flat" style={{ width: seg(flat) }} />
              <i className="down" style={{ width: seg(dec) }} />
            </div>
          </div>

          <div className="mks-movers">
            <div className="mks-movers-col">
              <div className="mks-sub-head">
                <span>Top gainers</span>
                <button type="button" className="mks-more" onClick={() => openAndScrollToId('movers')}>
                  See all movers
                </button>
              </div>
              {gainers.map((row) => (
                <Link key={row.symbol} className="mks-mover" to={`/stock/${row.symbol}`}>
                  <span className="mks-mover-id">
                    <b>{row.symbol}</b>
                    <small>{nameOf(row.symbol)}</small>
                  </span>
                  <span className="mks-mover-bar" aria-hidden="true">
                    <i className="up" style={{ width: ready && maxGain ? `${(row.changePct / maxGain) * 100}%` : '0%' }} />
                  </span>
                  <span className="mono up">{fmtPct(row.changePct)}</span>
                </Link>
              ))}
              {!gainers.length && <span className="dim mks-empty">No names are up right now.</span>}
            </div>
            <div className="mks-movers-col">
              <div className="mks-sub-head">
                <span>Top losers</span>
                <Link className="mks-more" to="/technical-charts">Chart patterns</Link>
              </div>
              {losers.map((row) => (
                <Link key={row.symbol} className="mks-mover" to={`/stock/${row.symbol}`}>
                  <span className="mks-mover-id">
                    <b>{row.symbol}</b>
                    <small>{nameOf(row.symbol)}</small>
                  </span>
                  <span className="mks-mover-bar mks-mover-bar--loss" aria-hidden="true">
                    <i className="down" style={{ width: ready && maxLoss ? `${(Math.abs(row.changePct) / maxLoss) * 100}%` : '0%' }} />
                  </span>
                  <span className="mono down">{fmtPct(row.changePct)}</span>
                </Link>
              ))}
              {!losers.length && <span className="dim mks-empty">No names are down right now.</span>}
            </div>
          </div>

          {sectors.length ? (
            <div className="mks-sectors">
              <div className="mks-sector-col">
                <span className="mks-sub-label">Trending today</span>
                {sectors.slice(0, 3).map((sector) => (
                  <div className="mks-sector-row" key={sector.sector}>
                    <b title={sector.sector}>{sector.sector}</b>
                    <span className={cls('mono', sector.changePct >= 0 ? 'up' : 'down')}>{fmtPct(sector.changePct)}</span>
                  </div>
                ))}
              </div>
              <div className="mks-sector-col">
                <span className="mks-sub-label">Lagging today</span>
                {[...sectors].slice(-3).reverse().map((sector) => (
                  <div className="mks-sector-row" key={sector.sector}>
                    <b title={sector.sector}>{sector.sector}</b>
                    <span className={cls('mono', sector.changePct >= 0 ? 'up' : 'down')}>{fmtPct(sector.changePct)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mks-foot">
            <span>
              <b className="mono">{bothCount == null ? '—' : bothCount}</b>{' '}
              {bothCount === 1 ? 'name scores well on chart and business' : 'names score well on chart and business'}
            </span>
            <span className="mks-foot-dot" aria-hidden="true">·</span>
            <span>
              News: {newsCounts.positive} good · {newsCounts.negative} bad · {newsCounts.neutral} neutral
            </span>
          </div>

          <div className="mks-more-body">
            <span className="mks-more-title">How this read is built</span>
            <p>
              Price action and breadth carry most of the weight; news tone is a smaller check. Missing inputs
              are dropped and the remaining weights re-normalised. News tone is a keyword read of the headline
              feed, not a language model. A read of the latest session, not a forecast or investment advice.
            </p>
            <div className="mks-factors">
              {mood.factors.map((factor) => (
                <div className="mks-factor" key={factor.key}>
                  <span className="mks-factor-copy">
                    <b>{factor.label}</b>
                    <small>{factor.detail}</small>
                  </span>
                  <span className="mks-factor-track" aria-hidden="true">
                    <i className={factorTone(factor)} style={{ width: `${factor.score == null ? 0 : factor.score}%` }} />
                  </span>
                  <span className="mks-factor-value mono">{factor.score == null ? '—' : Math.round(factor.score)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
