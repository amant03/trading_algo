import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AdvChart, { ADV_RANGES, type AdvRangeId } from '../components/charts/AdvChart';
import CompanyNewsCard from '../components/CompanyNewsCard';
import FundamentalCharts from '../components/FundamentalCharts';
import RatingGauge from '../components/RatingGauge';
import { get } from '../api';
import { computeTech } from '../ai';
import LivePrice from '../components/LivePrice';
import { fmt, fmtPct, fmtSessionStamp } from '../format';
import { assetClassLabel, curatedAsset } from '../lib/globalAssets';
import { loadGlobalAsset, type GlobalAssetSnapshot } from '../lib/globalAsset';
import { technicalRating } from '../lib/ratings';
import { usePageMeta } from '../seo';
import type { HistoryRow, NewsArticle } from '../types';

function currencySymbol(currency: string | null | undefined): string {
  if (currency === 'INR') return 'Rs ';
  if (currency === 'USD') return '$';
  if (currency === 'EUR') return '';
  if (currency === 'GBP') return '£';
  if (currency === 'JPY') return '¥';
  return '';
}

function chartMarket(data: GlobalAssetSnapshot | null): string {
  if (!data) return 'Market';
  if (data.className === 'crypto') return 'Crypto';
  if (data.className === 'forex') return 'FX';
  if (data.className === 'bullion') return data.exchange || 'Bullion';
  return data.exchange || assetClassLabel(data.className);
}

export default function Asset() {
  const params = useParams<{ symbol: string }>();
  const raw = params.symbol ?? '';
  const symbol = useMemo(() => {
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }, [raw]);

  const [data, setData] = useState<GlobalAssetSnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [range, setRange] = useState<AdvRangeId>('1y');
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [chartLoading, setChartLoading] = useState(true);
  const pageName = curatedAsset(symbol)?.name || data?.name || symbol;

  usePageMeta({
    title: `${pageName} price, chart, technicals & news | TradeAlgo`,
    description: `Live ${pageName} price, chart, technical rating, key statistics and latest market news.`,
    path: `/asset/${encodeURIComponent(symbol)}`,
    noindex: false,
  });

  useEffect(() => {
    let live = true;
    setState('loading');
    setData(null);
    setRange('1y');
    loadGlobalAsset(symbol)
      .then((result) => {
        if (!live) return;
        setData(result);
        setState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (live) setState('missing');
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  useEffect(() => {
    let live = true;
    setChartLoading(true);
    get<{ rows: HistoryRow[] }>(
      `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${range}&global=1`,
    )
      .then((result) => {
        if (live) setRows(Array.isArray(result.rows) ? result.rows : []);
      })
      .catch(() => {
        if (live) setRows([]);
      })
      .finally(() => {
        if (live) setChartLoading(false);
      });
    return () => {
      live = false;
    };
  }, [symbol, range]);

  const tech = useMemo(() => computeTech(rows), [rows]);
  const rating = useMemo(() => technicalRating(tech), [tech]);
  const indicators = [...rating.oscillators, ...rating.movingAverages];

  if (state === 'loading') {
    return (
      <div className="asset-page">
        <div className="panel">
          <div className="empty">Loading {symbol}…</div>
        </div>
      </div>
    );
  }

  if (state === 'missing' || !data) {
    return (
      <div className="asset-page">
        <nav className="crumb">
          <Link to="/">Dashboard</Link>
          <span aria-hidden="true">/</span>
          <span>Markets</span>
        </nav>
        <div className="empty">No market data for {symbol}.</div>
      </div>
    );
  }

  const quote = data.quote;
  const currency = currencySymbol(quote.currency ?? data.currency);
  const curated = curatedAsset(symbol);
  const displayName = curated?.name || data.name || symbol;
  const exchangeLabel =
    data.exchange === 'CCC' ? 'Spot' : data.exchange === 'CCY' ? 'FX' : data.exchange === 'CMX' ? 'COMEX' : data.exchange;
  const direction = (quote.changePct ?? 0) >= 0 ? 'up' : 'down';
  const changeText =
    quote.change != null
      ? `${quote.change >= 0 ? '+' : ''}${fmt(quote.change)}${quote.changePct != null ? ` (${fmtPct(quote.changePct)})` : ''}`
      : quote.changePct != null
        ? fmtPct(quote.changePct)
        : '-';
  const description =
    data.profile.description?.trim() ||
    `${displayName} is tracked live as a ${assetClassLabel(data.className).toLowerCase()}. The chart, technical rating, key statistics and latest market news are shown below.`;
  const facts = [
    data.profile.sector,
    data.profile.industry,
    data.profile.country,
    data.profile.employees != null ? `${data.profile.employees.toLocaleString('en-IN')} employees` : null,
  ].filter((fact): fact is string => Boolean(fact));

  const articles: NewsArticle[] = data.news.map((item) => ({
    title: item.title,
    source: item.source,
    url: item.url,
    publishedAt: item.publishedAt,
    symbol,
  }));

  return (
    <div className="asset-page">
      <nav className="crumb">
        <Link to="/">Dashboard</Link>
        <span aria-hidden="true">/</span>
        <span>Markets</span>
        <span aria-hidden="true">/</span>
        <span>{displayName}</span>
      </nav>

      <header className="stock-header asset-header">
        <div className="stock-title">
          <div className="stock-identity">
            <span className="stock-sym mono">{symbol}</span>
            <h1 className="stock-name">{displayName}</h1>
            <div className="stock-tags">
              <span className="stock-tag">{assetClassLabel(data.className)}</span>
              {exchangeLabel ? <span className="stock-tag">{exchangeLabel}</span> : null}
            </div>
          </div>
        </div>
        <div className="stock-price-block">
          <div className="stock-price-line">
            <LivePrice
              quoteKey={symbol}
              price={quote.price}
              showMove
              prefix={currency}
              className={`stock-price ${direction}`}
            />
            <div className={`stock-change ${direction}`}>{changeText}</div>
            <div
              className="stock-updated"
              title={data.fetchedAt ? `Quote fetched ${new Date(data.fetchedAt).toLocaleString('en-IN', { hour12: false })}` : 'Waiting for a quote'}
            >
              <span className="stock-venue">Updated</span>
              {data.fetchedAt ? `: ${fmtSessionStamp(data.fetchedAt)}` : ': awaiting quote'}
            </div>
          </div>
        </div>
      </header>

      <div className="grid-2-1 stock-overview-top">
        <div className="chart-box reveal">
          <div className="panel-title">
            <h3>Price history</h3>
            <span className="hint">
              {range.toUpperCase()} - {chartMarket(data)} - {quote.currency ?? data.currency ?? 'market'}
            </span>
          </div>
          {rows.length > 1 ? (
            <AdvChart
              symbol={symbol}
              rows={rows}
              livePrice={quote.price}
              liveTs={data.fetchedAt ? Date.parse(data.fetchedAt) : null}
              prevClose={quote.previousClose}
              range={range}
              onRangeChange={setRange}
              marketLabel={chartMarket(data)}
            />
          ) : (
            <div className="empty" style={{ minHeight: 330, display: 'grid', placeItems: 'center' }}>
              {chartLoading ? 'Loading candles…' : `No candles for ${symbol} on this range.`}
              <div className="range-tabs" style={{ justifyContent: 'center', marginTop: 10 }}>
                {ADV_RANGES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={range === item.id ? 'active' : ''}
                    onClick={() => setRange(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="panel reveal reveal-1">
          <div className="panel-title">
            <h3>Technicals</h3>
            <span className="hint">{indicators.length ? `${indicators.length} indicators` : 'waiting on candles'}</span>
          </div>
          <div className="rating-gauges">
            <RatingGauge
              title="Technicals"
              label={rating.label}
              score={rating.score}
              caption={`${rating.buy} buy - ${rating.neutral} neutral - ${rating.sell} sell`}
            />
          </div>
          <div className="rating-counts">
            <span><b className="buy">{rating.buy}</b> buy</span>
            <span><b>{rating.neutral}</b> neutral</span>
            <span><b className="sell">{rating.sell}</b> sell</span>
          </div>
          {indicators.length ? (
            <div className="asset-signal-grid">
              {indicators.slice(0, 12).map((item) => (
                <div key={`${item.name}-${item.value}`} className={`asset-signal ${item.signal}`}>
                  <span>{item.name}</span>
                  <b>{item.value}</b>
                  <em>{item.signal}</em>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">Need about 30 candles for the technical read.</div>
          )}
        </div>
      </div>

      {data.className === 'stock' || data.className === 'etf' ? (
        data.financials?.years?.length ? (
          <FundamentalCharts
            symbol={symbol}
            analysis={null}
            yahooFinancials={data.financials}
            global
            title="Valuation history (Yahoo)"
          />
        ) : (
          <section className="panel asset-stats">
            <div className="panel-title"><h3>Valuation history</h3></div>
            <p className="hint">Yahoo does not publish annual statements for this instrument, so the price chart is the available history.</p>
          </section>
        )
      ) : (
        <section className="panel asset-stats">
          <div className="panel-title"><h3>Valuation history</h3></div>
          <p className="hint">
            {data.className === 'crypto'
              ? 'Crypto has no earnings, book value or sales, so there are no P/E, P/B or EV/EBITDA charts. The price chart above is the full read available for this asset.'
              : 'This asset class has no company earnings or balance sheet, so price is the fundamental history available.'}
          </p>
        </section>
      )}

      <section className="panel asset-stats">
        <div className="panel-title">
          <h3>Key statistics</h3>
          <span className="hint">
            {exchangeLabel ?? 'Global'} - {quote.currency ?? data.currency ?? '-'}
          </span>
        </div>
        {data.stats.length ? (
          <dl className="asset-stats-grid">
            {data.stats.map((stat) => (
              <div key={stat.label}>
                <dt>{stat.label}</dt>
                <dd>{stat.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="hint">No published statistics for this instrument.</p>
        )}
      </section>

      <div className="overview-brief-grid">
        <section className="panel brief-panel">
          <header className="brief-head">
            <div>
              <span className="section-kicker">About</span>
              <h2>{displayName}</h2>
            </div>
          </header>
          <div className="brief-copy brief-about">
            <p>{description}</p>
          </div>
          {facts.length ? (
            <div className="asset-facts">
              {facts.map((fact) => (
                <span key={fact} className="stock-tag">{fact}</span>
              ))}
            </div>
          ) : null}
          {data.profile.website ? (
            <p className="brief-more">
              <a href={data.profile.website} target="_blank" rel="noopener noreferrer">
                Official website <span aria-hidden="true"></span>
              </a>
            </p>
          ) : null}
        </section>

        <CompanyNewsCard articles={articles} kicker="Market news" />
      </div>
    </div>
  );
}
