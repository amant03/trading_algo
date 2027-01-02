import { useMemo, useState } from 'react';
import type { QuadrantId } from '../lib/sectorFundamentals';
import { regimeLabel } from '../lib/sectorBoard';

export interface ScatterPoint {
  slug: string;
  name: string;
  x: number;
  y: number;
  size: number;
  quadrant?: QuadrantId;
  detail?: string;
}

function niceDomain(points: ScatterPoint[]): [number, number] {
  if (!points.length) return [0, 100];
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const all = [...xs, ...ys];
  const min = Math.min(...all);
  const max = Math.max(...all);
  if (min >= 0 && max <= 100) return [0, 100];
  const pad = Math.max(5, (max - min) * 0.12);
  return [Math.floor((min - pad) / 10) * 10, Math.ceil((max + pad) / 10) * 10];
}

export default function SectorScatterChart({
  points,
  xLabel,
  yLabel,
  hint,
  split = true,
  onSelect,
}: {
  points: ScatterPoint[];
  xLabel: string;
  yLabel: string;
  hint: string;
  split?: boolean;
  onSelect: (slug: string) => void;
}) {
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const clean = points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  const domain = useMemo(() => niceDomain(clean), [clean]);
  const [min, max] = domain;
  const W = 640;
  const H = 430;
  const pad = { l: 52, r: 22, t: 24, b: 44 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (value: number) => pad.l + ((Math.max(min, Math.min(max, value)) - min) / (max - min || 1)) * iw;
  const y = (value: number) => pad.t + ih - ((Math.max(min, Math.min(max, value)) - min) / (max - min || 1)) * ih;
  const ticks = Array.from({ length: 5 }, (_, index) => min + ((max - min) / 4) * index);

  const labelPosition = (point: ScatterPoint) => {
    const cx = x(point.x);
    const cy = y(point.y);
    const width = point.name.length * 6.2 + 4;
    const flip = cx > W - pad.r - width - 16;
    return {
      x: flip ? cx - 8 : cx + 8,
      y: Math.min(H - pad.b - 4, Math.max(pad.t + 12, cy + 4)),
      anchor: (flip ? 'end' : 'start') as 'end' | 'start',
      width,
    };
  };

  const labelSet = useMemo(() => {
    const placed: { x1: number; x2: number; y1: number; y2: number }[] = [];
    const out = new Set<string>();
    for (const point of [...clean].sort((a, b) => b.size - a.size)) {
      const pos = labelPosition(point);
      const box =
        pos.anchor === 'end'
          ? { x1: pos.x - pos.width, x2: pos.x, y1: pos.y - 11, y2: pos.y + 3 }
          : { x1: pos.x, x2: pos.x + pos.width, y1: pos.y - 11, y2: pos.y + 3 };
      if (box.x1 < pad.l || box.x2 > W - pad.r || box.y1 < pad.t || box.y2 > H - pad.b) continue;
      if (placed.some((p) => box.x1 < p.x2 && box.x2 > p.x1 && box.y1 < p.y2 && box.y2 > p.y1)) continue;
      placed.push(box);
      out.add(point.slug);
    }
    return out;
  }, [clean, max, min]);

  const mid = min < 50 && max > 50 ? 50 : (min + max) / 2;
  const legendQuadrants = Array.from(
    new Set(clean.map((point) => point.quadrant).filter((quadrant): quadrant is QuadrantId => !!quadrant)),
  );

  return (
    <div className="secv-scatter-chart">
      <div className="secv-scatter-scroll">
        <svg
          className="secv-scatter"
          viewBox={`0 0 ${W} ${H}`}
          role="group"
          aria-label={`${yLabel} by ${xLabel}`}
        >
          {split && (
            <>
              <rect className="secv-scatter-bg high" x={x(mid)} y={pad.t} width={x(max) - x(mid)} height={y(mid) - pad.t} />
              <rect className="secv-scatter-bg" x={pad.l} y={pad.t} width={x(mid) - pad.l} height={y(mid) - pad.t} />
              <rect className="secv-scatter-bg" x={x(mid)} y={y(mid)} width={x(max) - x(mid)} height={pad.t + ih - y(mid)} />
              <rect className="secv-scatter-bg" x={pad.l} y={y(mid)} width={x(mid) - pad.l} height={pad.t + ih - y(mid)} />
            </>
          )}
          {ticks.map((tick) => (
            <g key={`x${tick}`}>
              <line x1={x(tick)} x2={x(tick)} y1={pad.t} y2={pad.t + ih} stroke="var(--line)" strokeWidth="0.8" />
              <text x={x(tick)} y={H - 20} textAnchor="middle" className="secv-scatter-tick">
                {Math.round(tick)}
              </text>
            </g>
          ))}
          {ticks.map((tick) => (
            <g key={`y${tick}`}>
              <line x1={pad.l} x2={pad.l + iw} y1={y(tick)} y2={y(tick)} stroke="var(--line)" strokeWidth="0.8" />
              <text x={pad.l - 9} y={y(tick) + 4} textAnchor="end" className="secv-scatter-tick">
                {Math.round(tick)}
              </text>
            </g>
          ))}
          <line x1={x(mid)} x2={x(mid)} y1={pad.t} y2={pad.t + ih} stroke="var(--line2)" strokeWidth="1.2" />
          <line x1={pad.l} x2={pad.l + iw} y1={y(mid)} y2={y(mid)} stroke="var(--line2)" strokeWidth="1.2" />
          <text x={pad.l + iw / 2} y={H - 3} textAnchor="middle" className="secv-scatter-axis">
            {xLabel}
          </text>
          <text
            transform={`translate(14 ${pad.t + ih / 2}) rotate(-90)`}
            textAnchor="middle"
            className="secv-scatter-axis"
          >
            {yLabel}
          </text>

          {[...clean]
            .sort((a, b) => a.size - b.size)
            .map((point) => {
              const active = activeSlug === point.slug;
              const radius = 4 + (Math.max(0, Math.min(100, point.size)) / 100) * 4 + (active ? 1.4 : 0);
              const cx = x(point.x);
              const cy = y(point.y);
              return (
                <g
                  key={point.slug}
                  className="secv-scatter-point"
                  role="button"
                  tabIndex={0}
                  aria-label={`${point.name}: ${yLabel} ${Math.round(point.y)}, ${xLabel} ${Math.round(point.x)}${point.detail ? `, ${point.detail}` : ''}`}
                  onClick={() => onSelect(point.slug)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(point.slug);
                    }
                  }}
                  onMouseEnter={() => setActiveSlug(point.slug)}
                  onMouseLeave={() => setActiveSlug((current) => (current === point.slug ? null : current))}
                  onFocus={() => setActiveSlug(point.slug)}
                  onBlur={() => setActiveSlug((current) => (current === point.slug ? null : current))}
                >
                  <title>
                    {`${point.name}: ${yLabel} ${Math.round(point.y)}, ${xLabel} ${Math.round(point.x)}${point.detail ? ` · ${point.detail}` : ''}`}
                  </title>
                  <circle
                    className={`secv-scatter-dot ${point.quadrant ?? 'neutral'}`}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    stroke="var(--panel)"
                    strokeWidth="1.6"
                  />
                  {(labelSet.has(point.slug) || active) && (
                    <text
                      x={labelPosition(point).x}
                      y={labelPosition(point).y}
                      textAnchor={labelPosition(point).anchor}
                      className="secv-scatter-label"
                    >
                      {point.name}
                    </text>
                  )}
                </g>
              );
            })}
        </svg>
      </div>
      {legendQuadrants.length > 0 && (
        <div className="secv-rrg-legend">
          {legendQuadrants.map((quadrant) => (
            <span key={quadrant}>
              <i className={`secv-qdot ${quadrant}`} /> {regimeLabel(quadrant)}
            </span>
          ))}
          <span className="secv-legend-hint">Colour = price quadrant</span>
        </div>
      )}
      <p className="secv-chart-hint">{hint}</p>
    </div>
  );
}
