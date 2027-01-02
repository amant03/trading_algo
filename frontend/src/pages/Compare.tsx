import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePageMeta } from '../seo';
import type { StockAnalysis } from '../types';
import './Compare.css';

interface TechRow {
  symbol: string;
  techScore: number;
  rating: string;
}

interface ChartRow {
  t: number;
  c: number;
}

const COLORS = ['var(--accent)', 'var(--up)', 'var(--amber)', 'var(--violet)'];
const MAX = 4;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateTick(t: number): string {
  const ms = t > 1e12 ? t : t * 1000;
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return '';
  return `${MONTHS[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`;
}

function pctTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [-10, 0, 10];
  if (max - min < 0.01) {
    min -= 1;
    max += 1;
  }
  const span = (max - min) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(Math.max(span, 1e-9)));
  const norm = span / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let value = lo; ticks.length < 9; value += step) {
    ticks.push(Number(value.toFixed(6)));
    if (value >= max) break;
  }
  return ticks.length >= 2 ? ticks : [min, max];
}

interface ComparePoint {
  t: number;
  pct: number;
}

interface CompareSeries {
  symbol: string;
  color: string;
  points: ComparePoint[];
}

function nearestPoint(points: ComparePoint[], t: number): ComparePoint | null {
  if (!points.length) return null;
  let best = points[0];
  let bestD = Math.abs(best.t - t);
  for (const point of points) {
    const d = Math.abs(point.t - t);
    if (d < bestD) {
      best = point;
      bestD = d;
    }
  }
  return best;
}

/** Normalised (%) comparison chart drawn at measured pixel width so ticks and tooltips stay readable. */
function CompareChart({
  symbols,
  charts,
}: {
  symbols: string[];
  charts: Record<string, ChartRow[]>;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.floor(el.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const series = useMemo<CompareSeries[]>(
    () =>
      symbols.map((symbol, index) => {
        const rows = (charts[symbol] ?? [])
          .filter((row) => Number.isFinite(row.t) && Number.isFinite(row.c) && row.c > 0)
          .sort((a, b) => a.t - b.t);
        const base = rows[0]?.c ?? 0;
        return {
          symbol,
          color: COLORS[index % COLORS.length],
          points:
            rows.length > 1 && base > 0
              ? rows.map((row) => ({ t: row.t, pct: ((row.c - base) / base) * 100 }))
              : [],
        };
      }),
    [symbols, charts],
  );

  const usable = series.filter((item) => item.points.length > 1);
  const first = usable[0];
  const W = Math.max(320, width || 900);
  const compact = W < 640;
  const H = compact ? 236 : 310;
  const pad = { l: compact ? 40 : 50, r: 16, t: 18, b: 30 };

  if (!first) {
    return (
      <div className="compare-chart-wrap" ref={wrapRef}>
        <div className="compare-empty">Chart feed unavailable.</div>
      </div>
    );
  }

  const all = usable.flatMap((item) => item.points);
  const rawMin = Math.min(0, ...all.map((point) => point.pct));
  const rawMax = Math.max(0, ...all.map((point) => point.pct));
  const padValue = Math.max((rawMax - rawMin) * 0.12, 0.5);
  const ticks = pctTicks(rawMin - padValue, rawMax + padValue, compact ? 4 : 5);
  const min = ticks[0];
  const max = ticks[ticks.length - 1];
  const minT = Math.min(...all.map((point) => point.t));
  const maxT = Math.max(...all.map((point) => point.t));
  const spanT = maxT - minT || 1;
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const x = (t: number) => pad.l + ((t - minT) / spanT) * innerW;
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min || 1)) * innerH;
  const pathOf = (points: ComparePoint[]) =>
    points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.t).toFixed(1)},${y(point.pct).toFixed(1)}`).join(' ');
  const areaOf = (points: ComparePoint[]) => {
    if (!points.length) return '';
    const base = y(Math.max(min, Math.min(max, 0)));
    return `${pathOf(points)} L${x(points[points.length - 1].t).toFixed(1)},${base.toFixed(1)} L${x(points[0].t).toFixed(1)},${base.toFixed(1)} Z`;
  };
  const labelIndices = [...new Set([0, Math.floor((first.points.length - 1) / 3), Math.floor(((first.points.length - 1) * 2) / 3), first.points.length - 1])];
  const anchor = hover != null ? nearestPoint(first.points, hover) : null;
  const activeT = anchor?.t ?? null;
  const activeRows =
    activeT != null
      ? series.map((item) => ({ item, point: nearestPoint(item.points, activeT) })).filter((row) => row.point != null)
      : [];
  const fillAreas = usable.length === 1;

  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const xPx = ((event.clientX - rect.left) / rect.width) * W;
    const ratio = Math.min(1, Math.max(0, (xPx - pad.l) / Math.max(innerW, 1)));
    setHover(minT + ratio * spanT);
  };

  return (
    <div className="compare-chart-wrap" ref={wrapRef}>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="compare-chart-svg"
        role="img"
        aria-label={`${symbols.join(', ')} cumulative percentage change over the selected window`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          {usable.map((item, index) => (
            <linearGradient key={item.symbol} id={`compare-area-${index}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={item.color} stopOpacity="0.18" />
              <stop offset="65%" stopColor={item.color} stopOpacity="0.04" />
              <stop offset="100%" stopColor={item.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="compare-grid-line" x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} />
            <text className="compare-tick" x={pad.l - 8} y={y(tick) + 3.5} textAnchor="end">
              {`${tick > 0 ? '+' : ''}${tick.toFixed(Math.abs(tick) >= 10 || tick === 0 ? 0 : 1)}%`}
            </text>
          </g>
        ))}
        {min < 0 && max > 0 && (
          <line className="compare-zero-line" x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} />
        )}
        {labelIndices.map((index) => {
          const point = first.points[index];
          if (!point) return null;
          const edge = index === 0 ? 'start' : index === first.points.length - 1 ? 'end' : 'middle';
          return (
            <text
              key={index}
              className="compare-tick"
              x={x(point.t)}
              y={H - 7}
              textAnchor={edge}
            >
              {dateTick(point.t)}
            </text>
          );
        })}
        {[...usable].reverse().map((item) => {
          const index = usable.indexOf(item);
          return (
            <g key={item.symbol}>
              {fillAreas && (
                <path
                  className="compare-area"
                  d={areaOf(item.points)}
                  fill={`url(#compare-area-${index})`}
                />
              )}
              <path
                className="compare-line"
                d={pathOf(item.points)}
                fill="none"
                stroke={item.color}
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
          );
        })}
        {usable.map((item) => {
          const last = item.points[item.points.length - 1];
          return (
            <g key={`end-${item.symbol}`}>
              <circle cx={x(last.t)} cy={y(last.pct)} r="7" fill={item.color} opacity="0.14" />
              <circle cx={x(last.t)} cy={y(last.pct)} r="3.4" fill={item.color} stroke="var(--panel)" strokeWidth="2" />
            </g>
          );
        })}
        {anchor && activeT != null && (
          <g>
            <line className="compare-cross" x1={x(activeT)} x2={x(activeT)} y1={pad.t} y2={H - pad.b} />
            {activeRows.map(({ item, point }) =>
              point ? (
                <g key={`dot-${item.symbol}`}>
                  <circle cx={x(point.t)} cy={y(point.pct)} r="8" fill={item.color} opacity="0.14" />
                  <circle cx={x(point.t)} cy={y(point.pct)} r="4" fill={item.color} stroke="var(--panel)" strokeWidth="2" />
                </g>
              ) : null,
            )}
          </g>
        )}
      </svg>
      {anchor && activeT != null && activeRows.length > 0 && (
        <div
          className="compare-tip"
          style={{
            left: `${Math.min(84, Math.max(16, (x(activeT) / W) * 100))}%`,
            top: `${Math.max(6, Math.min(H - 90, y(anchor.pct) - 64))}px`,
          }}
        >
          <b>{dateTick(activeT)}</b>
          {activeRows.map(({ item, point }) =>
            point ? (
              <span key={item.symbol}>
                <i style={{ background: item.color }} />
                {item.symbol}
                <strong className={point.pct >= 0 ? 'up' : 'down'}>
                  {point.pct >= 0 ? '+' : ''}
                  {point.pct.toFixed(1)}%
                </strong>
              </span>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}

function fmtMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function fmtCr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `₹${(value / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
}

function fmtPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function fmtNum(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

export default function Compare() {
  const [params, setParams] = useSearchParams();
  const initial = (params.get('symbols') ?? 'RELIANCE,TCS').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  const [symbols, setSymbols] = useState<string[]>(initial.slice(0, MAX));
  const [analysis, setAnalysis] = useState<Record<string, StockAnalysis>>({});
  const [tech, setTech] = useState<Record<string, TechRow>>({});
  const [charts, setCharts] = useState<Record<string, ChartRow[]>>({});
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  usePageMeta({
    title: 'Compare stocks side by side | TradeAlgo',
    description: 'Compare Indian stocks on valuation, quality, growth, technicals, analyst targets and price performance.',
    path: '/compare',
  });

  useEffect(() => {
    let live = true;
    Promise.all([
      fetch('/analysis.json', { cache: 'no-store' }).then((res) => (res.ok ? res.json() : null)),
      fetch('/tech-screen.json', { cache: 'no-store' }).then((res) => (res.ok ? res.json() : null)),
    ]).then(([a, t]) => {
      if (!live) return;
      if (a?.stocks) setAnalysis(a.stocks);
      if (Array.isArray(t?.rows)) {
        const map: Record<string, TechRow> = {};
        for (const row of t.rows as TechRow[]) if (row?.symbol) map[row.symbol.toUpperCase()] = row;
        setTech(map);
      }
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    setParams(symbols.length ? { symbols: symbols.join(',') } : {}, { replace: true });
  }, [symbols, setParams]);

  useEffect(() => {
    let live = true;
    Promise.all(
      symbols.map(async (symbol) => {
        try {
          const res = await fetch(`/api/chart?symbol=${encodeURIComponent(symbol)}&range=1y`, { cache: 'no-store' });
          if (!res.ok) return [symbol, []] as const;
          const body = (await res.json()) as { rows?: ChartRow[] };
          return [symbol, body.rows ?? []] as const;
        } catch {
          return [symbol, []] as const;
        }
      }),
    ).then((rows) => {
      if (live) setCharts(Object.fromEntries(rows));
    });
    return () => {
      live = false;
    };
  }, [symbols]);

  const choices = useMemo(
    () =>
      Object.values(analysis)
        .filter((row) => row?.symbol && !symbols.includes(row.symbol.toUpperCase()))
        .filter((row) => {
          const q = query.trim().toLowerCase();
          return !q || row.symbol.toLowerCase().includes(q) || (row.name ?? '').toLowerCase().includes(q);
        })
        .sort((a, b) => (a.symbol < b.symbol ? -1 : 1))
        .slice(0, 8),
    [analysis, query, symbols],
  );

  const add = (symbol: string) => {
    const key = symbol.toUpperCase();
    if (symbols.includes(key) || symbols.length >= MAX) return;
    setSymbols([...symbols, key]);
    setQuery('');
  };

  const returns = useMemo(() => {
    const out: Record<string, number | null> = {};
    for (const symbol of symbols) {
      const rows = (charts[symbol] ?? []).filter((row) => Number.isFinite(row.t) && Number.isFinite(row.c) && row.c > 0);
      if (rows.length < 2) {
        out[symbol] = null;
        continue;
      }
      const first = rows[0].c;
      const last = rows[rows.length - 1].c;
      out[symbol] = first > 0 ? ((last - first) / first) * 100 : null;
    }
    return out;
  }, [charts, symbols]);

  const hasChart = symbols.some((symbol) => (charts[symbol]?.length ?? 0) > 1);

  const rows: { label: string; value: (stock: StockAnalysis, techRow?: TechRow) => string; tone?: (stock: StockAnalysis, techRow?: TechRow) => string }[] = [
    { label: 'Price', value: (s) => fmtMoney(s.price) },
    { label: 'Market cap', value: (s) => fmtCr(s.marketCap) },
    { label: '1Y range', value: (s) => `${fmtMoney(s.metrics.fiftyTwoWeekLow)} – ${fmtMoney(s.metrics.fiftyTwoWeekHigh)}` },
    { label: 'P/E', value: (s) => fmtNum(s.metrics.pe, 1) },
    { label: 'P/B', value: (s) => fmtNum(s.metrics.pb, 2) },
    { label: 'PEG', value: (s) => fmtNum(s.metrics.peg, 2) },
    { label: 'ROE', value: (s) => fmtPct(s.metrics.roe) },
    { label: 'ROCE', value: (s) => fmtPct(s.metrics.roce) },
    { label: 'Net margin', value: (s) => fmtPct(s.metrics.netMargin) },
    { label: 'Revenue growth', value: (s) => fmtPct(s.metrics.revenueGrowth) },
    { label: 'Earnings growth', value: (s) => fmtPct(s.metrics.earningsGrowth) },
    { label: 'Debt / equity', value: (s) => fmtNum(s.metrics.debtToEquity, 2) },
    { label: 'Dividend yield', value: (s) => fmtPct(s.metrics.dividendYield) },
    { label: 'Model score', value: (s) => `${s.verdict.score}/100 · ${s.verdict.rating}` },
    { label: 'Technical score', value: (_s, t) => (t ? `${t.techScore}/100 · ${t.rating}` : '—') },
    { label: 'Analyst target', value: (s) => (s.verdict.targetMean == null ? '—' : fmtMoney(s.verdict.targetMean)) },
    {
      label: 'Upside to target',
      value: (s) => {
        const target = s.verdict.targetMean;
        return target == null || !s.price ? '—' : fmtPct(((target - s.price) / s.price) * 100);
      },
    },
    { label: 'Fair value', value: (s) => (s.verdict.fairValueMid == null ? '—' : fmtMoney(s.verdict.fairValueMid)) },
    {
      label: 'Margin of safety',
      value: (s) => (s.verdict.marginOfSafety == null ? '—' : `${s.verdict.marginOfSafety.toFixed(0)}%`),
    },
  ];

  if (loading) return <div className="empty">Loading comparison…</div>;

  return (
    <div className="compare-page">
      <header className="compare-head">
        <h1>Put stocks side by side</h1>
        <p>Valuation, quality, growth, technicals, analyst targets and 1-year price performance.</p>
      </header>

      <div className="compare-picker">
        <div className="compare-chips">
          {symbols.map((symbol, index) => (
            <span className="compare-chip" key={symbol}>
              <i style={{ background: COLORS[index] }} />
              <b>{symbol}</b>
              <button type="button" onClick={() => setSymbols(symbols.filter((s) => s !== symbol))} aria-label={`Remove ${symbol}`}>
                ×
              </button>
            </span>
          ))}
          {symbols.length < MAX ? (
            <div className="compare-add">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Add a stock…"
                aria-label="Add a stock to compare"
              />
              {query.trim() ? (
                <div className="compare-choices">
                  {choices.map((row) => (
                    <button type="button" key={row.symbol} onClick={() => add(row.symbol)}>
                      <b>{row.symbol}</b>
                      <span>{row.name}</span>
                    </button>
                  ))}
                  {choices.length === 0 ? <small>No match</small> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <span className="compare-hint">Up to {MAX} stocks</span>
      </div>

      <section className="panel compare-chart-card">
        <div className="compare-chart-head">
          <div>
            <h2>Normalised price · 1 year</h2>
            <p>Cumulative price change from the start of the window.</p>
          </div>
          <div className="compare-legend">
            {symbols.map((symbol, index) => {
              const ret = returns[symbol];
              return (
                <span key={symbol}>
                  <i style={{ background: COLORS[index] }} />
                  {symbol}
                  {ret != null && (
                    <em className={ret >= 0 ? 'up' : 'down'}>
                      {ret >= 0 ? '+' : ''}
                      {ret.toFixed(1)}%
                    </em>
                  )}
                </span>
              );
            })}
          </div>
        </div>
        {hasChart ? (
          <CompareChart symbols={symbols} charts={charts} />
        ) : (
          <div className="compare-empty">Chart feed unavailable.</div>
        )}
      </section>

      <section className="compare-table-wrap">
        <table className="compare-table">
          <thead>
            <tr>
              <th>Metric</th>
              {symbols.map((symbol, index) => (
                <th key={symbol}>
                  <span className="compare-dot" style={{ background: COLORS[index] }} />
                  {symbol}
                  <small>{analysis[symbol]?.name ?? ''}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                {symbols.map((symbol) => {
                  const stock = analysis[symbol];
                  return <td key={symbol}>{stock ? row.value(stock, tech[symbol]) : '—'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
