import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  axisTicks,
  axisTitle,
  CHART_BAR,
  CHART_BAR_ACTIVE,
  CHART_LINE,
  CHART_MEDIAN,
  CHART_NPM,
  CHART_OPM,
  collapseClosePoints,
  formatAxisNumber,
  formatTooltipDate,
  formatTooltipNumber,
  nearestPoint,
  pairedScales,
  pointAsOf,
  seriesLabel,
  timeBounds,
  tooltipColumns,
  type ChartPoint,
  type ChartSeries,
} from '../lib/screenerChart';

const DAY_MS = 86_400_000;
/** Advance width of one IBM Plex Mono character at the 11px tick size. */
const TICK_CHAR = 6.6;

function barSlot(points: ChartPoint[], t0: number, t1: number, inner: number): number {
  if (points.length < 2 || !(t1 > t0)) return Math.max(4, Math.min(16, inner * 0.04));
  const gaps = points
    .slice(1)
    .map((point, index) => point.t - points[index].t)
    .sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)] || (t1 - t0) / points.length;
  const px = (median / (t1 - t0)) * inner;
  return Math.max(3, Math.min(18, px * 0.58));
}

function seriesColor(item: ChartSeries): string {
  // Derive from the metric/kind with the frontend palette so cached or
  // server payloads cannot bring back the old purple series colours.
  if (item.metric.startsWith('Median')) return CHART_MEDIAN;
  if (item.metric === 'OPM') return CHART_OPM;
  if (item.metric === 'NPM') return CHART_NPM;
  if (item.kind === 'bar') return CHART_BAR;
  return CHART_LINE;
}

function swatchStyle(item: ChartSeries): CSSProperties {
  const color = seriesColor(item);
  if (item.kind === 'median') return { borderTop: `2px dashed ${color}`, background: 'transparent' };
  return { background: color };
}

function roundedBar(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h / 2);
  if (r <= 0.5) return `M${x},${y} h${w} v${h} h${-w} Z`;
  return `M${x},${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} H${x} Z`;
}

export default function ScreenerChartPlot({ series, showYear = false }: { series: ChartSeries[]; showYear?: boolean }) {
  const metricKey = series.map((item) => item.metric).join('|');
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [hover, setHover] = useState<{ t: number; x: number; y: number | null } | null>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const measure = () => setPlotWidth(Math.floor(el.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setHidden(new Set());
  }, [metricKey]);

  const visible = useMemo(() => series.filter((item) => !hidden.has(item.metric)), [series, hidden]);
  const visibleKey = visible.map((item) => item.metric).join('|');
  const bounds = useMemo(() => timeBounds(visible), [visible]);
  const compact = plotWidth > 0 && plotWidth < 560;
  const targetIntervals = compact ? 4 : 5;
  const scales = useMemo(() => pairedScales(visible, targetIntervals), [visible, targetIntervals]);
  const leftScale = scales.left;
  const rightScale = scales.right;
  const grid = rightScale ?? leftScale;

  useEffect(() => {
    setHover(null);
  }, [visibleKey, bounds]);

  const W = Math.max(220, plotWidth || 720);
  const H = compact ? 236 : W < 720 ? 276 : 300;
  const leftLabels = leftScale?.ticks.map(formatAxisNumber) ?? [];
  const rightLabels = rightScale?.ticks.map(formatAxisNumber) ?? [];
  const labelWidth = (labels: string[]) =>
    labels.reduce((longest, label) => Math.max(longest, label.length), 0) * TICK_CHAR;
  const padL = leftScale ? Math.max(30, Math.ceil(labelWidth(leftLabels)) + 12) : 10;
  const padR = rightScale ? Math.max(26, Math.ceil(labelWidth(rightLabels)) + 12) : 10;
  const padT = 12;
  const plotBottom = H - 26;
  const plotLeft = padL;
  const plotRight = W - padR;

  const bars = visible
    .filter((item) => item.kind === 'bar')
    .map((item) => ({ ...item, points: collapseClosePoints(item.points, 45 * DAY_MS) }));
  const slot = bounds ? barSlot(bars[0]?.points ?? [], bounds.t0, bounds.t1, plotRight - plotLeft) : 8;
  const inset = Math.max(4, slot / 2 + 1);
  const inner = Math.max(1, plotRight - plotLeft - inset * 2);

  const xOf = (t: number): number => {
    if (!bounds) return plotLeft;
    return plotLeft + inset + ((t - bounds.t0) / (bounds.t1 - bounds.t0)) * inner;
  };
  const yOf = (v: number, scale: { min: number; max: number }): number => {
    const ih = plotBottom - padT;
    return padT + ih - ((v - scale.min) / (scale.max - scale.min || 1)) * ih;
  };

  const anchor = visible.find((item) => item.kind === 'line') ?? visible.find((item) => item.kind === 'bar') ?? null;
  const lineItems = visible.filter((item) => item.kind === 'line');
  const fillLines = lineItems.length === 1;
  const gradientId = (item: ChartSeries): string => `sc-fill-${uid}-${item.metric.replace(/[^a-zA-Z0-9]+/g, '-')}`;
  const columns = hover ? tooltipColumns(visible, hover.t) : [];
  const maxTicks = Math.max(3, Math.min(7, Math.floor(inner / (compact ? 68 : 84))));
  const xTicks = bounds ? axisTicks(bounds.t0, bounds.t1, maxTicks, showYear) : [];

  useLayoutEffect(() => {
    const tip = tipRef.current;
    const main = mainRef.current;
    if (!tip || !main || !hover) return;
    const width = main.clientWidth || W;
    const height = main.clientHeight || H;
    const tipWidth = tip.offsetWidth;
    const tipHeight = tip.offsetHeight;
    let left = hover.x + 14;
    if (left + tipWidth > width - 6) left = hover.x - tipWidth - 14;
    left = Math.max(6, Math.min(width - tipWidth - 6, left));
    const preferredTop = hover.y != null ? hover.y - tipHeight / 2 : 8;
    const top = Math.max(4, Math.min(height - tipHeight - 4, preferredTop));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }, [hover, columns.length, W, H]);

  const trackPointer = (event: ReactPointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || !bounds || !anchor) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const vx = ((event.clientX - rect.left) / rect.width) * W;
    const vy = ((event.clientY - rect.top) / rect.height) * H;
    const frac = (vx - plotLeft - inset) / inner;
    const t = bounds.t0 + Math.min(1, Math.max(0, frac)) * (bounds.t1 - bounds.t0);
    const point = nearestPoint(anchor.points, t);
    if (!point) return;
    setHover({ t: point.t, x: xOf(point.t), y: vy });
  };

  const onKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    if (!anchor || !anchor.points.length) return;
    const points = anchor.points;
    const current = hover ? points.findIndex((point) => point.t === hover.t) : points.length - 1;
    let next = current < 0 ? points.length - 1 : current;
    if (event.key === 'ArrowLeft') next = Math.max(0, next - 1);
    else if (event.key === 'ArrowRight') next = Math.min(points.length - 1, next + 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = points.length - 1;
    else if (event.key === 'Escape') {
      setHover(null);
      return;
    } else return;
    event.preventDefault();
    const point = points[next];
    setHover({ t: point.t, x: xOf(point.t), y: null });
  };

  const onFocus = () => {
    if (!anchor || !anchor.points.length) return;
    const point = anchor.points[anchor.points.length - 1];
    setHover((current) => current ?? { t: point.t, x: xOf(point.t), y: null });
  };

  const leftTitle = axisTitle(visible, 'left');
  const rightTitle = axisTitle(visible, 'right');
  const xTickEls = xTicks.flatMap((tick, index) => {
    const x = xOf(tick.t);
    if (x < plotLeft - 0.5 || x > plotRight + 0.5) return [];
    const first = index === 0;
    const last = index === xTicks.length - 1;
    const anchorType = first && x < plotLeft + 18 ? 'start' : last && x > plotRight - 18 ? 'end' : 'middle';
    return [{ ...tick, x, anchor: anchorType as 'start' | 'middle' | 'end' }];
  });

  return (
    <div className="sc-block">
      {leftTitle || rightTitle ? (
        <div className="sc-heads" aria-hidden="true">
          <span>{leftTitle}</span>
          <span>{rightTitle}</span>
        </div>
      ) : null}
      <div className="sc-main" ref={mainRef}>
        {hover && columns.length > 0 && (
          <div className="sc-tip" ref={tipRef} role="status">
            <div className="sc-tip-date">{formatTooltipDate(hover.t)}</div>
            {columns.map((column) => {
              const item = visible.find((seriesItem) => seriesItem.metric === column.metric);
              return (
                <div className="sc-tip-row" key={column.metric}>
                  {item ? <i data-kind={item.kind} style={swatchStyle(item)} /> : null}
                  <span>{column.label}</span>
                  <b>{column.value}</b>
                </div>
              );
            })}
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
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            tabIndex={0}
            aria-label={`${series.map((item) => seriesLabel(item)).join(', ')} history. Use left and right arrow keys to read each point.`}
            onPointerMove={trackPointer}
            onPointerDown={trackPointer}
            onPointerLeave={(event) => {
              if (event.pointerType !== 'touch') setHover(null);
            }}
            onPointerCancel={() => setHover(null)}
            onFocus={onFocus}
            onBlur={() => setHover(null)}
            onKeyDown={onKeyDown}
          >
            {fillLines && (
              <defs>
                {lineItems.map((item) => {
                  const color = seriesColor(item);
                  return (
                    <linearGradient key={item.metric} id={gradientId(item)} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={color} stopOpacity="0.20" />
                      <stop offset="60%" stopColor={color} stopOpacity="0.05" />
                      <stop offset="100%" stopColor={color} stopOpacity="0" />
                    </linearGradient>
                  );
                })}
              </defs>
            )}
            {grid?.ticks.map((tick) => {
              const y = yOf(tick, grid);
              return <line key={`g-${tick}`} x1={plotLeft} x2={plotRight} y1={y} y2={y} className="sc-grid" />;
            })}
            {leftScale?.ticks.map((tick) => (
              <text
                key={`l-${tick}`}
                x={plotLeft - 8}
                y={yOf(tick, leftScale) + 3.5}
                textAnchor="end"
                className="sc-tick"
              >
                {formatAxisNumber(tick)}
              </text>
            ))}
            {rightScale?.ticks.map((tick) =>
              tick === 0 && leftScale?.min === 0 ? null : (
                <text
                  key={`r-${tick}`}
                  x={plotRight + 8}
                  y={yOf(tick, rightScale) + 3.5}
                  textAnchor="start"
                  className="sc-tick"
                >
                  {formatAxisNumber(tick)}
                </text>
              ),
            )}
            {xTickEls.map((tick) => (
              <text key={`x-${tick.t}`} x={tick.x} y={H - 8} textAnchor={tick.anchor} className="sc-tick">
                {tick.label}
              </text>
            ))}
            <line x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} className="sc-axis" />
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
                const area =
                  fillLines && item.kind === 'line'
                    ? `${d} L${xOf(item.points[item.points.length - 1].t).toFixed(1)},${plotBottom} L${xOf(item.points[0].t).toFixed(1)},${plotBottom} Z`
                    : null;
                return (
                  <g key={item.metric}>
                    {area && <path className="sc-area" d={area} fill={`url(#${gradientId(item)})`} />}
                    <path
                      d={d}
                      fill="none"
                      stroke={seriesColor(item)}
                      strokeWidth={item.kind === 'median' ? 1.25 : 2.4}
                      strokeDasharray={item.kind === 'median' ? '5 4' : undefined}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            {visible
              .filter((item) => item.kind === 'line' && item.points.length > 0)
              .map((item) => {
                const scale = item.axis === 'left' ? leftScale : rightScale;
                const last = item.points[item.points.length - 1];
                if (!scale) return null;
                return (
                  <g key={`end-${item.metric}`}>
                    <circle cx={xOf(last.t)} cy={yOf(last.v, scale)} r="7" fill={seriesColor(item)} opacity="0.14" />
                    <circle
                      cx={xOf(last.t)}
                      cy={yOf(last.v, scale)}
                      r="3.4"
                      fill={seriesColor(item)}
                      stroke="var(--panel)"
                      strokeWidth={2}
                    />
                  </g>
                );
              })}
            {hover && <line x1={hover.x} x2={hover.x} y1={padT} y2={plotBottom} className="sc-cross" />}
            {hover &&
              visible.map((item) => {
                if (item.kind === 'bar' || item.kind === 'median') return null;
                const scale = item.axis === 'left' ? leftScale : rightScale;
                const point = pointAsOf(item.points, hover.t);
                if (!scale || !point) return null;
                return (
                  <g key={`dot-${item.metric}`}>
                    <circle cx={xOf(point.t)} cy={yOf(point.v, scale)} r="8" fill={seriesColor(item)} opacity="0.14" />
                    <circle
                      cx={xOf(point.t)}
                      cy={yOf(point.v, scale)}
                      r="4"
                      fill={seriesColor(item)}
                      stroke="var(--panel)"
                      strokeWidth={2}
                    />
                  </g>
                );
              })}
          </svg>
        )}
      </div>
      <div className="sc-legend">
        {series.map((item) => {
          const off = hidden.has(item.metric);
          const latest = item.kind === 'median' ? null : item.points[item.points.length - 1];
          const label = seriesLabel(item);
          return (
            <button
              key={item.metric}
              type="button"
              className={off ? 'is-off' : ''}
              aria-pressed={!off}
              title={`${off ? 'Show' : 'Hide'} ${label}`}
              onClick={() => {
                setHidden((current) => {
                  const next = new Set(current);
                  if (next.has(item.metric)) next.delete(item.metric);
                  else next.add(item.metric);
                  return next;
                });
              }}
            >
              <i data-kind={item.kind} style={swatchStyle(item)} />
              <span className="sc-legend-name">{label}</span>
              {latest && <b className="sc-legend-val">{formatTooltipNumber(latest.v)}</b>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
