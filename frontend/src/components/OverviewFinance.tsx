import { useId, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { StockAnalysis } from '../types';
import { overviewModel, type FlowStep, type YearBar } from '../lib/overviewModel';
import { useBasis } from '../lib/basisContext';

const BLUE = 'var(--accent)';
const TEAL = 'var(--accent2)';
const GREEN = 'var(--up)';
const AMBER = 'var(--amber)';
const RED = 'var(--down)';
const INK = 'var(--text)';
const DIM = 'var(--muted)';

function crLabel(cr: number | null): string {
  if (cr == null || !Number.isFinite(cr)) return '—';
  if (Math.abs(cr) >= 100000) return `${(cr / 100000).toFixed(2)}L Cr`;
  return `${Math.round(cr).toLocaleString('en-IN')} Cr`;
}

function signedCr(v: number): string {
  return v < 0 ? `−${crLabel(Math.abs(v))}` : crLabel(v);
}

/** Short axis label for Rs. Cr values: 45000 -> "45k", 240000 -> "2.4L". */
function axisCr(v: number): string {
  const a = Math.abs(v);
  if (a >= 100000) return `${(v / 100000).toFixed(a >= 1000000 ? 0 : 1)}L`;
  if (a >= 1000) return `${Math.round(v / 1000)}k`;
  return `${Math.round(v)}`;
}

function xLabel(v: number | null, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(digits)}×`;
}

function pct(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(Math.abs(v) >= 100 ? 0 : 1)}%`;
}

/** Round-number ticks covering [min, max]; the axis domain is the outer ticks. */
function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) { min -= 1; max += 1; }
  const span = (max - min) / (count - 1);
  const mag = 10 ** Math.floor(Math.log10(span));
  const norm = span / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = lo; ; v += step) {
    ticks.push(Number(v.toFixed(10)));
    if (v >= max || ticks.length >= 12) break;
  }
  return ticks;
}

type TipRow = { name: string; color: string; value: string };

function ChartTip({ title, rows, xPct }: { title: string; rows: TipRow[]; xPct: number }) {
  return (
    <div className="ov-tip" style={{ left: `${Math.min(93, Math.max(7, xPct))}%` }}>
      <div className="ov-tip-title">{title}</div>
      {rows.map((r) => (
        <div className="ov-tip-row" key={r.name}>
          <i style={{ background: r.color }} />
          <span>{r.name}</span>
          <b>{r.value}</b>
        </div>
      ))}
    </div>
  );
}

function nearestIndex(clientX: number, rect: DOMRect, W: number, centers: number[]): number {
  const x = ((clientX - rect.left) / Math.max(rect.width, 1)) * W;
  let best = 0;
  let bd = Infinity;
  centers.forEach((c, i) => {
    const d = Math.abs(c - x);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

function EmptyChart({ children }: { children: string }) {
  return <div className="ov-empty">{children}</div>;
}

function Ring({ parts, center }: { parts: { name: string; value: number; color: string }[]; center: string }) {
  const total = parts.reduce((s, p) => s + Math.max(p.value, 0), 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  const arcs: { color: string; dash: string; offset: number }[] = [];
  let cursor = 0;
  if (total > 0) {
    for (const p of parts) {
      const raw = (Math.max(p.value, 0) / total) * c;
      if (raw <= 0) continue;
      const len = parts.length > 1 ? Math.max(0, raw - 2) : raw;
      arcs.push({ color: p.color, dash: `${len} ${c - len}`, offset: -cursor });
      cursor += raw;
    }
  }
  return (
    <div className="ov-ring">
      <svg viewBox="0 0 120 120" width="118" height="118" role="img" aria-label={`Market cap compared with revenue and net income: ${center}`}>
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--panel3)" strokeWidth="11" />
        {arcs.map((a, i) => (
          <circle
            key={i}
            cx="60" cy="60" r={r}
            fill="none"
            stroke={a.color}
            strokeWidth="11"
            strokeDasharray={a.dash}
            strokeDashoffset={a.offset}
            transform="rotate(-90 60 60)"
          />
        ))}
        <text x="60" y="58" textAnchor="middle" fill={INK} fontSize="13" fontWeight="650" style={{ fontFamily: 'var(--font-mono)' }}>{center}</text>
        <text x="60" y="74" textAnchor="middle" fill={DIM} fontSize="10">market cap</text>
      </svg>
      <ul className="ov-legend">
        {parts.map((p) => (
          <li key={p.name}><i style={{ background: p.color }} />{p.name}</li>
        ))}
      </ul>
    </div>
  );
}

function LineChart({ years, a, b }: { years: YearBar[]; a: { key: 'margin' | 'roe' | 'opm'; name: string; color: string }; b: { key: 'margin' | 'roe' | 'opm'; name: string; color: string } }) {
  const [hover, setHover] = useState<number | null>(null);
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const w = 420;
  const h = 184;
  const pad = { l: 36, r: 12, t: 14, b: 24 };
  const vals = years.flatMap((y) => [y[a.key], y[b.key]]).filter((n): n is number => n != null);
  if (!vals.length) return <EmptyChart>Not enough reported years for this chart.</EmptyChart>;
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(10, ...vals), 4);
  const min = ticks[0];
  const max = ticks[ticks.length - 1];
  const span = max - min || 1;
  const x = (i: number) => pad.l + (years.length <= 1 ? (w - pad.l - pad.r) / 2 : (i / (years.length - 1)) * (w - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (h - pad.t - pad.b);
  const centers = years.map((_, i) => x(i));
  const path = (key: 'margin' | 'roe' | 'opm') => years
    .map((row, i) => (row[key] == null ? null : `${i === 0 || years[i - 1][key] == null ? 'M' : 'L'}${x(i).toFixed(1)},${y(row[key] as number).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => setHover(nearestIndex(e.clientX, e.currentTarget.getBoundingClientRect(), w, centers));
  const label = `${a.name} and ${b.name} by year, ${years[0]?.label ?? ''} to ${years[years.length - 1]?.label ?? ''}`;
  const complete = (key: 'margin' | 'roe' | 'opm') => years.length > 1 && years.every((row) => row[key] != null);
  const areaFor = (key: 'margin' | 'roe' | 'opm') => {
    if (!complete(key)) return '';
    const bottom = (h - pad.b).toFixed(1);
    return `${path(key)} L${x(years.length - 1).toFixed(1)},${bottom} L${x(0).toFixed(1)},${bottom} Z`;
  };
  return (
    <div className="ov-chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <title>{label}</title>
        <defs>
          <linearGradient id={`${gradId}-a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={a.color} stopOpacity="0.16" />
            <stop offset="100%" stopColor={a.color} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${gradId}-b`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={b.color} stopOpacity="0.12" />
            <stop offset="100%" stopColor={b.color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className="ov-grid" />
            <text x={pad.l - 5} y={y(t) + 3} textAnchor="end" className="ov-tick">{Math.round(t)}%</text>
          </g>
        ))}
        <line x1={pad.l} x2={w - pad.r} y1={y(0)} y2={y(0)} className="ov-axis" />
        {areaFor(a.key) && <path d={areaFor(a.key)} fill={`url(#${gradId}-a)`} />}
        {areaFor(b.key) && <path d={areaFor(b.key)} fill={`url(#${gradId}-b)`} />}
        <path d={path(a.key)} fill="none" stroke={a.color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        <path d={path(b.key)} fill="none" stroke={b.color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {years.map((row, i) => (
          <g key={row.label} opacity={hover == null || hover === i ? 1 : 0.45}>
            {row[a.key] != null && <circle cx={x(i)} cy={y(row[a.key] as number)} r="3" fill={a.color} stroke="var(--panel)" strokeWidth="1.2" />}
            {row[b.key] != null && <circle cx={x(i)} cy={y(row[b.key] as number)} r="3" fill={b.color} stroke="var(--panel)" strokeWidth="1.2" />}
          </g>
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={h - pad.b} stroke={DIM} strokeWidth="1" strokeDasharray="3 3" />}
        {years.map((row, i) => (
          <text key={row.label} x={x(i)} y={h - 6} textAnchor="middle" className="ov-tick">{row.label}</text>
        ))}
      </svg>
      {hover != null && (
        <ChartTip
          title={years[hover].label}
          xPct={(centers[hover] / w) * 100}
          rows={[
            { name: a.name, color: a.color, value: pct(years[hover][a.key]) },
            { name: b.name, color: b.color, value: pct(years[hover][b.key]) },
          ]}
        />
      )}
    </div>
  );
}

function Performance({ years }: { years: YearBar[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const marginGradId = `ov-margin-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const w = 420;
  const h = 190;
  const pad = { l: 44, r: 38, t: 14, b: 24 };
  const barVals = years.flatMap((y) => [y.sales, y.profit]).filter((n): n is number => n != null);
  if (!barVals.length) return <EmptyChart>No reported revenue or net income series on this statement.</EmptyChart>;
  const marginVals = years.map((y) => y.margin).filter((n): n is number => n != null);
  const ticksL = niceTicks(Math.min(0, ...barVals), Math.max(1, ...barVals), 4);
  const minL = ticksL[0];
  const maxL = ticksL[ticksL.length - 1];
  const ticksR = marginVals.length ? niceTicks(Math.min(0, ...marginVals), Math.max(10, ...marginVals), 4) : null;
  const minR = ticksR ? ticksR[0] : 0;
  const maxR = ticksR ? ticksR[ticksR.length - 1] : 1;
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const slot = innerW / years.length;
  const barW = Math.min(15, slot * 0.26);
  const yBar = (v: number) => pad.t + (1 - (v - minL) / (maxL - minL || 1)) * innerH;
  const yLine = (v: number) => pad.t + (1 - (v - minR) / ((maxR - minR) || 1)) * innerH;
  const centers = years.map((_, i) => pad.l + slot * i + slot / 2);
  const line = marginVals.length
    ? years
        .map((row, i) => (row.margin == null ? null : `${i === 0 || years[i - 1].margin == null ? 'M' : 'L'}${centers[i].toFixed(1)},${yLine(row.margin).toFixed(1)}`))
        .filter(Boolean)
        .join(' ')
    : '';
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => setHover(nearestIndex(e.clientX, e.currentTarget.getBoundingClientRect(), w, centers));
  const label = `Revenue and net income bars with net margin line by year, ${years[0]?.label ?? ''} to ${years[years.length - 1]?.label ?? ''}`;
  return (
    <div className="ov-chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <title>{label}</title>
        <defs>
          <linearGradient id={marginGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={AMBER} stopOpacity="0.18" />
            <stop offset="100%" stopColor={AMBER} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticksL.map((t) => (
          <g key={`l-${t}`}>
            <line x1={pad.l} x2={w - pad.r} y1={yBar(t)} y2={yBar(t)} className="ov-grid" />
            <text x={pad.l - 5} y={yBar(t) + 3} textAnchor="end" className="ov-tick">{axisCr(t)}</text>
          </g>
        ))}
        {ticksR && ticksR.map((t) => (
          <text key={`r-${t}`} x={w - pad.r + 5} y={yLine(t) + 3} className="ov-tick">{Math.round(t)}%</text>
        ))}
        <line x1={pad.l} x2={w - pad.r} y1={yBar(0)} y2={yBar(0)} className="ov-axis" />
        {years.map((row, i) => {
          const cx = centers[i];
          const base = yBar(0);
          return (
            <g key={row.label} opacity={hover == null || hover === i ? 1 : 0.45}>
              {row.sales != null && <rect x={cx - barW - 1} y={Math.min(yBar(row.sales), base)} width={barW} height={Math.abs(base - yBar(row.sales))} fill={BLUE} rx="1.5" />}
              {row.profit != null && <rect x={cx + 1} y={Math.min(yBar(row.profit), base)} width={barW} height={Math.abs(base - yBar(row.profit))} fill={row.profit < 0 ? RED : TEAL} rx="1.5" />}
              {row.margin != null && <circle cx={cx} cy={yLine(row.margin)} r="3.2" fill={AMBER} stroke="var(--panel)" strokeWidth="1.2" />}
            </g>
          );
        })}
        {line && marginVals.length === years.length && (
          <path
            d={`${line} L${centers[centers.length - 1].toFixed(1)},${(h - pad.b).toFixed(1)} L${centers[0].toFixed(1)},${(h - pad.b).toFixed(1)} Z`}
            fill={`url(#${marginGradId})`}
          />
        )}
        {line && <path d={line} fill="none" stroke={AMBER} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />}
        {hover != null && <line x1={centers[hover]} x2={centers[hover]} y1={pad.t} y2={h - pad.b} stroke={DIM} strokeWidth="1" strokeDasharray="3 3" />}
        {years.map((row, i) => (
          <text key={row.label} x={centers[i]} y={h - 6} textAnchor="middle" className="ov-tick">{row.label}</text>
        ))}
      </svg>
      {hover != null && (
        <ChartTip
          title={years[hover].label}
          xPct={(centers[hover] / w) * 100}
          rows={[
            { name: 'Revenue', color: BLUE, value: crLabel(years[hover].sales) },
            { name: 'Net income', color: years[hover].profit != null && years[hover].profit < 0 ? RED : TEAL, value: crLabel(years[hover].profit) },
            ...(marginVals.length ? [{ name: 'Net margin', color: AMBER, value: pct(years[hover].margin) }] : []),
          ]}
        />
      )}
    </div>
  );
}

function Flow({ steps, compact = false }: { steps: FlowStep[]; compact?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  let cursor = 0;
  const bars = steps.map((s) => {
    if (s.kind === 'total') {
      const bar = { ...s, lo: Math.min(0, s.value), hi: Math.max(0, s.value), cum: s.value };
      cursor = s.value;
      return bar;
    }
    const next = cursor + s.value;
    const bar = { ...s, lo: Math.min(cursor, next), hi: Math.max(cursor, next), cum: next };
    cursor = next;
    return bar;
  });
  const ticks = niceTicks(Math.min(0, ...bars.map((b) => b.lo)), Math.max(1, ...bars.map((b) => b.hi)), 4);
  const min = ticks[0];
  const max = ticks[ticks.length - 1];
  const w = compact ? 360 : 460;
  const h = compact ? 208 : 220;
  const pad = { l: compact ? 8 : 10, r: compact ? 8 : 10, t: 24, b: 50 };
  const slot = (w - pad.l - pad.r) / Math.max(bars.length, 1);
  const y = (v: number) => pad.t + (1 - (v - min) / ((max - min) || 1)) * (h - pad.t - pad.b);
  const centers = bars.map((_, i) => pad.l + slot * i + slot / 2);
  const barW = Math.min(26, slot * 0.4);
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => setHover(nearestIndex(e.clientX, e.currentTarget.getBoundingClientRect(), w, centers));
  const label = `Profit bridge for ${bars[bars.length - 1]?.label ?? 'the latest year'}`;
  return (
    <div className="ov-chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} className={`ov-chart${compact ? ' ov-flow-compact' : ''}`} role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <title>{label}</title>
        {ticks.filter((t) => t !== 0).map((t) => (
          <line key={t} x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className="ov-grid" />
        ))}
        <line x1={pad.l} x2={w - pad.r} y1={y(0)} y2={y(0)} className="ov-axis" />
        {bars.map((b, i) => {
          const color = b.kind === 'total' ? BLUE : b.kind === 'up' ? GREEN : RED;
          return (
            <g key={b.label} opacity={hover == null || hover === i ? 1 : 0.45}>
              <rect x={centers[i] - barW / 2} y={y(b.hi)} width={barW} height={Math.max(1, y(b.lo) - y(b.hi))} fill={color} rx="1.5" />
              <text
                x={centers[i]}
                y={y(b.hi) - 6}
                textAnchor="middle"
                className="ov-val-label"
                style={{ fill: color }}
              >
                {b.value < 0 ? `−${axisCr(Math.abs(b.value))}` : axisCr(b.value)}
              </text>
            </g>
          );
        })}
        {bars.slice(0, -1).map((b, i) => (
          <line
            key={`c-${b.label}`}
            x1={centers[i] + barW / 2}
            x2={centers[i + 1] - barW / 2}
            y1={y(b.cum)}
            y2={y(b.cum)}
            stroke={DIM}
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        ))}
        {bars.map((b, i) => {
          const parts = b.label.trim().split(/\s+/);
          const multi = parts.length > 1;
          return (
            <text
              key={b.label}
              x={centers[i]}
              y={multi ? h - 24 : h - 14}
              textAnchor="middle"
              className="ov-tick ov-tick-x"
            >
              {multi ? (
                <>
                  <tspan x={centers[i]} dy="0">{parts[0]}</tspan>
                  <tspan x={centers[i]} dy="11">{parts.slice(1).join(' ')}</tspan>
                </>
              ) : (
                b.label
              )}
            </text>
          );
        })}
      </svg>
      {hover != null && (
        <ChartTip
          title={bars[hover].label}
          xPct={(centers[hover] / w) * 100}
          rows={[
            { name: 'Step', color: bars[hover].kind === 'total' ? BLUE : bars[hover].kind === 'up' ? GREEN : RED, value: signedCr(bars[hover].value) },
            { name: 'Cumulative', color: BLUE, value: signedCr(bars[hover].cum) },
          ]}
        />
      )}
    </div>
  );
}

function Dots({
  years, field, color, name, format, axisFmt,
}: {
  years: YearBar[];
  field: 'sales' | 'eps' | 'dps';
  color: string;
  name: string;
  format: (v: number) => string;
  axisFmt: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = years.map((y) => y[field]).filter((n): n is number => n != null);
  if (!vals.length) return <EmptyChart>No reported values for this series.</EmptyChart>;
  const w = 420;
  const h = 172;
  const pad = { l: 46, r: 14, t: 22, b: 24 };
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(1, ...vals), 3);
  const min = ticks[0];
  const max = ticks[ticks.length - 1];
  const x = (i: number) => pad.l + (years.length <= 1 ? (w - pad.l - pad.r) / 2 : (i / (years.length - 1)) * (w - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (v - min) / ((max - min) || 1)) * (h - pad.t - pad.b);
  const centers = years.map((_, i) => x(i));
  const d = years
    .map((row, i) => (row[field] == null ? null : `${i === 0 || years[i - 1][field] == null ? 'M' : 'L'}${x(i).toFixed(1)},${y(row[field] as number).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');
  const lastIdx = years.map((row, i) => (row[field] != null ? i : -1)).filter((i) => i >= 0).pop() ?? -1;
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => setHover(nearestIndex(e.clientX, e.currentTarget.getBoundingClientRect(), w, centers));
  const label = `${name} by year, ${years[0]?.label ?? ''} to ${years[years.length - 1]?.label ?? ''}`;
  return (
    <div className="ov-chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <title>{label}</title>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className="ov-grid" />
            <text x={pad.l - 5} y={y(t) + 3} textAnchor="end" className="ov-tick">{axisFmt(t)}</text>
          </g>
        ))}
        <line x1={pad.l} x2={w - pad.r} y1={y(0)} y2={y(0)} className="ov-axis" />
        <path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
        {years.map((row, i) => row[field] == null ? null : (
          <circle
            key={row.label}
            cx={x(i)} cy={y(row[field] as number)} r="3.4"
            fill={color} stroke="var(--panel)" strokeWidth="1.3"
            opacity={hover == null || hover === i ? 1 : 0.45}
          />
        ))}
        {lastIdx >= 0 && years[lastIdx][field] != null && (
          <text
            x={x(lastIdx)}
            y={y(years[lastIdx][field] as number) - 10}
            textAnchor={x(lastIdx) > w - 80 ? 'end' : 'middle'}
            className="ov-val-label"
          >
            {format(years[lastIdx][field] as number)}
          </text>
        )}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={h - pad.b} stroke={DIM} strokeWidth="1" strokeDasharray="3 3" />}
        {years.map((row, i) => (
          <text key={row.label} x={x(i)} y={h - 6} textAnchor="middle" className="ov-tick">{row.label}</text>
        ))}
      </svg>
      {hover != null && (
        <ChartTip
          title={years[hover].label}
          xPct={(centers[hover] / w) * 100}
          rows={[{ name, color, value: years[hover][field] != null ? format(years[hover][field] as number) : '—' }]}
        />
      )}
    </div>
  );
}

function DebtChart({ years }: { years: YearBar[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const w = 420;
  const h = 184;
  const pad = { l: 46, r: 12, t: 14, b: 24 };
  const vals = years.flatMap((y) => [y.debt, y.fcf]).filter((n): n is number => n != null);
  if (!vals.length) return <EmptyChart>No reported borrowings or free cash flow series.</EmptyChart>;
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(1, ...vals), 4);
  const min = ticks[0];
  const max = ticks[ticks.length - 1];
  const slot = (w - pad.l - pad.r) / years.length;
  const barW = Math.min(11, slot * 0.22);
  const y = (v: number) => pad.t + (1 - (v - min) / ((max - min) || 1)) * (h - pad.t - pad.b);
  const base = y(0);
  const centers = years.map((_, i) => pad.l + slot * i + slot / 2);
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => setHover(nearestIndex(e.clientX, e.currentTarget.getBoundingClientRect(), w, centers));
  const label = `Borrowings and free cash flow by year, ${years[0]?.label ?? ''} to ${years[years.length - 1]?.label ?? ''}`;
  return (
    <div className="ov-chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} className="ov-chart" role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <title>{label}</title>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} className="ov-grid" />
            <text x={pad.l - 5} y={y(t) + 3} textAnchor="end" className="ov-tick">{axisCr(t)}</text>
          </g>
        ))}
        <line x1={pad.l} x2={w - pad.r} y1={base} y2={base} className="ov-axis" />
        {years.map((row, i) => {
          const cx = centers[i];
          return (
            <g key={row.label} opacity={hover == null || hover === i ? 1 : 0.45}>
              {row.debt != null && <rect x={cx - barW - 1.5} y={Math.min(y(Math.max(row.debt, 0)), base)} width={barW} height={Math.max(1, Math.abs(base - y(Math.max(row.debt, 0))))} fill={BLUE} rx="1.5" />}
              {row.fcf != null && <rect x={cx + 1.5} y={Math.min(y(row.fcf), base)} width={barW} height={Math.max(1, Math.abs(base - y(row.fcf)))} fill={row.fcf < 0 ? RED : GREEN} rx="1.5" />}
            </g>
          );
        })}
        {hover != null && <line x1={centers[hover]} x2={centers[hover]} y1={pad.t} y2={h - pad.b} stroke={DIM} strokeWidth="1" strokeDasharray="3 3" />}
        {years.map((row, i) => (
          <text key={row.label} x={centers[i]} y={h - 6} textAnchor="middle" className="ov-tick">{row.label}</text>
        ))}
      </svg>
      {hover != null && (
        <ChartTip
          title={years[hover].label}
          xPct={(centers[hover] / w) * 100}
          rows={[
            { name: 'Borrowings', color: BLUE, value: crLabel(years[hover].debt) },
            { name: 'Free cash flow', color: years[hover].fcf != null && years[hover].fcf < 0 ? RED : GREEN, value: years[hover].fcf != null ? signedCr(years[hover].fcf as number) : '—' },
          ]}
        />
      )}
    </div>
  );
}

function Position({ year }: { year: YearBar | undefined }) {
  const rows = [
    { name: 'Assets', value: year?.assets ?? null, color: BLUE },
    { name: 'Equity', value: year?.equity ?? null, color: TEAL },
    { name: 'Borrowings', value: year?.debt ?? null, color: AMBER },
  ].filter((r) => r.value != null && r.value > 0) as { name: string; value: number; color: string }[];
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="ov-pos">
      {rows.map((r) => (
        <div key={r.name} className="ov-pos-row">
          <span>{r.name}</span>
          <div className="ov-pos-track" aria-hidden="true"><i style={{ width: `${(r.value / max) * 100}%`, background: r.color }} /></div>
          <b>{crLabel(r.value)}</b>
        </div>
      ))}
      {!rows.length && <div className="empty">No balance-sheet split for this name.</div>}
    </div>
  );
}

function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <ul className="ov-legend ov-legend-row">
      {items.map((it) => <li key={it.name}><i style={{ background: it.color }} />{it.name}</li>)}
    </ul>
  );
}

/** Standalone revenue-to-profit bridge for the stock Overview row. */
export function RevenueToProfitPanel({ analysis }: { analysis: StockAnalysis | null | undefined }) {
  const basis = useBasis();
  const basisView = basis.resolution.available.length > 0 ? basis.view : (analysis?.financials?.defaultView ?? 'consolidated');
  const model = overviewModel(analysis, basisView);
  if (!model) return null;
  const latest = model.years[model.years.length - 1];
  return (
    <section className="panel ov-revenue-panel" aria-label="Revenue to profit">
      <div className="panel-title">
        <h3>Revenue to profit</h3>
        <span className="hint">{latest?.label ? `latest reported year · ${latest.label} · Rs. Cr` : 'latest reported year · Rs. Cr'}</span>
      </div>
      {model.flow.length > 1 ? (
        <>
          <p className="ov-rev-lead">
            Start with revenue, subtract operating expenses, then add other income and subtract interest and
            depreciation to reach net profit.
          </p>
          <Flow steps={model.flow} compact />
          <Legend items={[{ name: 'Total', color: BLUE }, { name: 'Added', color: GREEN }, { name: 'Deducted', color: RED }]} />
        </>
      ) : (
        <div className="empty">Profit bridge is not on this statement.</div>
      )}
    </section>
  );
}

export default function OverviewFinance({ analysis }: { analysis: StockAnalysis | null | undefined }) {
  const basis = useBasis();
  const basisView = basis.resolution.available.length > 0 ? basis.view : (analysis?.financials?.defaultView ?? 'consolidated');
  const model = overviewModel(analysis, basisView);
  if (!model) return null;
  const latest = model.years[model.years.length - 1];
  const revenue = latest?.sales ?? null;
  const profit = latest?.profit ?? null;
  const parts = [
    { name: 'Market cap', value: model.marketCapCr ?? 0, color: BLUE },
    { name: 'Revenue', value: revenue ?? 0, color: TEAL },
    { name: 'Net income', value: profit ?? 0, color: AMBER },
  ].filter((p) => p.value > 0);

  return (
    <div className="ov-finance">
      <section className="panel">
        <div className="panel-title">
          <h3>Valuation</h3>
          <span className="hint">what you pay per unit of earnings, sales and book value · annual</span>
        </div>
        <div className="ov-split">
          <div>
            <div className="ov-chart-title">Summary</div>
            <div className="ov-val-row">
              <Ring parts={parts} center={model.marketCapCr != null && model.marketCapCr >= 100000 ? `${(model.marketCapCr / 100000).toFixed(2)}L` : crLabel(model.marketCapCr)} />
              <div className="ov-metrics">
                <div><span>Price to earning (P/E)</span><b>{xLabel(model.pe)}</b></div>
                <div><span>Price to sales (P/S)</span><b>{xLabel(model.ps, 2)}</b></div>
                <div><span>Dividend yield</span><b>{pct(model.yieldPct)}</b></div>
              </div>
            </div>
          </div>
          <div>
            <div className="ov-chart-title">Returns and margins</div>
            {model.years.length > 1 ? (
              <>
                <LineChart
                  years={model.years}
                  a={{ key: 'roe', name: 'ROE', color: BLUE }}
                  b={{ key: 'margin', name: 'Net margin', color: TEAL }}
                />
                <Legend items={[{ name: 'ROE %', color: BLUE }, { name: 'Net margin %', color: TEAL }]} />
              </>
            ) : <div className="empty">Not enough annual years for a ratio chart.</div>}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h3>Growth and profitability</h3>
          <span className="hint">revenue and profit growth with net margin · Rs. Cr · annual</span>
        </div>
        <div className="ov-split">
          <div>
            <div className="ov-chart-title">Performance</div>
            <Performance years={model.years} />
            <Legend items={[{ name: 'Revenue', color: BLUE }, { name: 'Net income', color: TEAL }, { name: 'Net margin %', color: AMBER }]} />
          </div>
          <div>
            <div className="ov-chart-title">Revenue to profit · {latest?.label ?? ''}</div>
            {model.flow.length > 1 ? <Flow steps={model.flow} /> : <div className="empty">Profit bridge is not on this statement.</div>}
            <Legend items={[{ name: 'Total', color: BLUE }, { name: 'Added', color: GREEN }, { name: 'Deducted', color: RED }]} />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h3>Earnings</h3>
          <span className="hint">revenue and profit per share, year by year · reported — estimates are not in this feed</span>
        </div>
        <div className="ov-split">
          <div>
            <div className="ov-chart-title">Revenue · Rs. Cr</div>
            <Dots years={model.years} field="sales" color={BLUE} name="Revenue" format={(v) => crLabel(v)} axisFmt={axisCr} />
          </div>
          <div>
            <div className="ov-chart-title">EPS · Rs.</div>
            <Dots years={model.years} field="eps" color={TEAL} name="EPS" format={(v) => `₹${v.toFixed(1)}`} axisFmt={(v) => `${Math.round(v)}`} />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h3>Dividends</h3>
          <span className="hint">cash returned to shareholders · from earnings and the reported payout</span>
        </div>
        <div className="ov-split">
          <div className="ov-metrics ov-metrics-block">
            <div><span>Dividend yield</span><b>{pct(model.yieldPct)}</b></div>
            <div><span>Dividend / share · {latest?.label ?? 'latest'}</span><b>{latest?.dps != null ? `₹${latest.dps.toFixed(1)}` : '—'}</b></div>
            <div><span>Payout</span><b>{pct(latest?.payout ?? null)}</b></div>
          </div>
          <div>
            <div className="ov-chart-title">Dividend per share</div>
            {model.years.some((y) => y.dps != null) ? <Dots years={model.years} field="dps" color={GREEN} name="Dividend / share" format={(v) => `₹${v.toFixed(1)}`} axisFmt={(v) => `${Math.round(v)}`} /> : <div className="empty">Payout is not on this statement, so per-share dividend is not charted.</div>}
            <p className="ov-note">Per-share dividend is reported earnings per share times the reported payout. Ex-dividend and payment dates are not in this feed.</p>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h3>Financial health</h3>
          <span className="hint">how much it owes vs what it generates · Rs. Cr · annual</span>
        </div>
        <div className="ov-split">
          <div>
            <div className="ov-chart-title">Debt and free cash flow</div>
            <DebtChart years={model.years} />
            <Legend items={[{ name: 'Borrowings', color: BLUE }, { name: 'Free cash flow', color: GREEN }]} />
          </div>
          <div>
            <div className="ov-chart-title">Financial position · {latest?.label ?? ''}</div>
            <Position year={latest} />
          </div>
        </div>
      </section>
    </div>
  );
}
