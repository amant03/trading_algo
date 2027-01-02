import { useEffect, useMemo, useState } from 'react';
import { useLive } from '../ws';
import { fmtPct, cls } from '../format';
import { classifySentiment } from '../lib/sentiment';
import { loadFiiDii, summarizeFlows } from '../lib/fiiDii';
import { formatMarketInsightsSummary, formatQuoteSessionStamp, resolveBreadth } from '../lib/homeMarketSummary';
import LivePrice from './LivePrice';
import type { NewsItem } from '../types';

interface IndexQuote {
  symbol: string;
  price: number;
  changePct: number;
  ts?: number;
}

function toneOfNews(item: NewsItem): string {
  return item.url ? classifySentiment(item.headline) : item.sentiment;
}

function fmtFlowCr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : '-'}₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
}

function IndexRow({ label, quote }: { label: string; quote: IndexQuote | null }) {
  const pct = quote?.changePct ?? 0;
  return (
    <div className="mks-index">
      <span className="mks-index-k">{label}</span>
      <span className="mks-index-v">
        {quote ? (
          <>
            <LivePrice quoteKey={quote.symbol} price={quote.price} className="mono" />
            <small className={cls('mono', pct >= 0 ? 'up' : 'down')}>{fmtPct(pct)}</small>
          </>
        ) : (
          <small className="dim">Waiting for quote</small>
        )}
      </span>
    </div>
  );
}

export default function MarketToday() {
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
        date: summary.latest.date,
        fii: summary.latest.fiiCash,
        dii: summary.latest.diiCash,
      });
    });
    return () => {
      live = false;
    };
  }, []);

  const nifty = indices.NIFTY50 ?? indices.NIFTY ?? (overview?.index && overview.index.price > 0
    ? {
        symbol: 'NIFTY50',
        price: overview.index.price,
        changePct: overview.index.changePct,
        ts: overview.index.timestamp,
      }
    : null);
  const sensex = indices.SENSEX ?? null;
  const bankNifty = indices.BANKNIFTY ?? null;

  const breadth = useMemo(() => resolveBreadth(snapshots, overview?.market), [snapshots, overview]);
  const summaryText = formatMarketInsightsSummary({
    niftyPrice: nifty?.price ?? null,
    niftyChangePct: nifty?.changePct ?? null,
    breadth,
  });

  const sessionTs = indices.NIFTY50?.ts ?? indices.NIFTY?.ts ?? overview?.index?.timestamp ?? null;
  const sessionStamp = formatQuoteSessionStamp(sessionTs);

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
      neutral: Math.max(0, total - positive - negative),
      total,
    };
  }, [news]);

  const sectors = useMemo(
    () => [...(overview?.sectorPerformance ?? [])].sort((a, b) => b.changePct - a.changePct),
    [overview],
  );
  const bestSector = sectors[0] ?? null;
  const worstSector = sectors.length > 1 ? sectors[sectors.length - 1] : null;

  const seg = (n: number) => (breadth.total > 0 ? `${(n / breadth.total) * 100}%` : '0%');

  return (
    <header className="mks insights-brief" aria-label="Market summary">
      <div className="insights-title-row">
        <h1>Market insights</h1>
        {sessionStamp && sessionTs ? (
          <span className="mks-stamp">
            NSE · as of{' '}
            <time className="mono" dateTime={new Date(sessionTs).toISOString()}>
              {sessionStamp} IST
            </time>
          </span>
        ) : null}
      </div>
      <p className="mks-summary">{summaryText}</p>

      <div className="mks-band">
        <div className="mks-band-top">
          <div className="mks-indices" aria-label="Headline indices">
            <IndexRow label="Nifty 50" quote={nifty} />
            <IndexRow label="Sensex" quote={sensex} />
            <IndexRow label="Bank Nifty" quote={bankNifty} />
          </div>

          <div className="mks-breadth">
            <div className="mks-breadth-labels">
              {breadth.total > 0 ? (
                <>
                  <b className="up">
                    <span className="mono">{breadth.advancing}</span> advancing
                  </b>
                  <span className="mks-breadth-sep">·</span>
                  <span className="mks-breadth-flat">
                    <span className="mono">{breadth.unchanged}</span> unchanged
                  </span>
                  <span className="mks-breadth-sep">·</span>
                  <b className="down">
                    <span className="mono">{breadth.declining}</span> declining
                  </b>
                </>
              ) : (
                <span className="dim">Breadth waiting for tracked quotes</span>
              )}
            </div>
            <div
              className="mks-breadth-bar"
              role="img"
              aria-label={
                breadth.total > 0
                  ? `Among ${breadth.total} tracked stocks: ${breadth.advancing} advancing, ${breadth.unchanged} unchanged, ${breadth.declining} declining`
                  : 'Breadth waiting for data'
              }
            >
              <i className="up" style={{ width: seg(breadth.advancing) }} />
              <i className="flat" style={{ width: seg(breadth.unchanged) }} />
              <i className="down" style={{ width: seg(breadth.declining) }} />
            </div>
          </div>
        </div>

        <div className="mks-evidence" aria-label="Market evidence highlights">
          <div className="mks-ev">
            <span className="mks-ev-k">Sector leaders</span>
            {bestSector ? (
              <>
                <span className="mks-ev-main">
                  <span className="mks-ev-name">{bestSector.sector}</span>{' '}
                  <span className={cls('mono', bestSector.changePct >= 0 ? 'up' : 'down')}>
                    {fmtPct(bestSector.changePct)}
                  </span>
                </span>
                {worstSector ? (
                  <span className="mks-ev-sub">
                    Weakest <span className="mks-ev-name">{worstSector.sector}</span>{' '}
                    <span className={cls('mono', worstSector.changePct >= 0 ? 'up' : 'down')}>
                      {fmtPct(worstSector.changePct)}
                    </span>
                  </span>
                ) : null}
              </>
            ) : (
              <span className="mks-ev-sub">Waiting for sector data</span>
            )}
          </div>

          <div className="mks-ev">
            <span className="mks-ev-k">FII / DII cash</span>
            {cashFlow ? (
              <>
                <span className="mks-ev-main mks-ev-flows">
                  <span>
                    <span className="mks-ev-flow-k">FII</span>{' '}
                    <b className={cls('mono', cashFlow.fii == null ? '' : cashFlow.fii >= 0 ? 'up' : 'down')}>
                      {fmtFlowCr(cashFlow.fii)}
                    </b>
                  </span>
                  <span>
                    <span className="mks-ev-flow-k">DII</span>{' '}
                    <b className={cls('mono', cashFlow.dii == null ? '' : cashFlow.dii >= 0 ? 'up' : 'down')}>
                      {fmtFlowCr(cashFlow.dii)}
                    </b>
                  </span>
                </span>
                <span className="mks-ev-sub">
                  Session <time className="mono">{cashFlow.date}</time>
                </span>
              </>
            ) : (
              <span className="mks-ev-sub">Loading latest session</span>
            )}
          </div>

          <div className="mks-ev">
            <span className="mks-ev-k">News</span>
            {newsCounts.total > 0 ? (
              <>
                <span className="mks-ev-main">
                  <span className="mono">{newsCounts.positive}</span> positive ·{' '}
                  <span className="mono">{newsCounts.negative}</span> negative
                </span>
                <span className="mks-ev-sub">
                  <span className="mono">{newsCounts.neutral}</span> neutral of{' '}
                  <span className="mono">{newsCounts.total}</span> headlines
                </span>
              </>
            ) : (
              <span className="mks-ev-sub">Waiting for headlines</span>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
