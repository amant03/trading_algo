import { useEffect, useMemo, useRef, useState } from 'react';
import { useLive } from '../ws';
import { fmt, fmtPct, fmtSessionStamp, cls } from '../format';
import { classifySentiment } from '../lib/sentiment';
import { marketMood } from '../lib/marketMood';
import { openAndScrollToId } from '../lib/dashScroll';
import { loadFiiDii, summarizeFlows } from '../lib/fiiDii';
import LivePrice from './LivePrice';
import type { NewsItem, Snapshot } from '../types';

interface IndexQuote {
  symbol: string;
  price: number;
  changePct: number;
}

export interface MarketTodayProps {
  bothCount: number | null;
  topPick?: { symbol: string; combined: number } | null;
  signalCount?: number | null;
  latestSignal?: { symbol: string; direction: 'BUY' | 'SELL' } | null;
  onJump?: (id: string) => void;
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

function fmtFlowCr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : '−'}₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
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

const GAUGE_R = 54;
const GAUGE_CX = 80;
const GAUGE_CY = 72;
const GAUGE_LEN = Math.PI * GAUGE_R;
const GAUGE_ARC = `M${GAUGE_CX - GAUGE_R} ${GAUGE_CY} A${GAUGE_R} ${GAUGE_R} 0 0 1 ${GAUGE_CX + GAUGE_R} ${GAUGE_CY}`;

/**
 * The score lives in HTML below the dial, never inside the needle sweep, so
 * the text and needle cannot collide at any value.
 */
function MoodGauge({ shown }: { shown: number | null }) {
  const pct = shown ?? 0;
  const theta = Math.PI * (1 - pct / 100);
  const needleR = 42;
  const needleX = GAUGE_CX + needleR * Math.cos(theta);
  const needleY = GAUGE_CY - needleR * Math.sin(theta);
  return (
    <div className="mks-gauge-wrap">
      <svg
        className="mks-gauge"
        viewBox="0 0 160 82"
        role="img"
        aria-label={shown == null ? 'Market mood waiting for data' : `Market mood ${shown} out of 100`}
      >
        <path className="mks-gauge-track" d={GAUGE_ARC} />
        <path
          className="mks-gauge-arc"
          d={GAUGE_ARC}
          strokeDasharray={`${GAUGE_LEN}`}
          strokeDashoffset={shown == null ? GAUGE_LEN : GAUGE_LEN * (1 - pct / 100)}
        />
        {shown != null ? (
          <line className="mks-gauge-needle" x1={GAUGE_CX} y1={GAUGE_CY} x2={needleX} y2={needleY} />
        ) : null}
        <circle className="mks-gauge-hub" cx={GAUGE_CX} cy={GAUGE_CY} r="4" />
      </svg>
      <div className="mks-gauge-ends" aria-hidden="true">
        <span>Cautious</span>
        <span>Positive</span>
      </div>
    </div>
  );
}

function IndexRow({ label, quote }: { label: string; quote: IndexQuote | null }) {
  const pct = quote?.changePct ?? 0;
  return (
    <div className="mks-index">
      <span className="mks-index-k">{label}</span>
      <span className="mks-index-v">
        <LivePrice quoteKey={quote?.symbol ?? label} price={quote?.price ?? null} live={quote != null} className="mono" />
        <small className={quote ? (pct >= 0 ? 'up' : 'down') : 'dim'}>{quote ? fmtPct(pct) : 'waiting'}</small>
      </span>
    </div>
  );
}

export default function MarketToday({ bothCount, topPick, signalCount, latestSignal, onJump }: MarketTodayProps) {
  const jump = onJump ?? openAndScrollToId;
  const overview = useLive((state) => state.overview);
  const snapshots = useLive((state) => state.snapshots);
  const news = useLive((state) => state.news);
  const [indices, setIndices] = useState<Record<string, IndexQuote>>({});
  const [cashFlow, setCashFlow] = useState<{ date: string; fii: number | null; dii: number | null } | null>(null);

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
    loadFiiDii().then((file) => {
      if (!live || !file) return;
      const summary = summarizeFlows(file);
      if (!summary.latest) return;
      setCashFlow({
        date: summary.latest.fDate || summary.latest.date,
        fii: summary.latest.fiiCash,
        dii: summary.latest.diiCash,
      });
    });
    return () => {
      live = false;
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
  const shownScore = useMoodScore(mood.score);

  const topGainer = useMemo(() => {
    const source = list.length ? list : overview?.gainers ?? [];
    return (
      [...source]
        .filter((row) => row.changePct > 0)
        .sort((a, b) => b.changePct - a.changePct)[0] ?? null
    );
  }, [list, overview]);

  const topLoser = useMemo(() => {
    const source = list.length ? list : overview?.losers ?? [];
    return (
      [...source]
        .filter((row) => row.changePct < 0)
        .sort((a, b) => a.changePct - b.changePct)[0] ?? null
    );
  }, [list, overview]);

  const sectors = useMemo(
    () => [...(overview?.sectorPerformance ?? [])].sort((a, b) => b.changePct - a.changePct),
    [overview],
  );
  const bestSector = sectors[0] ?? null;
  const worstSector = sectors.length ? sectors[sectors.length - 1] : null;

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
  const seg = (n: number) => (breadthTotal > 0 ? `${(n / breadthTotal) * 100}%` : '0%');

  return (
    <section className={cls('mks', `mks--${mood.mood}`)} aria-labelledby="mks-title">
      <div className="mks-grid">
        <div className="mks-gauge-col">
          <MoodGauge shown={shownScore} />
          <div className="mks-mood-word">{mood.label}</div>
          <div className="mks-mood-of">
            <b>{shownScore ?? '—'}</b>
            <span>/100 mood score</span>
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
              <IndexRow label="Nifty 50" quote={nifty} />
              <IndexRow label="Sensex" quote={sensex} />
              <IndexRow label="Bank Nifty" quote={bankNifty} />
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

          <div className="mks-brief" aria-label="Today's market brief">
            <button type="button" className="mks-brief-item" onClick={() => jump('movers')}>
              <span className="mks-brief-k">Movers</span>
              {topGainer ? (
                <b className="mks-brief-main mono up">
                  {topGainer.symbol} {fmtPct(topGainer.changePct)}
                </b>
              ) : (
                <b className="mks-brief-main dim">Waiting for quotes</b>
              )}
              {topLoser ? (
                <small className="mks-brief-sub mono down">
                  {topLoser.symbol} {fmtPct(topLoser.changePct)}
                </small>
              ) : null}
            </button>

            <button type="button" className="mks-brief-item" onClick={() => jump('movers')}>
              <span className="mks-brief-k">Sectors</span>
              {bestSector ? (
                <b className={cls('mks-brief-main', bestSector.changePct >= 0 ? 'up' : 'down')}>
                  {bestSector.sector} <span className="mono">{fmtPct(bestSector.changePct)}</span>
                </b>
              ) : (
                <b className="mks-brief-main dim">Waiting for sectors</b>
              )}
              {worstSector ? (
                <small className={cls('mks-brief-sub', worstSector.changePct >= 0 ? 'up' : 'down')}>
                  {worstSector.sector} <span className="mono">{fmtPct(worstSector.changePct)}</span>
                </small>
              ) : null}
            </button>

            <button type="button" className="mks-brief-item" onClick={() => jump('flows')}>
              <span className="mks-brief-k">Big money</span>
              {cashFlow ? (
                <>
                  <span className="mks-brief-pair">
                    <b className={cls('mono', cashFlow.fii == null ? 'dim' : cashFlow.fii >= 0 ? 'up' : 'down')}>
                      FII {fmtFlowCr(cashFlow.fii)}
                    </b>
                    <b className={cls('mono', cashFlow.dii == null ? 'dim' : cashFlow.dii >= 0 ? 'up' : 'down')}>
                      DII {fmtFlowCr(cashFlow.dii)}
                    </b>
                  </span>
                  <small className="mks-brief-sub">Cash market · {cashFlow.date}</small>
                </>
              ) : (
                <b className="mks-brief-main dim">Loading latest session</b>
              )}
            </button>

            <button type="button" className="mks-brief-item" onClick={() => jump('insights')}>
              <span className="mks-brief-k">Top ideas</span>
              {topPick ? (
                <b className="mks-brief-main mono">
                  <span className="up">{topPick.symbol}</span> {topPick.combined}
                </b>
              ) : (
                <b className="mks-brief-main dim">Screen loading</b>
              )}
              <small className="mks-brief-sub">
                {bothCount == null
                  ? 'Loading chart and business scores'
                  : `${bothCount} name${bothCount === 1 ? '' : 's'} score well on chart and business`}
              </small>
            </button>

            <button type="button" className="mks-brief-item" onClick={() => jump('news')}>
              <span className="mks-brief-k">News</span>
              <b className="mks-brief-main mono">
                <span className="up">{newsCounts.positive} good</span> · <span className="down">{newsCounts.negative} bad</span>
              </b>
              <small className="mks-brief-sub">
                {newsTone} · {newsCounts.neutral} neutral · {newsCounts.total} headlines
              </small>
            </button>

            <button type="button" className="mks-brief-item" onClick={() => jump('signals')}>
              <span className="mks-brief-k">Signals</span>
              {latestSignal ? (
                <b className="mks-brief-main mono">
                  {latestSignal.symbol}{' '}
                  <span className={latestSignal.direction === 'BUY' ? 'up' : 'down'}>
                    {latestSignal.direction === 'BUY' ? 'Buy' : 'Sell'}
                  </span>
                </b>
              ) : (
                <b className="mks-brief-main dim">Waiting for signals</b>
              )}
              <small className="mks-brief-sub">
                {signalCount == null ? 'Latest strategy signals' : `${signalCount} recent signal${signalCount === 1 ? '' : 's'}`}
              </small>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
