import { useId } from 'react';
import { Link } from 'react-router-dom';
import StockLink from './StockLink';
import { fmt, fmtSessionStamp } from '../format';
import { planForMatch, useSymbolPatterns, type PatternMatch } from '../lib/chartPatterns';

function Spark({ values, up }: { values: number[]; up: boolean }) {
  const gradId = `pattern-spark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (values.length < 2) return null;
  const w = 110;
  const h = 30;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1e-9);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`).join(' ');
  const color = up ? 'var(--up)' : 'var(--down)';
  const last = pts.split(' ').pop()!.split(',');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="pattern-spark" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.20" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M${pts.replace(/ /g, ' L')} L${w},${h} L0,${h} Z`} fill={`url(#${gradId})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={Number(last[0])} cy={Number(last[1])} r="2" fill={color} />
    </svg>
  );
}

const inr = (n: number): string => '₹' + fmt(n);

function confidenceClass(n: number): string {
  return n >= 75 ? 'strong' : n >= 65 ? 'good' : 'ok';
}
function zoneLabel(m: PatternMatch): string {
  return m.direction === 'bullish' ? 'Buy zone' : 'Sell / avoid zone';
}

/**
 * Compact one-line plan for the stock Insights brief. Renders nothing when the
 * latest scan has no match for the symbol — the brief stays clean.
 */
export function PatternStrip({ symbol, livePrice }: { symbol: string; livePrice?: number | null }) {
  const { status, matches } = useSymbolPatterns(symbol);
  if (status !== 'ready' || !matches.length) return null;
  const best = matches[0];
  const plan = planForMatch(best, livePrice);
  return (
    <div className="pattern-strip">
      <span className="pattern-strip-k">
        Chart pattern · {best.pattern} <span className={`pattern-conf ${confidenceClass(best.confidence)}`}>{best.confidence}%</span>
      </span>
      <span className="pattern-strip-levels mono">
        {zoneLabel(best)} <b>{inr(plan.zoneLow)}–{inr(plan.zoneHigh)}</b>
        <span className="dim"> · </span>Target <b className="up">{inr(plan.target)}</b>
        <span className="dim"> · </span>Stop <b className="down">{inr(plan.stop)}</b>
        {plan.rr != null && <><span className="dim"> · </span>R:R <b>{plan.rr.toFixed(1)}</b></>}
      </span>
      <span className={`pattern-status ${plan.statusTone}`}>{plan.statusLabel}</span>
      <StockLink className="pattern-strip-link" symbol={best.symbol} query="tab=technical">Pattern detail →</StockLink>
    </div>
  );
}

/** Full panel for Explore research → Technical. Always renders its state. */
export default function PatternPlan({
  symbol,
  livePrice,
  limit = 3,
}: {
  symbol: string;
  livePrice?: number | null;
  limit?: number;
}) {
  const { status, matches, generatedAt } = useSymbolPatterns(symbol);
  const shown = matches.slice(0, limit);

  return (
    <section className="panel pattern-plan-panel" aria-label="Chart pattern plan">
      <div className="panel-title">
        <h3>Chart pattern plan · {symbol}</h3>
        <span className="hint">
          from the 30-pattern Technical Charts scan
          {generatedAt ? ` · updated ${fmtSessionStamp(generatedAt)} IST` : ''}
        </span>
        <Link className="pattern-plan-all" to="/technical-charts">All patterns →</Link>
      </div>

      {status === 'loading' && <div className="dim" style={{ fontSize: 12 }}>Checking the latest pattern scan…</div>}

      {status === 'miss' && (
        <div className="pattern-plan-empty muted">
          No live chart-pattern match for {symbol} in the latest scan. Patterns appear here when the geometry
          triggers — see the full <Link to="/technical-charts">Technical Charts scan</Link> for every stock matching now.
        </div>
      )}

      {status === 'ready' &&
        shown.map((m) => {
          const plan = planForMatch(m, livePrice);
          return (
            <article className="pattern-plan-row" key={`${m.patternId}-${m.symbol}`}>
              <div className="pattern-plan-head">
                <span className="pattern-plan-id">
                  <b>{m.pattern}</b>
                  <span className={`pattern-conf ${confidenceClass(m.confidence)}`}>{m.confidence}%</span>
                  <small className="muted">{m.family} · {m.direction}</small>
                </span>
                <Spark values={m.spark} up={m.direction === 'bullish'} />
                <span className={`pattern-status ${plan.statusTone}`}>{plan.statusLabel}</span>
              </div>

              <div className="pattern-levels">
                <div>
                  <span>{zoneLabel(m)}</span>
                  <b className="mono">{inr(plan.zoneLow)} – {inr(plan.zoneHigh)}</b>
                  <small>{plan.price < plan.zoneLow ? 'not triggered yet' : plan.price > plan.zoneHigh ? 'price is above the zone' : 'price inside the zone'}</small>
                </div>
                <div>
                  <span>{m.direction === 'bullish' ? 'Target' : 'Measured downside'}</span>
                  <b className={`mono ${m.direction === 'bullish' ? 'up' : 'down'}`}>{inr(plan.target)}</b>
                  <small>measured move</small>
                </div>
                <div>
                  <span>Stop · invalidation</span>
                  <b className="mono down">{inr(plan.stop)}</b>
                  <small>pattern no longer valid</small>
                </div>
                <div>
                  <span>Reward : risk</span>
                  <b className="mono">{plan.rr != null ? `${plan.rr.toFixed(1)} : 1` : '—'}</b>
                  <small>from the trigger</small>
                </div>
              </div>

              {m.note && <p className="pattern-plan-note">{m.note}</p>}
            </article>
          );
        })}

      {status === 'ready' && matches.length > shown.length && (
        <p className="muted pattern-plan-more">
          +{matches.length - shown.length} more pattern{matches.length - shown.length === 1 ? '' : 's'} on {symbol} in the{' '}
          <Link to="/technical-charts">Technical Charts scan</Link>.
        </p>
      )}

      <p className="dim pattern-plan-disclaimer">
        Pattern levels are geometric and heuristic, not a recommendation. The long-term paper book enters inside
        this trigger zone, uses the pattern stop as invalidation and holds for the measured target.
      </p>
    </section>
  );
}
