import { cls } from '../format';

const CX = 110;
const CY = 112;
const R = 86;
const ARC_WIDTH = 13;

function polar(angle: number, radius = R): [number, number] {
  const rad = (angle * Math.PI) / 180;
  return [CX + radius * Math.cos(rad), CY - radius * Math.sin(rad)];
}

function arcPath(startAngle: number, endAngle: number): string {
  const [x1, y1] = polar(startAngle);
  const [x2, y2] = polar(endAngle);
  const large = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** 0 sits at the left of the gauge (180°), 100 at the right (0°). */
function angleFor(score: number): number {
  const clamped = Math.max(0, Math.min(100, score));
  return 180 - (clamped / 100) * 180;
}

export function scoreTone(score: number | null | undefined): 'up' | 'amber' | 'down' | 'neutral' {
  if (score == null || !Number.isFinite(score)) return 'neutral';
  if (score >= 58) return 'up';
  if (score >= 45) return 'amber';
  return 'down';
}

/**
 * Semitransparent zone arcs with a needle for the 0–100 model-check score.
 * Zones: sell-side below 45, neutral 45–58, buy-side at 58 and above (same
 * thresholds as overallScoreLabel). The value and rating sit below the dial so
 * the needle never crosses the text.
 */
export default function ScoreGauge({
  score,
  label,
  caption = 'Overall model check',
  size = 'lg',
}: {
  score: number | null;
  label: string;
  caption?: string;
  size?: 'sm' | 'lg';
}) {
  const numeric = score != null && Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : null;
  const angle = numeric == null ? null : angleFor(numeric);
  const needleTip = angle == null ? null : polar(angle, R - 19);
  const tone = scoreTone(numeric);
  const aria =
    numeric == null
      ? `${caption}: no score available`
      : `${caption}: ${Math.round(numeric)} out of 100, ${label}`;

  return (
    <div className={cls('score-gauge', `is-${size}`, `tone-${tone}`)} role="img" aria-label={aria}>
      <svg className="score-gauge-dial" viewBox="0 0 220 122" aria-hidden="true" focusable="false">
        <path d={arcPath(180, 0)} fill="none" stroke="#EDF2F8" strokeWidth={ARC_WIDTH} strokeLinecap="round" />
        <path d={arcPath(178.6, 100.6)} fill="none" stroke="var(--down)" strokeOpacity="0.82" strokeWidth={ARC_WIDTH} strokeLinecap="round" />
        <path d={arcPath(98.8, 78.2)} fill="none" stroke="#D9901A" strokeOpacity="0.88" strokeWidth={ARC_WIDTH} strokeLinecap="round" />
        <path d={arcPath(76.4, 1.4)} fill="none" stroke="var(--up)" strokeOpacity="0.86" strokeWidth={ARC_WIDTH} strokeLinecap="round" />
        {needleTip && (
          <>
            <line
              x1={CX}
              y1={CY}
              x2={needleTip[0]}
              y2={needleTip[1]}
              stroke="var(--text)"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
            <circle cx={needleTip[0]} cy={needleTip[1]} r="4.6" fill="var(--panel)" stroke="var(--text)" strokeWidth="2.4" />
          </>
        )}
        <circle cx={CX} cy={CY} r="8.5" fill="var(--text)" />
        <circle cx={CX} cy={CY} r="3.4" fill="var(--panel)" />
      </svg>
      <div className="score-gauge-readout">
        <span className="score-gauge-value">
          <b>{numeric == null ? '—' : Math.round(numeric)}</b>
          {numeric != null && <small>/100</small>}
        </span>
        <span className={`score-gauge-pill tone-${tone}`}>{label}</span>
      </div>
      <span className="score-gauge-caption">{caption}</span>
    </div>
  );
}
