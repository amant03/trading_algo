import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { MarginReactionPoint } from '../lib/costStory';

const MARGIN_COLOR = 'var(--accent2)';
const STOCK_COLOR = 'var(--accent)';

function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 100];
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = (max - min) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(Math.max(span, 1e-9)));
  const norm = span / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let value = lo; ticks.length < 8; value += step) {
    ticks.push(Number(value.toFixed(10)));
    if (value >= max) break;
  }
  return ticks;
}

function shortPeriod(label: string): string {
  const match = label.match(/^([A-Z][a-z]{2})\s+(\d{4})$/);
  return match ? `${match[1]} '${match[2].slice(2)}` : label;
}

function nearestIndex(clientX: number, rect: DOMRect, width: number, centers: number[]): number {
  const x = ((clientX - rect.left) / Math.max(rect.width, 1)) * width;
  let best = 0;
  let bestDiff = Infinity;
  centers.forEach((center, index) => {
    const diff = Math.abs(center - x);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = index;
    }
  });
  return best;
}

/** Dual-axis line chart: reported operating margin vs share price by fiscal year. */
export default function MarginReactionChart({
  points,
  symbol,
}: {
  points: MarginReactionPoint[];
  symbol: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const w = 360;
  const h = 186;
  const pad = { l: 34, r: 36, t: 14, b: 24 };

  const opms = points.map((point) => point.opm);
  const indexes = points.map((point) => point.stockIndex);
  const marginTicks = niceTicks(Math.min(...opms) - 1, Math.max(...opms) + 1, 4);
  const indexTicks = niceTicks(Math.min(...indexes) * 0.95, Math.max(...indexes) * 1.05, 4);
  const marginMin = marginTicks[0];
  const marginMax = marginTicks[marginTicks.length - 1];
  const indexMin = indexTicks[0];
  const indexMax = indexTicks[indexTicks.length - 1];

  const x = (index: number) =>
    points.length <= 1
      ? (pad.l + (w - pad.r)) / 2
      : pad.l + (index / (points.length - 1)) * (w - pad.l - pad.r);
  const yMargin = (value: number) =>
    pad.t + (1 - (value - marginMin) / (marginMax - marginMin || 1)) * (h - pad.t - pad.b);
  const yIndex = (value: number) =>
    pad.t + (1 - (value - indexMin) / (indexMax - indexMin || 1)) * (h - pad.t - pad.b);
  const pathFor = (accessor: (point: MarginReactionPoint) => number, yScale: (value: number) => number) =>
    points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${yScale(accessor(point)).toFixed(1)}`)
      .join(' ');
  const centers = points.map((_, index) => x(index));
  const onMove = (event: ReactPointerEvent<SVGSVGElement>) =>
    setHover(nearestIndex(event.clientX, event.currentTarget.getBoundingClientRect(), w, centers));
  const label = `Operating margin and ${symbol} share price by fiscal year, ${points[0]?.label ?? ''} to ${points[points.length - 1]?.label ?? ''}`;
  const hovered = hover != null ? points[hover] : null;

  return (
    <div className="cm-reaction-chart">
      <div className="cm-reaction-legend">
        <span><i style={{ background: MARGIN_COLOR }} />Operating margin</span>
        <span><i style={{ background: STOCK_COLOR }} />Share price (indexed)</span>
      </div>
      <div className="cm-reaction-wrap">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="cm-reaction-svg"
          role="img"
          aria-label={label}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <title>{label}</title>
          {marginTicks.map((tick) => (
            <g key={`m-${tick}`}>
              <line x1={pad.l} x2={w - pad.r} y1={yMargin(tick)} y2={yMargin(tick)} className="ov-grid" />
              <text x={pad.l - 5} y={yMargin(tick) + 3} textAnchor="end" className="ov-tick">{Math.round(tick)}%</text>
            </g>
          ))}
          {indexTicks.map((tick) => (
            <text key={`i-${tick}`} x={w - pad.r + 5} y={yIndex(tick) + 3} className="ov-tick">
              {Math.round(tick)}
            </text>
          ))}
          <path d={pathFor((point) => point.stockIndex, yIndex)} fill="none" stroke={STOCK_COLOR} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <path d={pathFor((point) => point.opm, yMargin)} fill="none" stroke={MARGIN_COLOR} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {points.map((point, index) => (
            <g key={point.label} opacity={hover == null || hover === index ? 1 : 0.5}>
              <circle cx={x(index)} cy={yIndex(point.stockIndex)} r="2.8" fill={STOCK_COLOR} stroke="var(--panel)" strokeWidth="1.1" />
              <circle cx={x(index)} cy={yMargin(point.opm)} r="2.8" fill={MARGIN_COLOR} stroke="var(--panel)" strokeWidth="1.1" />
            </g>
          ))}
          {hover != null && (
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={h - pad.b} className="cmp-guide" />
          )}
          {points.map((point, index) => (
            <text key={`x-${point.label}`} x={x(index)} y={h - 6} textAnchor="middle" className="ov-tick">
              {shortPeriod(point.label)}
            </text>
          ))}
        </svg>
        {hovered && (
          <div
            className="cm-reaction-tip"
            style={{ left: `${Math.min(78, Math.max(22, (centers[hover as number] / w) * 100))}%` }}
          >
            <b>{hovered.label}</b>
            <span><i style={{ background: MARGIN_COLOR }} />Margin <strong>{hovered.opm.toFixed(1)}%</strong></span>
            {hovered.opmDelta != null && (
              <span className={hovered.opmDelta >= 0 ? 'up' : 'down'}>
                {hovered.opmDelta >= 0 ? '+' : '−'}{Math.abs(hovered.opmDelta).toFixed(1)} pts vs prior year
              </span>
            )}
            <span><i style={{ background: STOCK_COLOR }} />Price index <strong>{hovered.stockIndex.toFixed(0)}</strong></span>
            {hovered.stockReturnPct != null && (
              <span className={hovered.stockReturnPct >= 0 ? 'up' : 'down'}>
                {hovered.stockReturnPct >= 0 ? '+' : '−'}{Math.abs(hovered.stockReturnPct).toFixed(1)}% that year
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
