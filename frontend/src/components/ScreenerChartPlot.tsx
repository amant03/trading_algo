import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  axisDates,
  axisTitle,
  CHART_BAR,
  CHART_BAR_ACTIVE,
  CHART_LINE,
  CHART_MEDIAN,
  CHART_NPM,
  CHART_OPM,
  collapseClosePoints,
  formatAxisDate,
  formatAxisNumber,
  formatTooltipDate,
  nearestPoint,
  pointAsOf,
  scaleFor,
  timeBounds,
  tooltipColumns,
  type ChartPoint,
  type ChartSeries,
} from '../lib/screenerChart';

const H = 340;

function barSlot(points: ChartPoint[], t0: number, t1: number, inner: number): number {
  if (points.length < 2 || !(t1 > t0)) return Math.min(36, inner * 0.045);
  const gaps = points
    .slice(1)
    .map((point, index) => point.t - points[index].t)
    .sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)] || 1;
  return Math.max(5, Math.min(inner * 0.09, (median / (t1 - t0)) * inner * 0.82));
}

function seriesColor(item: ChartSeries): string {
  // Derive from the metric/kind with the frontend palette so cached or
  // server payloads cannot bring back stale series colours.
  if (item.metric.startsWith('Median')) return CHART_MEDIAN;
  if (item.metric === 'OPM') return CHART_OPM;
  if (item.metric === 'NPM') return CHART_NPM;
  if (item.kind === 'bar') return CHART_BAR;
  return CHART_LINE;
}

function roundedBar(x: number, y: number, w: number, h: number): string {
  const r = Math.min(3, w / 2, h / 2);
  if (r <= 0.5) return `M${x},${y} h${w} v${h} h${-w} Z`;
  return `M${x},${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} H${x} Z`;
}

export default function ScreenerChartPlot({ series }: { series: ChartSeries[] }) {
  const metricKey = series.map((item) => item.metric).join('|');
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [hover, setHover] = useState<{ t: number; x: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const [chartW, setChartW] = useState(1000);

  // Draw at true pixel size so tick labels render at their CSS font size
  // instead of being squashed by a fixed viewBox.
  useLayoutEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    setChartW(el.clientWidth || 1000);
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setChartW(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = Math.max(320, chartW);
  const PAD = { l: W < 560 ? 64 : 78, r: W < 560 ? 58 : 68, t: 16, b: 42 };

  useEffect(() => {
    setHidden(new Set());
    setHover(null);
  }, [metricKey]);

  const visible = useMemo(() => series.filter((item) => !hidden.has(item.metric)), [series, hidden]);
  const bounds = useMemo(() => timeBounds(visible), [visible]);
  const leftScale = useMemo(() => scaleFor(visible, 'left'), [visible]);
  const rightScale = useMemo(() => scaleFor(visible, 'right'), [visible]);
  const bars = visible
    .filter((item) => item.kind === 'bar')
    .map((item) => ({ ...item, points: collapseClosePoints(item.points, 14 * 86_400_000) }));
  const slot = bounds ? barSlot(bars[0]?.points ?? [], bounds.t0, bounds.t1, W - PAD.l - PAD.r) : 8;
  const inset = slot / 2 + 2;

  const xOf = (t: number): number => {
    if (!bounds) return PAD.l;
    const inner = W - PAD.l - PAD.r - inset * 2;
    return PAD.l + inset + ((t - bounds.t0) / (bounds.t1 - bounds.t0)) * inner;
  };
  const yOf = (v: number, scale: { min: number; max: number }): number => {
    const ih = H - PAD.t - PAD.b;
    return PAD.t + ih - ((v - scale.min) / (scale.max - scale.min || 1)) * ih;
  };

  const anchor = visible.find((item) => item.kind === 'line') ?? visible.find((item) => item.kind === 'bar') ?? null;
  const columns = hover ? tooltipColumns(visible, hover.t) : [];
  const grid = rightScale ?? leftScale;

  useLayoutEffect(() => {
    const tip = tipRef.current;
    const main = mainRef.current;
    if (!tip || !main || !hover) return;
    const width = main.clientWidth;
    const tipWidth = tip.offsetWidth;
    const center = (hover.x / W) * width;
    const left = Math.max(8, Math.min(width - tipWidth - 8, center - tipWidth / 2));
    tip.style.left = `${left}px`;
  }, [hover, columns.length]);

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || !bounds || !anchor) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const vx = ((event.clientX - rect.left) / rect.width) * W;
    const inner = W - PAD.l - PAD.r - inset * 2;
    const frac = (vx - PAD.l - inset) / inner;
    const t = bounds.t0 + Math.min(1, Math.max(0, frac)) * (bounds.t1 - bounds.t0);
    const point = nearestPoint(anchor.points, t);
    if (!point) return;
    setHover({ t: point.t, x: xOf(point.t) });
  };

  const leftTitle = axisTitle(visible, 'left');
  const rightTitle = axisTitle(visible, 'right');
  const dates = bounds ? axisDates(bounds.t0, bounds.t1, W < 560 ? 4 : W < 1300 ? 6 : 8) : [];
  const plotBottom = H - PAD.b;

  return (
    <div className="sc-block">
      <div className="sc-chart">
        {leftTitle ? <div className="sc-side">{leftTitle}</div> : null}
        <div className="sc-main" ref={mainRef}>
          {hover && columns.length > 0 && (
            <div className="sc-tip" ref={tipRef} role="status">
              <div className="sc-tip-col">
                <span>{formatTooltipDate(hover.t)}</span>
                <b>
                  {columns[0].label} {columns[0].value}
                </b>
              </div>
              {columns.slice(1).map((column) => (
                <div className="sc-tip-col" key={column.label}>
                  <span>{column.label}</span>
                  <b>{column.value}</b>
                </div>
              ))}
            </div>
          )}
          {!visible.length ? (
            <div className="fc-empty">Turn a series back on to see the chart.</div>
          ) : !bounds ? (
            <div className="fc-empty">Not enough points in this range.</div>
          ) : (
            <svg
              ref={svgRef}
              className="sc-svg"
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label={series.map((item) => item.label).join(', ')}
              onPointerMove={onPointerMove}
              onPointerLeave={() => setHover(null)}
            >
              {grid?.ticks.map((tick) => (
                <line
                  key={`g-${tick}`}
                  x1={PAD.l}
                  x2={W - PAD.r}
                  y1={yOf(tick, grid)}
                  y2={yOf(tick, grid)}
                  className="sc-grid"
                />
              ))}
              {leftScale?.ticks.map((tick) => (
                <text key={`l-${tick}`} x={PAD.l - 8} y={yOf(tick, leftScale) + 4} textAnchor="end" className="sc-tick">
                  {formatAxisNumber(tick)}
                </text>
              ))}
              {rightScale?.ticks.map((tick) =>
                tick === 0 && leftScale?.min === 0 ? null : (
                  <text key={`r-${tick}`} x={W - PAD.r + 8} y={yOf(tick, rightScale) + 4} className="sc-tick">
                    {formatAxisNumber(tick)}
                  </text>
                ),
              )}
              {dates.map((t, index) => (
                <text
                  key={`d-${t}`}
                  x={xOf(t)}
                  y={H - 10}
                  textAnchor={index === 0 ? 'start' : index === dates.length - 1 ? 'end' : 'middle'}
                  className="sc-tick"
                >
                  {formatAxisDate(t)}
                </text>
              ))}
              <line x1={PAD.l} x2={W - PAD.r} y1={plotBottom} y2={plotBottom} className="sc-axis" />
              {bars.map((item) =>
                item.points.map((point) => {
                  if (!leftScale) return null;
                  const baseline = Math.min(
                    leftScale.max,
                    Math.max(leftScale.min, point.v >= 0 ? Math.max(leftScale.min, 0) : 0),
                  );
                  const y = yOf(point.v, leftScale);
                  const base = yOf(baseline, leftScale);
                  const top = Math.min(y, base);
                  const height = Math.max(1, Math.abs(base - y));
                  const active = hover != null && pointAsOf(item.points, hover.t)?.t === point.t;
                  return (
                    <path
                      key={`${item.metric}-${point.t}`}
                      d={roundedBar(xOf(point.t) - slot / 2, top, slot, height)}
                      fill={active ? CHART_BAR_ACTIVE : seriesColor(item)}
                    />
                  );
                }),
              )}
              {visible
                .filter((item) => item.kind === 'median' || item.kind === 'line')
                .sort((a, b) => (a.kind === 'median' ? 0 : 1) - (b.kind === 'median' ? 0 : 1))
                .map((item) => {
                  const scale = item.axis === 'left' ? leftScale : rightScale;
                  if (!scale || item.points.length < 2) return null;
                  const d = item.points
                    .map(
                      (point, index) =>
                        `${index === 0 ? 'M' : 'L'}${xOf(point.t).toFixed(1)},${yOf(point.v, scale).toFixed(1)}`,
                    )
                    .join(' ');
                  return (
                    <path
                      key={item.metric}
                      d={d}
                      fill="none"
                      stroke={seriesColor(item)}
                      strokeWidth={item.kind === 'median' ? 2 : 2.5}
                      strokeDasharray={item.kind === 'median' ? '5 4' : undefined}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  );
                })}
              {hover &&
                visible.map((item) => {
                  if (item.kind === 'bar' || item.kind === 'median') return null;
                  const scale = item.axis === 'left' ? leftScale : rightScale;
                  const point = pointAsOf(item.points, hover.t);
                  if (!scale || !point) return null;
                  return (
                    <circle
                      key={`dot-${item.metric}`}
                      cx={xOf(point.t)}
                      cy={yOf(point.v, scale)}
                      r={5}
                      fill={seriesColor(item)}
                      stroke="var(--panel)"
                      strokeWidth={1.5}
                    />
                  );
                })}
              {hover && <line x1={hover.x} x2={hover.x} y1={PAD.t} y2={plotBottom} className="sc-cross" />}
            </svg>
          )}
        </div>
        {rightTitle ? <div className="sc-side">{rightTitle}</div> : null}
      </div>
      <div className="sc-legend">
        {series.map((item) => {
          const off = hidden.has(item.metric);
          return (
            <button
              key={item.metric}
              type="button"
              className={off ? 'is-off' : ''}
              aria-pressed={!off}
              onClick={() => {
                setHidden((current) => {
                  const next = new Set(current);
                  if (next.has(item.metric)) next.delete(item.metric);
                  else next.add(item.metric);
                  return next;
                });
              }}
            >
              <i
                data-kind={item.kind}
                style={
                  item.kind === 'median'
                    ? { borderTop: `2px dashed ${seriesColor(item)}`, background: 'transparent' }
                    : { background: seriesColor(item) }
                }
              />
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
