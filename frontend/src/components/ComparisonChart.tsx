import { useEffect, useId, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { fetchWithTimeout } from '../api';
import { compareManySeries, correlationLabel, type MultiComparedSeries } from '../lib/chartCompare';
import type { HistoryRow } from '../types';

export type CompareRange = '6mo' | '1y' | '3y' | '5y';

export interface ComparisonSubject {
  name: string;
  symbol: string;
  global?: boolean;
}

const RANGE_LABEL: Record<CompareRange, string> = { '6mo': '6M', '1y': '1Y', '3y': '3Y', '5y': '5Y' };
const DEFAULT_RANGES: CompareRange[] = ['6mo', '1y', '3y', '5y'];
/** Stock is cobalt; each linked commodity gets its own token colour. */
export const SERIES_COLORS = ['var(--accent)', 'var(--amber)', 'var(--accent2)', 'var(--up)', 'var(--muted)'];
const cache = new Map<string, Promise<HistoryRow[]>>();

function loadRows(subject: ComparisonSubject, range: CompareRange): Promise<HistoryRow[]> {
  const key = `${subject.symbol}:${range}:${subject.global ? 'g' : 'i'}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const task = fetchWithTimeout(
    `/api/chart?symbol=${encodeURIComponent(subject.symbol)}&range=${range}${subject.global ? '&global=1' : ''}`,
    { cache: 'no-store' },
    20_000,
  )
    .then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { rows?: HistoryRow[] };
      return (body.rows ?? []).filter((row) => Number.isFinite(row?.t) && Number.isFinite(row?.c) && row.c > 0);
    })
    .catch((error) => {
      cache.delete(key);
      throw error;
    });
  cache.set(key, task);
  return task;
}

function fmtValue(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1000) return value.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  if (Math.abs(value) >= 10) return value.toFixed(2);
  return value.toFixed(3);
}

function fmtSignedPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}%`;
}

function axisDate(iso: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  return `${months[Number(match[2]) - 1]} '${match[1].slice(2)}`;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 100];
  if (Math.abs(max - min) < 0.01) {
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
    ticks.push(value);
    if (value >= max) break;
  }
  return ticks;
}

export default function ComparisonChart({
  primary,
  secondary,
  secondaries,
  initialRange = '1y',
  ranges = DEFAULT_RANGES,
  compact = false,
  minimal = false,
}: {
  primary: ComparisonSubject;
  /** Single comparison series (kept for existing two-series callers). */
  secondary?: ComparisonSubject;
  /** Multiple comparison series drawn on the same chart with distinct colours. */
  secondaries?: ComparisonSubject[];
  initialRange?: CompareRange;
  ranges?: CompareRange[];
  compact?: boolean;
  /** Chart only, no correlation/return stats or explanatory note. */
  minimal?: boolean;
}) {
  const extras = secondaries ?? (secondary ? [secondary] : []);
  const subjects = [primary, ...extras];
  const subjectKey = subjects.map((subject) => `${subject.symbol}:${subject.global ? 'g' : 'i'}`).join('|');
  const [range, setRange] = useState<CompareRange>(initialRange);
  const [view, setView] = useState<MultiComparedSeries | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [hover, setHover] = useState<number | null>(null);
  const areaGradId = `cmp-area-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  useEffect(() => {
    setRange(initialRange);
  }, [subjectKey, initialRange]);

  useEffect(() => {
    if (subjects.length < 2) {
      setView(null);
      setStatus('error');
      return;
    }
    let live = true;
    setStatus('loading');
    setView(null);
    setHover(null);
    Promise.all(subjects.map((subject) => loadRows(subject, range)))
      .then((rows) => {
        if (!live) return;
        const compared = compareManySeries(rows);
        setView(compared);
        setStatus(compared ? 'ready' : 'error');
      })
      .catch(() => {
        if (!live) return;
        setView(null);
        setStatus('error');
      });
    return () => {
      live = false;
    };
    // subjectKey captures every subject's symbol/global flag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectKey, range]);

  const geometry = useMemo(() => {
    if (!view || view.points.length < 2 || view.points[0].values.length !== subjects.length) return null;
    const w = compact ? 360 : 700;
    const h = compact ? 190 : 250;
    const pad = compact ? { l: 34, r: 10, t: 12, b: 22 } : { l: 42, r: 14, t: 14, b: 24 };
    const values = view.points.flatMap((point) => point.values);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const padValue = Math.max((maxValue - minValue) * 0.08, 0.5);
    const ticks = niceTicks(minValue - padValue, maxValue + padValue, 4);
    const min = ticks[0];
    const max = ticks[ticks.length - 1];
    const x = (index: number) =>
      pad.l + (view.points.length <= 1 ? 0 : (index / (view.points.length - 1)) * (w - pad.l - pad.r));
    const y = (value: number) => pad.t + (1 - (value - min) / (max - min || 1)) * (h - pad.t - pad.b);
    const path = (seriesIndex: number) =>
      view.points
        .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.values[seriesIndex]).toFixed(1)}`)
        .join(' ');
    const labelIndices = [...new Set([0, Math.floor((view.points.length - 1) / 3), Math.floor(((view.points.length - 1) * 2) / 3), view.points.length - 1])];
    return { w, h, pad, ticks, x, y, path, labelIndices, min, max };
  }, [view, compact, subjects.length]);

  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!geometry || !view) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const xPx = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * geometry.w;
    const ratio = Math.min(1, Math.max(0, (xPx - geometry.pad.l) / (geometry.w - geometry.pad.l - geometry.pad.r)));
    setHover(Math.round(ratio * (view.points.length - 1)));
  };

  return (
    <div className={`cmp${compact ? ' cmp-compact' : ''}`}>
      <div className="cmp-head">
        <div className="cmp-legend">
          {subjects.map((subject, index) => (
            <span key={`${subject.symbol}-${index}`}>
              <i style={{ background: SERIES_COLORS[index % SERIES_COLORS.length] }} />
              {subject.name}
            </span>
          ))}
        </div>
        {ranges.length > 1 && (
          <div className="cmp-ranges" role="group" aria-label="Comparison range">
            {ranges.map((id) => (
              <button
                key={id}
                type="button"
                className={range === id ? 'active' : ''}
                aria-pressed={range === id}
                onClick={() => setRange(id)}
              >
                {RANGE_LABEL[id]}
              </button>
            ))}
          </div>
        )}
      </div>

      {status === 'loading' && <div className="cmp-empty">Loading comparison chart…</div>}
      {status === 'error' && (
        <div className="cmp-empty">
          Price history is not available for this comparison right now.
        </div>
      )}
      {status === 'ready' && view && geometry && (
        <>
          <div className="cmp-chart-wrap">
            <svg
              viewBox={`0 0 ${geometry.w} ${geometry.h}`}
              className="cmp-chart"
              role="img"
              aria-label={`${subjects.map((subject) => subject.name).join(', ')} rebased to 100, ${view.startDate ?? ''} to ${view.endDate ?? ''}`}
              onPointerMove={onMove}
              onPointerLeave={() => setHover(null)}
            >
              <defs>
                <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES_COLORS[0]} stopOpacity="0.16" />
                  <stop offset="65%" stopColor={SERIES_COLORS[0]} stopOpacity="0.03" />
                  <stop offset="100%" stopColor={SERIES_COLORS[0]} stopOpacity="0" />
                </linearGradient>
              </defs>
              {geometry.ticks.map((tick) => (
                <g key={tick}>
                  <line x1={geometry.pad.l} x2={geometry.w - geometry.pad.r} y1={geometry.y(tick)} y2={geometry.y(tick)} className="cmp-grid" />
                  <text x={geometry.pad.l - 6} y={geometry.y(tick) + 3} textAnchor="end" className="cmp-tick">{tick.toFixed(0)}</text>
                </g>
              ))}
              <line x1={geometry.pad.l} x2={geometry.pad.l} y1={geometry.pad.t} y2={geometry.h - geometry.pad.b} className="cmp-axis" />
              <line x1={geometry.pad.l} x2={geometry.w - geometry.pad.r} y1={geometry.h - geometry.pad.b} y2={geometry.h - geometry.pad.b} className="cmp-axis" />
              <path
                d={`${geometry.path(0)} L${geometry.x(view.points.length - 1).toFixed(1)},${(geometry.h - geometry.pad.b).toFixed(1)} L${geometry.x(0).toFixed(1)},${(geometry.h - geometry.pad.b).toFixed(1)} Z`}
                fill={`url(#${areaGradId})`}
                stroke="none"
              />
              {[...subjects.keys()].reverse().map((index) => (
                <path
                  key={`${subjects[index].symbol}-${index}`}
                  d={geometry.path(index)}
                  fill="none"
                  stroke={SERIES_COLORS[index % SERIES_COLORS.length]}
                  strokeWidth={index === 0 ? '2.4' : '2.1'}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
              {view.points.length > 0 && subjects.map((subject, index) => {
                const lastPoint = view.points[view.points.length - 1];
                return (
                  <g key={`end-${subject.symbol}-${index}`}>
                    <circle cx={geometry.x(view.points.length - 1)} cy={geometry.y(lastPoint.values[index])} r="6" fill={SERIES_COLORS[index % SERIES_COLORS.length]} opacity="0.14" />
                    <circle cx={geometry.x(view.points.length - 1)} cy={geometry.y(lastPoint.values[index])} r="3.2" fill={SERIES_COLORS[index % SERIES_COLORS.length]} stroke="var(--panel)" strokeWidth="1.6" />
                  </g>
                );
              })}
              {geometry.labelIndices.map((index) => (
                <text key={index} x={geometry.x(index)} y={geometry.h - 6} textAnchor={index === 0 ? 'start' : index === view.points.length - 1 ? 'end' : 'middle'} className="cmp-tick">
                  {axisDate(view.points[index].date)}
                </text>
              ))}
              {hover !== null && view.points[hover] && (
                <>
                  <line x1={geometry.x(hover)} x2={geometry.x(hover)} y1={geometry.pad.t} y2={geometry.h - geometry.pad.b} className="cmp-guide" />
                  {subjects.map((subject, index) => (
                    <circle
                      key={`${subject.symbol}-${index}`}
                      cx={geometry.x(hover)}
                      cy={geometry.y(view.points[hover].values[index])}
                      r="3.3"
                      fill={SERIES_COLORS[index % SERIES_COLORS.length]}
                      stroke="var(--panel)"
                      strokeWidth="1.2"
                    />
                  ))}
                </>
              )}
            </svg>
            {hover !== null && view.points[hover] && (
              <div
                className="cmp-tip"
                style={{ left: `${Math.min(78, Math.max(22, (geometry.x(hover) / geometry.w) * 100))}%` }}
              >
                <b>{view.points[hover].date}</b>
                {subjects.map((subject, index) => (
                  <span key={`${subject.symbol}-${index}`}>
                    <i style={{ background: SERIES_COLORS[index % SERIES_COLORS.length] }} />
                    {subject.name} <strong>{fmtValue(view.points[hover].raw[index])}</strong>{' '}
                    <small>({view.points[hover].values[index].toFixed(1)})</small>
                  </span>
                ))}
              </div>
            )}
          </div>
          {!minimal && (
            <>
              <div className="cmp-stats">
                {subjects.slice(1).map((subject, offset) => {
                  const correlation = view.correlations[offset + 1] ?? null;
                  return (
                    <span key={`${subject.symbol}-corr`} className="cmp-stat">
                      <small>
                        Correlation {RANGE_LABEL[range]}
                        {subjects.length > 2 ? ` · ${subject.name}` : ''}
                      </small>
                      <b className={(correlation ?? 0) >= 0 ? 'up' : 'down'}>
                        {correlation != null ? `${correlation >= 0 ? '+' : '−'}${Math.abs(correlation).toFixed(2)}` : '—'}
                      </b>
                      <small>{correlationLabel(correlation)}</small>
                    </span>
                  );
                })}
                {subjects.map((subject, index) => (
                  <span key={`${subject.symbol}-ret`} className="cmp-stat">
                    <small>
                      {RANGE_LABEL[range]} return · {subject.name}
                    </small>
                    <b className={(view.returnPct[index] ?? 0) >= 0 ? 'up' : 'down'}>
                      {fmtSignedPct(view.returnPct[index] ?? null)}
                    </b>
                  </span>
                ))}
              </div>
              <p className="cmp-note">
                All series rebased to 100 at {view.startDate ?? 'the start'}. Correlation uses same-date % returns; it is
                descriptive, not a forecast.
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}
