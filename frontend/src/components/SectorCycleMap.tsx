import { useMemo, useState } from 'react';
import type { SectorAnalysis } from '../lib/sectorAnalysis';
import type { QuadrantId, SectorFundamentalsArtifact } from '../lib/sectorFundamentals';
import { cleanSectorName, regimeLabel, regimeOf } from '../lib/sectorBoard';
import { crSigned } from '../lib/sectorDisplay';

type CycleMapMode = 'technical' | 'combined';

interface Point {
  slug: string;
  label: string;
  rs: number;
  mom: number;
  quadrant: QuadrantId;
  rotationScore: number;
  weight: number;
  tail: { rs: number; mom: number }[];
  tooltip: string;
}

const QUAD_ORDER: QuadrantId[] = ['leading', 'improving', 'weakening', 'lagging'];

function smooth(values: number[], alpha = 0.45): number[] {
  if (!values.length) return [];
  let e = values[0];
  return values.map((value) => {
    e = e + alpha * (value - e);
    return e;
  });
}

export default function SectorCycleMap({
  analysis,
  pulse,
  mode,
  onSelect,
}: {
  analysis: SectorAnalysis;
  pulse?: SectorFundamentalsArtifact | null;
  mode: CycleMapMode;
  onSelect: (slug: string) => void;
}) {
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const pulseBySlug = useMemo(() => {
    const map = new Map<string, SectorFundamentalsArtifact['sectors'][number]>();
    for (const row of pulse?.sectors ?? []) map.set(row.slug, row);
    return map;
  }, [pulse]);

  const W = 980;
  const H = 540;
  const pad = { l: 54, r: 24, t: 28, b: 48 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (v: number) => pad.l + ((Math.max(-100, Math.min(100, v)) + 100) / 200) * iw;
  const y = (v: number) => pad.t + ih - ((Math.max(-100, Math.min(100, v)) + 100) / 200) * ih;

  const trailDates = useMemo(() => analysis.history.dates.slice(-10), [analysis.history.dates]);

  const points: Point[] = useMemo(
    () =>
      analysis.sectors.map((sector) => {
        const row = pulseBySlug.get(sector.slug);
        const quadrant = (row?.technical.quadrant ?? regimeOf(sector)) as QuadrantId;
        const rotationScore = row?.technical.rotationScore ?? sector.rotationScore;
        const weight =
          mode === 'combined' && row
            ? row.combinedScore
            : Math.max(0, Math.min(100, 50 + rotationScore / 2));
        const tail: { rs: number; mom: number }[] = trailDates.flatMap((date) => {
          const snapshot = analysis.history.snapshots[date]?.[sector.slug];
          return snapshot ? [{ rs: snapshot.rs, mom: snapshot.mom }] : [];
        });
        const label = cleanSectorName(sector.name);
        const tooltip =
          mode === 'combined' && row
            ? `${label} · Combined ${row.combinedScore}/100 · ${regimeLabel(quadrant)} · Fundamentals ${row.fundamentalScore} · Demand ${row.demandScore} · 1M flow ${crSigned(row.flows.net1mCr)}`
            : `${label} · ${regimeLabel(quadrant)} · RS ${Math.round(sector.rsScore)} · Momentum ${Math.round(sector.momentumScore)} · Score ${Math.round(rotationScore)}`;
        return {
          slug: sector.slug,
          label,
          rs: sector.rsScore,
          mom: sector.momentumScore,
          quadrant,
          rotationScore,
          weight,
          tail,
          tooltip,
        };
      }),
    [analysis, mode, pulseBySlug, trailDates],
  );

  const labelPosition = (point: Point) => {
    const cx = x(point.rs);
    const cy = y(point.mom);
    const width = point.label.length * 6.2 + 4;
    const flip = cx > W - pad.r - width - 16;
    return {
      x: flip ? cx - 9 : cx + 9,
      y: Math.min(H - pad.b - 4, Math.max(pad.t + 14, cy + 4)),
      anchor: (flip ? 'end' : 'start') as 'end' | 'start',
      width,
    };
  };

  // Greedy label placement: strongest names get labels first and overlapping
  // labels are skipped, while hover/focus always reveals the active label.
  const labelSet = useMemo(() => {
    const placed: { x1: number; x2: number; y1: number; y2: number }[] = [];
    const out = new Set<string>();
    const ordered = [...points].sort((a, b) => b.weight - a.weight);
    for (const point of ordered) {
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
  }, [points]);

  return (
    <div className="secv-cycle-map">
      <div className="sec-rrg-scroll">
        <svg
          className="sec-rrg secv-cycle-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="group"
          aria-label={
            mode === 'combined'
              ? 'Sector cycle map showing combined score on the technical rotation quadrants'
              : 'Relative rotation graph of sectors'
          }
        >
          <rect className="secv-rrg-bg improving" x={pad.l} y={pad.t} width={iw / 2} height={ih / 2} />
          <rect className="secv-rrg-bg leading" x={x(0)} y={pad.t} width={iw / 2} height={ih / 2} />
          <rect className="secv-rrg-bg weakening" x={x(0)} y={y(0)} width={iw / 2} height={ih / 2} />
          <rect className="secv-rrg-bg lagging" x={pad.l} y={y(0)} width={iw / 2} height={ih / 2} />

          {[-100, -50, 0, 50, 100].map((tick) => (
            <g key={`x${tick}`}>
              <line
                x1={x(tick)}
                x2={x(tick)}
                y1={pad.t}
                y2={pad.t + ih}
                stroke={tick === 0 ? 'var(--line2)' : 'var(--line)'}
                strokeWidth={tick === 0 ? 1.4 : 0.8}
              />
              <text x={x(tick)} y={H - 22} textAnchor="middle" className="sec-rrg-tick">
                {tick}
              </text>
            </g>
          ))}
          {[-100, -50, 0, 50, 100].map((tick) => (
            <g key={`y${tick}`}>
              <line
                x1={pad.l}
                x2={pad.l + iw}
                y1={y(tick)}
                y2={y(tick)}
                stroke={tick === 0 ? 'var(--line2)' : 'var(--line)'}
                strokeWidth={tick === 0 ? 1.4 : 0.8}
              />
              <text x={pad.l - 9} y={y(tick) + 4} textAnchor="end" className="sec-rrg-tick">
                {tick}
              </text>
            </g>
          ))}

          <text x={pad.l + 12} y={pad.t + 20} className="sec-rrg-quad">
            {regimeLabel('improving')}
          </text>
          <text x={pad.l + iw - 12} y={pad.t + 20} textAnchor="end" className="sec-rrg-quad">
            {regimeLabel('leading')}
          </text>
          <text x={pad.l + 12} y={pad.t + ih - 12} className="sec-rrg-quad">
            {regimeLabel('lagging')}
          </text>
          <text x={pad.l + iw - 12} y={pad.t + ih - 12} textAnchor="end" className="sec-rrg-quad">
            {regimeLabel('weakening')}
          </text>
          <text x={pad.l + iw / 2} y={H - 3} textAnchor="middle" className="sec-rrg-axis">
            Relative strength
          </text>
          <text
            transform={`translate(15 ${pad.t + ih / 2}) rotate(-90)`}
            textAnchor="middle"
            className="sec-rrg-axis"
          >
            Momentum
          </text>

          {points.map((point) => {
            if (point.tail.length < 2) return null;
            const rsSm = smooth(point.tail.map((item) => item.rs));
            const momSm = smooth(point.tail.map((item) => item.mom));
            const back = Math.min(5, rsSm.length - 1);
            const cx = x(point.rs);
            const cy = y(point.mom);
            const dx = cx - x(rsSm[rsSm.length - 1 - back]);
            const dy = cy - y(momSm[momSm.length - 1 - back]);
            const len = Math.hypot(dx, dy);
            if (len < 3) return null;
            const ux = dx / len;
            const uy = dy / len;
            const tail = Math.min(22, Math.max(8, len * 0.55));
            return (
              <g key={`tail-${point.slug}`} opacity="0.55">
                <line
                  className={`secv-rrg-tail ${point.quadrant}`}
                  x1={cx - ux * tail}
                  y1={cy - uy * tail}
                  x2={cx}
                  y2={cy}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle
                  className={`secv-rrg-tail-dot ${point.quadrant}`}
                  cx={cx - ux * tail}
                  cy={cy - uy * tail}
                  r="2"
                />
              </g>
            );
          })}

          {[...points]
            .sort((a, b) => a.weight - b.weight)
            .map((point) => {
              const active = activeSlug === point.slug;
              const radius = 3.5 + (Math.max(0, Math.min(100, point.weight)) / 100) * 3.5 + (active ? 1.4 : 0);
              const cx = x(point.rs);
              const cy = y(point.mom);
              const showLabel = labelSet.has(point.slug) || active;
              return (
                <g
                  key={point.slug}
                  className="sec-rrg-point secv-rrg-point"
                  role="button"
                  tabIndex={0}
                  aria-label={point.tooltip}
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
                  <title>{point.tooltip}</title>
                  <circle
                    className={`sec-rrg-dot secv-rrg-dot ${point.quadrant}`}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    stroke="var(--panel)"
                    strokeWidth="1.6"
                  />
                  {showLabel && (
                    <text
                      x={labelPosition(point).x}
                      y={labelPosition(point).y}
                      textAnchor={labelPosition(point).anchor}
                      className={`sec-rrg-label ${point.quadrant}`}
                    >
                      {point.label}
                    </text>
                  )}
                </g>
              );
            })}
        </svg>
      </div>
      <div className="secv-rrg-legend">
        {QUAD_ORDER.map((quadrant) => (
          <span key={quadrant}>
            <i className={`secv-qdot ${quadrant}`} /> {regimeLabel(quadrant)}
          </span>
        ))}
        <span className="secv-legend-hint">
          Colour = price quadrant · Dot size = {mode === 'combined' ? 'combined score' : 'rotation score'} · Tail = last 5 sessions
        </span>
      </div>
    </div>
  );
}
