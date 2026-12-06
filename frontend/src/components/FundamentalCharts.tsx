import { useEffect, useMemo, useState } from 'react';
import type { HistoryRow, StockAnalysis } from '../types';
import {
  buildFundamentalSeries,
  filterByRange,
  type FundamentalSeries,
  type RatioRange,
  type RatioSeries,
} from '../lib/fundamentalSeries';
import { fmtCompact } from '../format';
import InfoTip from './InfoTip';
import './FundamentalCharts.css';

type Tab = 'pe' | 'pb' | 'salesMargin' | 'evEbitda' | 'mcapSales';

const TABS: { id: Tab; label: string }[] = [
  { id: 'pe', label: 'P/E' },
  { id: 'pb', label: 'P/B' },
  { id: 'salesMargin', label: 'Sales & Margin' },
  { id: 'evEbitda', label: 'EV/EBITDA' },
  { id: 'mcapSales', label: 'Mkt Cap / Sales' },
];

const RANGES: { id: RatioRange; label: string }[] = [
  { id: '1y', label: '1Y' },
  { id: '5y', label: '5Y' },
  { id: '10y', label: '10Y' },
  { id: 'max', label: 'MAX' },
];

const INFO: Record<Tab, string> = {
  pe: 'Price divided by earnings per share. It shows how many rupees the market pays for one rupee of annual profit. Compare with the stock’s own history and its industry; a low P/E can mean cheap or a business in trouble.',
  pb: 'Price divided by book value per share. Most useful for banks and asset-heavy businesses. A high P/B can reflect high returns on equity rather than simple expensiveness.',
  salesMargin: 'Annual sales (bars) with operating margin and net margin (lines). Rising margins on flat sales can still be a strong business signal; falling margins on rising sales deserve a closer look.',
  evEbitda: 'Enterprise value divided by EBITDA. EV here is market cap + borrowings; the Screener balance-sheet feed does not publish a clean cash line, so cash is not subtracted. Lower can be cheaper, but compare within the industry.',
  mcapSales: 'Market capitalisation divided by annual sales. Useful when profits are volatile or negative. It ignores debt and margins, so pair it with EV/EBITDA and the margin chart.',
};

const priceCache = new Map<string, HistoryRow[]>();

function fmtRatio(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
}

function dateLabel(t: number, range: RatioRange): string {
  const d = new Date(t);
  if (range === '10y' || range === 'max') return d.toLocaleDateString('en-IN', { year: 'numeric' });
  return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

function RatioLineChart({ series, range }: { series: RatioSeries; range: RatioRange }) {
  const points = filterByRange(series.points, range, series.points[series.points.length - 1]?.t ?? Date.now());
  if (points.length < 2) return <div className="fc-empty">Not enough history for this range.</div>;

  const W = 980;
  const H = 300;
  const pad = { l: 54, r: 20, t: 18, b: 32 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const ys = points.map((p) => p.v);
  let min = Math.min(...ys);
  let max = Math.max(...ys);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  min -= span * 0.08;
  max += span * 0.08;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const x = (t: number): number => pad.l + ((t - t0) / Math.max(1, t1 - t0)) * iw;
  const y = (v: number): number => pad.t + ih - ((v - min) / (max - min)) * ih;
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${path} L${x(t1).toFixed(1)},${(pad.t + ih).toFixed(1)} L${x(t0).toFixed(1)},${(pad.t + ih).toFixed(1)} Z`;
  const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) / 4) * i);
  const labelIdx = [0, Math.floor(points.length / 3), Math.floor((points.length * 2) / 3), points.length - 1];
  const avg = series.avg5y;
  const avgInRange = avg != null && avg >= min && avg <= max;

  return (
    <div className="fc-chart-wrap">
      <svg className="fc-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${series.label} history`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} stroke="var(--line)" strokeWidth="0.8" />
            <text x={pad.l - 8} y={y(tick) + 3} textAnchor="end" className="fc-tick">
              {fmtRatio(tick)}
            </text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text
            key={`${points[i].t}-${i}`}
            x={x(points[i].t)}
            y={H - 8}
            textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
            className="fc-tick"
          >
            {dateLabel(points[i].t, range)}
          </text>
        ))}
        {avgInRange && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(avg)} y2={y(avg)} stroke="var(--amber)" strokeWidth="1" strokeDasharray="5 4" opacity="0.7" />
            <text x={W - pad.r} y={y(avg) - 5} textAnchor="end" className="fc-avg-label">
              5Y avg {fmtRatio(avg)}
            </text>
          </g>
        )}
        <path d={area} fill="var(--accent)" opacity="0.06" />
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(t1)} cy={y(points[points.length - 1].v)} r="4" fill="var(--accent)" stroke="var(--panel)" strokeWidth="2" />
      </svg>
      <div className="fc-stats">
        <div><span>Current</span><b>{fmtRatio(series.current)}</b></div>
        <div><span>5Y average</span><b>{fmtRatio(series.avg5y)}</b></div>
        <div><span>Range low</span><b>{fmtRatio(Math.min(...ys))}</b></div>
        <div><span>Range high</span><b>{fmtRatio(Math.max(...ys))}</b></div>
      </div>
    </div>
  );
}

function SalesMarginChart({ data, range }: { data: FundamentalSeries; range: RatioRange }) {
  const lastTs = data.price[data.price.length - 1]?.t ?? Date.now();
  const years = data.years
    .filter((y) => y.sales != null)
    .map((y) => ({
      ...y,
      t: y.date === 'TTM' ? lastTs : Date.parse(`${y.date}T12:00:00Z`),
    }))
    .filter((y) => Number.isFinite(y.t));
  const points = filterByRange(years, range, lastTs);
  if (points.length < 2) return <div className="fc-empty">Not enough annual statements for this range.</div>;

  const W = 980;
  const H = 320;
  const pad = { l: 58, r: 52, t: 20, b: 34 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const salesMax = Math.max(...points.map((p) => p.sales ?? 0), 1);
  const marginMax = Math.max(60, ...points.flatMap((p) => [p.opm ?? 0, p.npm ?? 0]));
  const x = (i: number): number => pad.l + (i / Math.max(1, points.length - 1)) * iw;
  const ySales = (v: number): number => pad.t + ih - (v / salesMax) * ih;
  const yMargin = (v: number): number => pad.t + ih - (v / marginMax) * ih;
  const barW = Math.max(8, Math.min(34, (iw / points.length) * 0.5));
  const opmPath = points
    .map((p, i) => (p.opm == null ? null : `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${yMargin(p.opm).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');
  const npmPath = points
    .map((p, i) => (p.npm == null ? null : `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${yMargin(p.npm).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');

  return (
    <div className="fc-chart-wrap">
      <svg className="fc-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sales and margin history">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih - f * ih} y2={pad.t + ih - f * ih} stroke="var(--line)" strokeWidth="0.8" />
            <text x={pad.l - 8} y={pad.t + ih - f * ih + 3} textAnchor="end" className="fc-tick">
              {fmtCompact(salesMax * f)}
            </text>
            <text x={W - pad.r + 8} y={pad.t + ih - f * ih + 3} className="fc-tick">
              {Math.round(marginMax * f)}%
            </text>
          </g>
        ))}
        {points.map((p, i) => (
          <g key={`${p.label}-${i}`}>
            <rect
              x={x(i) - barW / 2}
              y={ySales(p.sales ?? 0)}
              width={barW}
              height={Math.max(1, pad.t + ih - ySales(p.sales ?? 0))}
              fill="var(--accent)"
              opacity="0.2"
              rx="2"
            />
            <text x={x(i)} y={H - 10} textAnchor="middle" className="fc-tick">{p.label}</text>
          </g>
        ))}
        <path d={opmPath} fill="none" stroke="var(--up)" strokeWidth="2" strokeLinejoin="round" />
        <path d={npmPath} fill="none" stroke="var(--amber)" strokeWidth="2" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={`dots-${i}`}>
            {p.opm != null && <circle cx={x(i)} cy={yMargin(p.opm)} r="2.8" fill="var(--up)" />}
            {p.npm != null && <circle cx={x(i)} cy={yMargin(p.npm)} r="2.8" fill="var(--amber)" />}
          </g>
        ))}
      </svg>
      <div className="fc-legend">
        <span><i className="fc-swatch bar" /> Sales</span>
        <span><i className="fc-swatch opm" /> Operating margin</span>
        <span><i className="fc-swatch npm" /> Net margin</span>
      </div>
      <div className="fc-stats">
        <div><span>Latest sales</span><b>{points[points.length - 1].sales == null ? '—' : `${fmtCompact(points[points.length - 1].sales! * 1e7)}`}</b></div>
        <div><span>Operating margin</span><b>{points[points.length - 1].opm == null ? '—' : `${points[points.length - 1].opm!.toFixed(1)}%`}</b></div>
        <div><span>Net margin</span><b>{points[points.length - 1].npm == null ? '—' : `${points[points.length - 1].npm!.toFixed(1)}%`}</b></div>
      </div>
    </div>
  );
}

export default function FundamentalCharts({
  symbol,
  analysis,
}: {
  symbol: string;
  analysis: StockAnalysis | null;
}) {
  const [priceRows, setPriceRows] = useState<HistoryRow[]>([]);
  const [range, setRange] = useState<RatioRange>('10y');
  const [tab, setTab] = useState<Tab>('pe');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const key = symbol.toUpperCase();
    const cached = priceCache.get(key);
    if (cached?.length) {
      setPriceRows(cached);
      return;
    }
    let alive = true;
    setLoading(true);
    fetch(`/api/chart?symbol=${encodeURIComponent(key)}&range=max`, { cache: 'no-store' })
      .then(async (res) => (res.ok ? ((await res.json()) as { rows?: HistoryRow[] }) : null))
      .then((body) => {
        if (!alive) return;
        const rows = (body?.rows ?? []).filter((r) => Number.isFinite(r.t) && Number.isFinite(r.c) && r.c > 0);
        if (rows.length) {
          priceCache.set(key, rows);
          setPriceRows(rows);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [symbol]);

  const data = useMemo(() => buildFundamentalSeries(analysis, priceRows), [analysis, priceRows]);

  if (!analysis || !analysis.financials) return null;
  if (loading && !data) {
    return (
      <section className="panel fc-panel">
        <div className="panel-title"><h3>Valuation history</h3><span className="hint">loading statements…</span></div>
      </section>
    );
  }
  if (!data) return null;

  return (
    <section className="panel fc-panel">
      <header className="fc-head">
        <div>
          <span className="section-kicker">Fundamental trend</span>
          <h3>Valuation &amp; operating history</h3>
          <p>Reported annual statements priced at each month. Ratios are context, not a recommendation.</p>
        </div>
        <div className="fc-ranges" role="group" aria-label="History range">
          {RANGES.map((r) => (
            <button key={r.id} type="button" className={range === r.id ? 'active' : ''} onClick={() => setRange(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </header>

      <div className="fc-tabs" role="tablist" aria-label="Fundamental chart">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'active' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
        <span className="fc-info"><InfoTip text={INFO[tab]} label={`What ${TABS.find((t) => t.id === tab)?.label} means`} /></span>
      </div>

      {tab === 'salesMargin' ? (
        <SalesMarginChart data={data} range={range} />
      ) : (
        <RatioLineChart series={data.ratios[tab]} range={range} />
      )}

      <p className="fc-note">
        {tab === 'evEbitda'
          ? 'EV = market cap + borrowings. Cash is not subtracted because the Screener balance-sheet table does not publish a clean cash line.'
          : 'Annual figures from reported statements; monthly price points use the latest annual/TTM share count and EPS. TTM is shown at the latest price date.'}
      </p>
    </section>
  );
}
