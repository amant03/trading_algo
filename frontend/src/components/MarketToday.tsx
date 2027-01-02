import { useEffect, useMemo, useState } from 'react';
import { useLive } from '../ws';
import { fmtPct, cls } from '../format';
import { formatMarketInsightsSummary, formatQuoteSessionStamp, resolveBreadth } from '../lib/homeMarketSummary';
import LivePrice from './LivePrice';

interface IndexQuote {
  symbol: string;
  price: number;
  changePct: number;
  ts?: number;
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

/** Market pulse only: indices, breadth and one-line summary. Sector leaders,
 *  flows and news live in their own sections below so the top is not repeated. */
export default function MarketToday() {
  const overview = useLive((state) => state.overview);
  const snapshots = useLive((state) => state.snapshots);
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
  const seg = (n: number) => (breadth.total > 0 ? `${(n / breadth.total) * 100}%` : '0%');

  return (
    <header className="mks insights-brief" aria-label="Market summary">
      <div className="insights-top-row">
        <div className="insights-title-copy">
          <h1>Market insights</h1>
          <p className="mks-summary">{summaryText}</p>
        </div>
        {sessionStamp && sessionTs ? (
          <span className="mks-stamp">
            NSE · as of{' '}
            <time className="mono" dateTime={new Date(sessionTs).toISOString()}>
              {sessionStamp} IST
            </time>
          </span>
        ) : null}
      </div>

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
      </div>
    </header>
  );
}
