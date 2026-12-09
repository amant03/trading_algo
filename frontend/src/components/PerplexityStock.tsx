import { useEffect, useMemo, useState } from 'react';
import { fetchWithTimeout } from '../api';
import { fmtSessionStamp } from '../format';
import StockStory from './StockStory';
import type { HistoryRow, NewsArticle, StockAnalysis } from '../types';
import './PerplexityStock.css';

interface Notable {
  date: string;
  price: number | null;
  changePct: number | null;
  text: string;
  sources: number;
}

interface KeyIssues {
  symbol: string;
  ipoDate: string;
  ceo: string;
  employees: string;
  sector: string;
  industry: string;
  country: string;
  exchange: string;
  description: string;
}

interface PerplexityStockFile {
  symbol: string;
  ticker: string;
  title: string;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  confidence: string;
  notable: Notable[];
  keyIssues: KeyIssues | null;
  note: string;
}

const BASES = [
  'https://raw.githubusercontent.com/amant03/trading_algo/perplexity-data/frontend/public/perplexity',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@perplexity-data/frontend/public/perplexity',
  '/perplexity',
];

const cache = new Map<string, { at: number; data: PerplexityStockFile | null }>();
const TTL = 10 * 60_000;

function money(n: number | null): string {
  return n == null ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function pctClass(n: number | null): string {
  if (n == null) return '';
  return n > 0.005 ? 'up' : n < -0.005 ? 'down' : '';
}

function pctText(n: number | null): string {
  if (n == null) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

export default function PerplexityStock({
  symbol,
  rows,
  headlines,
  analysis,
}: {
  symbol: string;
  rows: HistoryRow[];
  headlines: NewsArticle[];
  analysis?: StockAnalysis;
}) {
  const [data, setData] = useState<PerplexityStockFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [showFullDescription, setShowFullDescription] = useState(false);
  const upper = symbol.toUpperCase();

  useEffect(() => {
    let alive = true;
    setData(null);
    setLoading(true);
    setShowAll(false);
    setShowFullDescription(false);
    const hit = cache.get(upper);
    if (hit && Date.now() - hit.at < TTL) {
      setData(hit.data);
      setLoading(false);
      return;
    }
    const stamp = Date.now();
    void Promise.all(
      BASES.map(async (base) => {
        try {
          const res = await fetchWithTimeout(
            `${base}/${encodeURIComponent(upper)}.json?t=${stamp}`,
            { cache: 'no-store' },
            10_000,
          );
          if (!res.ok) return null;
          const ct = res.headers.get('content-type') ?? '';
          if (ct.includes('text/html')) return null;
          const json = (await res.json()) as PerplexityStockFile;
          if (!json || json.symbol !== upper) return null;
          return json;
        } catch {
          return null;
        }
      }),
    ).then((results) => {
      if (!alive) return;
      const best = results
        .filter((r): r is PerplexityStockFile => Boolean(r))
        .sort((a, b) => (Date.parse(b.fetchedAt) || 0) - (Date.parse(a.fetchedAt) || 0))[0] ?? null;
      cache.set(upper, { at: Date.now(), data: best });
      setData(best);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [upper]);

  const notable = useMemo(() => {
    if (!data?.notable?.length) return [];
    return showAll ? data.notable : data.notable.slice(0, 5);
  }, [data, showAll]);

  if (loading) {
    return (
      <div className="panel perp-stock-card">
        <div className="perp-loading">Loading Perplexity Finance sections…</div>
      </div>
    );
  }

  if (!data) {
    // Perplexity coverage grows in a daily rotating batch. Until this symbol
    // has a file, the same two sections are derived from NSE candles, the
    // model's risk screens, BSE concalls and recent headlines.
    return <StockStory symbol={symbol} rows={rows} headlines={headlines} analysis={analysis} />;
  }

  const k = data.keyIssues;
  const desc = k?.description ?? '';
  const descShort = desc.length > 340 && !showFullDescription ? `${desc.slice(0, 340).trim()}…` : desc;

  return (
    <div className="perp-stock">
      <section className="panel perp-card perp-notable">
        <header className="perp-head">
          <div>
            <span className="section-kicker">Perplexity Finance · AI summary</span>
            <h3>Notable Price Movement</h3>
          </div>
          <div className="perp-meta">
            <span>Fetched {fmtSessionStamp(data.fetchedAt)}</span>
            <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer">
              Source ↗
            </a>
          </div>
        </header>

        {notable.length ? (
          <div className="perp-timeline">
            {notable.map((item, i) => (
              <details className="perp-move" key={`${item.date}-${i}`} open={i === 0}>
                <summary>
                  <span className="perp-date mono">{item.date}</span>
                  <span className="perp-price mono">{money(item.price)}</span>
                  <span className={`perp-pct mono ${pctClass(item.changePct)}`}>{pctText(item.changePct)}</span>
                  <span className="perp-why">{item.text.slice(0, 120)}{item.text.length > 120 ? '…' : ''}</span>
                </summary>
                <p>{item.text}</p>
                {item.sources > 0 && <small className="muted">{item.sources} sources on Perplexity</small>}
              </details>
            ))}
          </div>
        ) : (
          <div className="empty">No movement notes published for this stock yet.</div>
        )}

        {data.notable.length > 5 && (
          <button type="button" className="btn slim perp-more" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show latest 5' : `Show all ${data.notable.length} movements`}
          </button>
        )}
        <p className="perp-note">
          {data.note} Prices here are Perplexity’s quoted close; the live NSE/BSE price above is the authority.
        </p>
      </section>

      <section className="panel perp-card perp-key">
        <header className="perp-head">
          <div>
            <span className="section-kicker">Perplexity Finance</span>
            <h3>Key Issues</h3>
          </div>
          <span className={`perp-confidence ${data.confidence}`}>{data.confidence} confidence</span>
        </header>
        {k ? (
          <>
            <dl className="perp-facts">
              <div><dt>Symbol</dt><dd>{k.symbol || upper}</dd></div>
              <div><dt>IPO Date</dt><dd>{k.ipoDate || '—'}</dd></div>
              <div><dt>CEO</dt><dd>{k.ceo || '—'}</dd></div>
              <div><dt>Employees</dt><dd>{k.employees || '—'}</dd></div>
              <div><dt>Sector</dt><dd>{k.sector || '—'}</dd></div>
              <div><dt>Industry</dt><dd>{k.industry || '—'}</dd></div>
              <div><dt>Country</dt><dd>{k.country || '—'}</dd></div>
              <div><dt>Exchange</dt><dd>{k.exchange || '—'}</dd></div>
            </dl>
            {desc && (
              <div className="perp-description">
                <p>{descShort}</p>
                {desc.length > 340 && (
                  <button
                    type="button"
                    className="perp-read-more"
                    onClick={() => setShowFullDescription((v) => !v)}
                  >
                    {showFullDescription ? 'Show less' : 'Read more'}
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="empty">No Key Issues data published for this stock yet.</div>
        )}
        <a className="perp-source-link" href={data.sourceUrl} target="_blank" rel="noopener noreferrer">
          Open {data.ticker} on Perplexity Finance ↗
        </a>
      </section>
    </div>
  );
}
