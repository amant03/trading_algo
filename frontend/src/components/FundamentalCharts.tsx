import { useEffect, useMemo, useState } from 'react';
import type { HistoryRow, StockAnalysis } from '../types';
import { buildFundamentalSeries, buildYahooFundamentalSeries } from '../lib/fundamentalSeries';
import {
  chartFromFundamentalSeries,
  SCREENER_CHARTS,
  SCREENER_RANGES,
  type ScreenerChartId,
  type ScreenerChartPayload,
  type ScreenerRangeId,
} from '../lib/screenerChart';
import type { GlobalFinancials } from '../lib/globalAsset';
import InfoTip from './InfoTip';
import { withRatioDirection } from '../lib/ratioDirection';
import ScreenerChartPlot from './ScreenerChartPlot';
import CostBreakup from './CostBreakup';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';

const INFO: Record<ScreenerChartId, string> = {
  pe: 'Price divided by trailing earnings per share. Bars are TTM EPS, the line is the P/E, and the dashed line is the median P/E over the range on screen. A rising P/E with flat EPS means the market is paying more for the same earnings.',
  pb: 'Price divided by book value per share. Bars are book value. Most useful for banks and other asset-heavy businesses. The dashed line is the median P/B over the range on screen.',
  salesMargin:
    'Quarterly sales as bars, with gross, operating and net margin as lines. Rising margins on flat sales can still be a strong signal; falling margins on rising sales deserve a closer look.',
  evEbitda:
    'Enterprise value divided by EBITDA. Bars are EBITDA and the dashed line is the median multiple over the range on screen. Lower can be cheaper, but compare it inside the industry.',
  mcapSales:
    'Market capitalisation divided by sales. Useful when profits are volatile or negative. It ignores debt and margins, so read it next to EV/EBITDA and the margin chart.',
};

const priceCache = new Map<string, HistoryRow[]>();
const chartCache = new Map<string, ScreenerChartPayload>();

function cacheKey(symbol: string, chart: ScreenerChartId, days: number, view: string): string {
  return `${symbol.toUpperCase()}:${chart}:${days}:${view}`;
}

export default function FundamentalCharts({
  symbol,
  analysis,
  yahooFinancials,
  global = false,
  title,
  embedded = false,
}: {
  symbol: string;
  analysis: StockAnalysis | null;
  /** US stocks/ETFs: Yahoo annual income statements. */
  yahooFinancials?: GlobalFinancials | null;
  /** Global asset chart endpoint needs &global=1. */
  global?: boolean;
  title?: string;
  /** Render inside the overview's Key ratios card without a second frame. */
  embedded?: boolean;
}) {
  const basis = useBasis();
  const basisView: 'consolidated' | 'standalone' =
    basis.resolution.available.length > 0
      ? basis.view
      : (analysis?.financials?.defaultView ?? 'consolidated');
  const scopedAnalysis = analysisForView(analysis, basisView) ?? analysis;
  const [priceRows, setPriceRows] = useState<HistoryRow[]>([]);
  const [rangeId, setRangeId] = useState<ScreenerRangeId>('5y');
  const [tab, setTab] = useState<ScreenerChartId>('pe');
  const [payload, setPayload] = useState<ScreenerChartPayload | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(global ? 'ready' : 'loading');
  const [priceStatus, setPriceStatus] = useState<'idle' | 'loading' | 'done'>(global ? 'loading' : 'idle');
  const days = SCREENER_RANGES.find((range) => range.id === rangeId)?.days ?? 1825;

  const availableTabs = yahooFinancials
    ? (Object.keys(SCREENER_CHARTS) as ScreenerChartId[]).filter((id) => id !== 'pb' && id !== 'evEbitda')
    : (Object.keys(SCREENER_CHARTS) as ScreenerChartId[]);
  const activeTab = availableTabs.includes(tab) ? tab : 'pe';

  useEffect(() => {
    if (!global && status !== 'error') return;
    const key = `${symbol.toUpperCase()}:${global ? 'g' : 'in'}`;
    const cached = priceCache.get(key);
    if (cached?.length) {
      setPriceRows(cached);
      return;
    }
    let alive = true;
    setPriceStatus('loading');
    fetch(`/api/chart?symbol=${encodeURIComponent(symbol)}&range=max${global ? '&global=1' : ''}`, {
      cache: 'no-store',
    })
      .then(async (res) => (res.ok ? ((await res.json()) as { rows?: HistoryRow[] }) : null))
      .then((body) => {
        if (!alive) return;
        const rows = (body?.rows ?? []).filter((row) => Number.isFinite(row.t) && Number.isFinite(row.c) && row.c > 0);
        if (rows.length) {
          priceCache.set(key, rows);
          setPriceRows(rows);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setPriceStatus('done');
      });
    return () => {
      alive = false;
    };
  }, [symbol, global, status]);

  useEffect(() => {
    if (global) return;
    const key = cacheKey(symbol, activeTab, days, basisView);
    const cached = chartCache.get(key);
    if (cached) {
      setPayload(cached);
      setStatus('ready');
      return;
    }
    let alive = true;
    const controller = new AbortController();
    setStatus('loading');
    fetch(`/api/chart?symbol=${encodeURIComponent(symbol)}&fundamental=${activeTab}&days=${days}&view=${basisView}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as ScreenerChartPayload;
      })
      .then((body) => {
        if (!alive || !Array.isArray(body.series)) return;
        chartCache.set(key, body);
        setPayload(body);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (!alive || (err instanceof DOMException && err.name === 'AbortError')) return;
        setStatus('error');
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [symbol, activeTab, days, global, basisView]);

  const statements = useMemo(
    () =>
      yahooFinancials
        ? buildYahooFundamentalSeries(yahooFinancials, priceRows)
        : buildFundamentalSeries(scopedAnalysis, priceRows, basisView),
    [yahooFinancials, scopedAnalysis, priceRows, basisView],
  );

  const cached = global ? null : (chartCache.get(cacheKey(symbol, activeTab, days, basisView)) ?? null);
  const matched =
    payload &&
    payload.symbol.toUpperCase() === symbol.toUpperCase() &&
    payload.chart === activeTab &&
    payload.days === days &&
    (payload.view ? payload.view === basisView : true)
      ? payload
      : null;
  const live = global ? null : (cached ?? matched);
  const fallback = useMemo(
    () => (statements ? chartFromFundamentalSeries(statements, activeTab, days) : []),
    [statements, activeTab, days],
  );
  const series = live?.series.length ? live.series : global || status === 'error' ? fallback : [];
  const fromScreener = Boolean(live?.series.length);
  const loading = status === 'loading' || priceStatus === 'loading' || (!global && status === 'ready' && !live);

  if (global && !yahooFinancials) return null;
  if (!global && status === 'error' && !series.length && !analysis?.financials) return null;

  const fetched = live?.fetchedAt
    ? new Date(live.fetchedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  return (
    <section className={embedded ? 'fc-panel fc-panel-embedded' : 'panel fc-panel'}>
      {!embedded && (
        <header className="fc-head">
          <div>
            <h3>
              {title ?? 'Valuation & operating history'}
              <span className="fc-info">
                <InfoTip text={withRatioDirection(INFO[activeTab], SCREENER_CHARTS[activeTab].label)} label={`What ${SCREENER_CHARTS[activeTab].label} means`} />
              </span>
            </h3>
          </div>
        </header>
      )}

      <div className="fc-toolbar">
        <div className="fc-ranges" role="group" aria-label="History range">
          {SCREENER_RANGES.map((range) => (
            <button
              key={range.id}
              type="button"
              aria-pressed={rangeId === range.id}
              className={rangeId === range.id ? 'active' : ''}
              onClick={() => setRangeId(range.id)}
            >
              {range.label}
            </button>
          ))}
        </div>
        <div className="fc-tabs" role="group" aria-label="Fundamental chart">
          {availableTabs.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={activeTab === id}
              className={activeTab === id ? 'active' : ''}
              onClick={() => setTab(id)}
            >
              {SCREENER_CHARTS[id].label}
            </button>
          ))}
          {embedded && (
            <span className="fc-info">
              <InfoTip text={withRatioDirection(INFO[activeTab], SCREENER_CHARTS[activeTab].label)} label={`What ${SCREENER_CHARTS[activeTab].label} means`} />
            </span>
          )}
        </div>
      </div>

      {series.length ? (
        <ScreenerChartPlot series={series} showYear={days > 365} />
      ) : loading ? (
        <div className="sc-skeleton" role="status">Loading chart…</div>
      ) : (
        <div className="fc-empty">Not enough history for this range.</div>
      )}

      {!global && activeTab === 'salesMargin' && (
        <CostBreakup symbol={symbol} grossMargin={scopedAnalysis?.metrics?.grossMargin ?? null} />
      )}

      <p className="fc-note">
        {fromScreener
          ? `${basisView === 'consolidated' ? 'Consolidated' : 'Standalone'} · ${fetched ?? 'latest'}`
          : yahooFinancials
            ? 'Annual statements. P/B and EV/EBITDA are not in this feed.'
            : `Annual statements fallback · ${basisView} accounts · the quarterly chart is unavailable right now.`}
      </p>
    </section>
  );
}
