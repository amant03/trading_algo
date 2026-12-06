import type { RatingLabel } from '../lib/ratings';

const SEGMENTS: { label: RatingLabel; color: string }[] = [
  { label: 'Strong sell', color: 'var(--down)' },
  { label: 'Sell', color: '#e87078' },
  { label: 'Neutral', color: 'var(--dim)' },
  { label: 'Buy', color: '#14b8a6' },
  { label: 'Strong buy', color: 'var(--up)' },
];

const TONE: Record<RatingLabel, string> = {
  'Strong sell': 'var(--down)',
  Sell: '#e87078',
  Neutral: 'var(--dim)',
  Buy: '#0d9488',
  'Strong buy': 'var(--up)',
  'No coverage': 'var(--dim)',
};

function polar(cx: number, cy: number, radius: number, degrees: number): { x: number; y: number } {
  const rad = (degrees * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy - radius * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, radius: number, start: number, end: number): string {
  const a = polar(cx, cy, radius, start);
  const b = polar(cx, cy, radius, end);
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

export default function RatingGauge({
  title,
  label,
  score,
  caption,
  targetLabel,
  targetValue,
  upside,
  onMore,
  moreLabel,
}: {
  title: string;
  label: RatingLabel;
  score: number;
  caption?: string;
  targetLabel?: string;
  targetValue?: string;
  upside?: number | null;
  onMore?: () => void;
  moreLabel?: string;
}) {
  const cx = 90;
  const cy = 92;
  const radius = 64;
  const angle = 90 - Math.max(-1, Math.min(1, score)) * 90;
  const needle = polar(cx, cy, radius - 16, angle);
  const tone = TONE[label];

  return (
    <div className="rating-gauge">
      <div className="rg-title">{title}</div>
      <svg viewBox="0 0 180 104" role="img" aria-label={`${title}: ${label}`}>
        {SEGMENTS.map((segment, index) => {
          const start = 180 - index * 36;
          return (
            <path
              key={segment.label}
              d={arcPath(cx, cy, radius, start - 2, start - 34)}
              fill="none"
              stroke={segment.color}
              strokeWidth="10"
              strokeLinecap="round"
            />
          );
        })}
        <line
          x1={cx}
          y1={cy}
          x2={needle.x}
          y2={needle.y}
          stroke="var(--text)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r="4.5" fill="var(--text)" />
        <circle cx={cx} cy={cy} r="2" fill="var(--panel)" />
      </svg>
      <div className="rg-label" style={{ color: tone }}>{label}</div>
      {caption && <div className="rg-caption">{caption}</div>}
      {targetValue && (
        <div className="rg-target">
          <span>{targetLabel ?? 'Price target'}</span>
          <b>{targetValue}</b>
          {upside != null && (
            <em className={upside >= 0 ? 'up' : 'down'}>
              ({upside >= 0 ? '+' : ''}{upside.toFixed(2)}%)
            </em>
          )}
        </div>
      )}
      {onMore && moreLabel && (
        <button type="button" className="rg-more" onClick={onMore}>
          {moreLabel} <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
  );
}
