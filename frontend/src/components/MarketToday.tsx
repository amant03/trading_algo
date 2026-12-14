import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLive } from '../ws';
import { fmt, fmtPct, fmtSessionStamp, cls } from '../format';
import { classifySentiment } from '../lib/sentiment';
import { marketMood, moodOf, type MoodFactor } from '../lib/marketMood';
import { openAndScrollToId } from '../lib/dashScroll';
import { shortCompanyName } from '../lib/companyName';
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

export default function MarketToday({ bothCount }: { bothCount: number | null }) {
  const overview = useLive((state) => state.overview);
  const snapshots = useLive((state) => state.snapshots);
  const news = useLive((state) => state.news);
  const instruments = useLive((state) => state.instruments);
  const [indices, setIndices] = useState<Record<string, IndexQuote>>({});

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
  const directional = adv + dec;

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

  const performers = useMemo(() => {
    const source = list.length ? list : overview?.gainers ?? [];
    return [...source]
      .filter((row) => row.changePct > 0)
      .sort((a, b) => b.changePct - a.changePct)
      .slice(0, 4);
  }, [list, overview]);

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

  return (
    <section className="market-today" aria-labelledby="market-today-title">
      <div className="mt-top">
        <div className="mt-hero">
          <span className="mt-kicker">Market today · {dateLabel}</span>
          <div className="mt-verdict-row">
            <span className={cls('mt-mood', mood.mood)}>{mood.label}</span>
            <h2 id="market-today-title">{mood.headline}</h2>
          </div>
          <p className="mt-lede">{ledeSentence}</p>
          <p className="mt-disclaimer">
            A read of the latest session, not a forecast. Model read, not investment advice.
          </p>
        </div>

        <div className="mt-glance">
        <div className="mt-glance-item">
          <span className="mt-glance-k">Nifty 50</span>
          <b className="mono">{nifty ? fmt(nifty.price) : '—'}</b>
          <small className={nifty ? (nifty.changePct >= 0 ? 'up' : 'down') : 'dim'}>
            {nifty ? fmtPct(nifty.changePct) : 'waiting for quote'}
          </small>
        </div>
        <div className="mt-glance-item">
          <span className="mt-glance-k">Breadth</span>
          <b className="mono">{directional > 0 ? `${Math.round((adv / directional) * 100)}%` : '—'}</b>
          <small>{directional > 0 ? `${adv} up · ${dec} down` : 'waiting for the tape'}</small>
        </div>
        <div className="mt-glance-item">
          <span className="mt-glance-k">Strong on both</span>
          <b className="mono">{bothCount == null ? '—' : bothCount}</b>
          <small>
            {bothCount == null
              ? 'screen loading'
              : bothCount === 1
                ? 'name scores well on chart and business'
                : 'names score well on chart and business'}
          </small>
        </div>
        </div>
      </div>

      <div className="mt-performers">
        <div className="mt-performers-head">
          <span className="mt-section-k">Top performers today</span>
          <span className="mt-performers-links">
            <button
              type="button"
              className="mt-more-link"
              onClick={() => openAndScrollToId('movers')}
            >
              See all movers →
            </button>
            <Link className="mt-more-link" to="/technical-charts">Chart patterns →</Link>
          </span>
        </div>
        <div className="mt-performer-list">
          {performers.map((row) => (
            <Link key={row.symbol} className="mt-performer" to={`/stock/${row.symbol}`}>
              <span className="mt-performer-id">
                <b>{nameOf(row.symbol)}</b>
                <small>{row.symbol}</small>
              </span>
              <span className={cls('mono mt-performer-chg', row.changePct >= 0 ? 'up' : 'down')}>
                {fmtPct(row.changePct)}
              </span>
            </Link>
          ))}
          {!performers.length && (
            <span className="dim mt-performer-empty">
              {list.length || overview?.gainers?.length
                ? 'No names are up in the live tape right now.'
                : 'Waiting for the live tape.'}
            </span>
          )}
        </div>
      </div>

      <details className="disclosure mt-more" data-ux-disclosure data-tier="2" open>
        <summary>How this read is built</summary>
        <div className="mt-more-body">
          <p>
            Price action and breadth carry most of the weight; news tone is a smaller check. Missing inputs are
            dropped and the remaining weights re-normalised.
          </p>
          <div className="mt-factors">
            {mood.factors.map((factor) => (
              <div className="mt-factor" key={factor.key}>
                <span className="mt-factor-copy">
                  <b>{factor.label}</b>
                  <small>{factor.detail}</small>
                </span>
                <span className="mt-factor-track" aria-hidden="true">
                  <i
                    className={factorTone(factor)}
                    style={{ width: `${factor.score == null ? 0 : factor.score}%` }}
                  />
                </span>
                <span className="mt-factor-value mono">{factor.score == null ? '—' : Math.round(factor.score)}</span>
                <span className="mt-factor-weight">
                  {factor.score == null || mood.weightUsed === 0
                    ? '—'
                    : `${Math.round((factor.weight / mood.weightUsed) * 100)}%`}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-thresholds">
            Mood score {mood.score == null ? '—' : `${Math.round(mood.score)}/100`} · 65+ positive · 56–64 leaning
            positive · 44–55 mixed · 36–43 leaning cautious · below 36 cautious.
          </p>
          <p className="mt-index-detail">
            Index levels: Nifty 50 {nifty ? `${fmt(nifty.price)} (${fmtPct(nifty.changePct)})` : 'waiting'} ·
            Sensex {sensex ? `${fmt(sensex.price)} (${fmtPct(sensex.changePct)})` : 'waiting'} ·
            Bank Nifty {bankNifty ? `${fmt(bankNifty.price)} (${fmtPct(bankNifty.changePct)})` : 'waiting'}
            {indexStamp ? ` · as of ${indexStamp} IST` : ''}.
          </p>
          <p className="dim">
            News tone is a keyword read of the headline feed, not a language model.
          </p>
        </div>
      </details>
    </section>
  );
}
