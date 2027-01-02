import { useEffect, useMemo, useState } from 'react';
import { loadRevenueGeography, type RevenueGeographyEntry, type RevenueGeographyPart } from '../lib/revenueGeography';

const MAX_SLICES = 8;
const SLICE_COLORS = [
  'var(--accent)',
  'var(--accent2)',
  'color-mix(in srgb, var(--accent) 58%, var(--panel))',
  'color-mix(in srgb, var(--accent2) 62%, var(--panel))',
  'var(--muted)',
  'var(--dim)',
  'color-mix(in srgb, var(--accent) 32%, var(--panel))',
  'color-mix(in srgb, var(--accent2) 36%, var(--panel))',
];

const SIZE = 148;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RADIUS = 64;

function sliceColor(index: number): string {
  return SLICE_COLORS[index % SLICE_COLORS.length];
}

function groupParts(parts: RevenueGeographyPart[]): RevenueGeographyPart[] {
  const sorted = parts
    .filter((part) => part.pct > 0)
    .map((part) => ({ label: part.label.trim(), pct: part.pct }))
    .sort((a, b) => b.pct - a.pct || a.label.localeCompare(b.label));
  if (sorted.length <= MAX_SLICES) return sorted;
  const head = sorted.slice(0, MAX_SLICES - 1);
  const tail = sorted.slice(MAX_SLICES - 1);
  const pct = Math.round(tail.reduce((sum, part) => sum + part.pct, 0) * 100) / 100;
  return [...head, { label: 'Other countries', pct }];
}

function arcPath(start: number, end: number): string {
  const x1 = CX + RADIUS * Math.cos(start);
  const y1 = CY + RADIUS * Math.sin(start);
  const x2 = CX + RADIUS * Math.cos(end);
  const y2 = CY + RADIUS * Math.sin(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${CX} ${CY} L ${x1.toFixed(3)} ${y1.toFixed(3)} A ${RADIUS} ${RADIUS} 0 ${large} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`;
}

function periodLabel(period: string | null): string {
  if (!period) return 'Latest reported';
  return /^FY/i.test(period) ? period : `FY${period}`;
}

/** Geographic revenue split as a pie chart in the stock overview right rail. */
export default function RevenueByCountryPanel({ symbol }: { symbol: string }) {
  const [loading, setLoading] = useState(true);
  const [entry, setEntry] = useState<RevenueGeographyEntry | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setEntry(null);
    loadRevenueGeography(symbol)
      .then((data) => {
        if (!live) return;
        setEntry(data);
        setLoading(false);
      })
      .catch(() => {
        if (!live) return;
        setEntry(null);
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  const parts = useMemo(() => groupParts(entry?.parts ?? []), [entry]);
  if (loading) return null;

  const summary = parts.map((part) => `${part.label} ${part.pct.toFixed(1)}%`).join(', ');
  let angle = -Math.PI / 2;

  return (
    <section className="panel ov-geo-panel" aria-label="Revenue by country">
      <div className="panel-title">
        <h3>Revenue by country</h3>
        <span className="hint">{periodLabel(entry?.period ?? null)} · share of revenue</span>
      </div>
      {parts.length === 0 ? (
        <p className="geo-empty">No country-level revenue split is reported for this company.</p>
      ) : (
        <div className="geo-layout">
          <svg
            className="geo-pie"
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            width={SIZE}
            height={SIZE}
            role="img"
            aria-label={`Revenue by country: ${summary}`}
          >
            <title>Revenue by country: {summary}</title>
            {parts.length === 1 || parts[0].pct >= 99.95 ? (
              <circle cx={CX} cy={CY} r={RADIUS} fill={sliceColor(0)}>
                <title>
                  {parts[0].label}: {parts[0].pct.toFixed(1)}%
                </title>
              </circle>
            ) : (
              parts.map((part, index) => {
                const sweep = (part.pct / 100) * Math.PI * 2;
                const start = angle;
                const end = start + sweep;
                angle = end;
                return (
                  <path key={`${part.label}-${index}`} d={arcPath(start, end)} fill={sliceColor(index)}>
                    <title>
                      {part.label}: {part.pct.toFixed(1)}%
                    </title>
                  </path>
                );
              })
            )}
          </svg>
          <ul className="geo-legend">
            {parts.map((part, index) => (
              <li key={`${part.label}-${index}`}>
                <i style={{ background: sliceColor(index) }} aria-hidden="true" />
                <span className="geo-name">{part.label}</span>
                <b>{part.pct.toFixed(1)}%</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
