import { useId, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  fundPerformance,
  type FundNavHistory,
  type FundPerformance,
  type FundSchemeDetails,
} from '../lib/funds';

function fmtPerf(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}%`;
}

function perfTone(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '';
  return value >= 0 ? 'up' : 'down';
}

function navDateLabel(iso: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  return `${months[Number(match[2]) - 1]} '${match[1].slice(2)}`;
}

function FundNavChart({ nav }: { nav: FundNavHistory }) {
  const [hover, setHover] = useState<number | null>(null);
  const gradId = `fund-nav-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const points = nav.points;
  if (points.length < 2) return null;
  const w = 600;
  const h = 200;
  const pad = { l: 50, r: 14, t: 16, b: 26 };
  const values = points.map((point) => point.nav);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const spread = Math.max(maxValue - minValue, maxValue * 0.01, 0.01);
  const min = minValue - spread * 0.08;
  const max = maxValue + spread * 0.08;
  const x = (index: number) => pad.l + (points.length <= 1 ? 0 : (index / (points.length - 1)) * (w - pad.l - pad.r));
  const y = (value: number) => pad.t + (1 - (value - min) / (max - min || 1)) * (h - pad.t - pad.b);
  const path = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.nav).toFixed(1)}`)
    .join(' ');
  const ticks = [max, (max + min) / 2, min];
  const labelIndices = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const xPx = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * w;
    const ratio = Math.min(1, Math.max(0, (xPx - pad.l) / (w - pad.l - pad.r)));
    setHover(Math.round(ratio * (points.length - 1)));
  };
  const active = hover != null ? points[hover] : null;
  return (
    <div className="mf-nav-chart">
      <div className="mh-chart-wrap">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="mh-chart"
          role="img"
          aria-label={`${nav.schemeName ?? 'Scheme'} NAV history, ${points[0].date} to ${points[points.length - 1].date}`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
              <stop offset="65%" stopColor="var(--accent)" stopOpacity="0.04" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={pad.l} x2={w - pad.r} y1={y(tick)} y2={y(tick)} className="mh-grid" />
              <text x={pad.l - 6} y={y(tick) + 3} textAnchor="end" className="mh-tick">
                {tick.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </text>
            </g>
          ))}
          <path d={`${path} L${x(points.length - 1).toFixed(1)},${(h - pad.b).toFixed(1)} L${x(0).toFixed(1)},${(h - pad.b).toFixed(1)} Z`} fill={`url(#${gradId})`} />
          <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
          {labelIndices.map((index) => (
            <text
              key={index}
              x={x(index)}
              y={h - 6}
              textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
              className="mh-tick"
            >
              {navDateLabel(points[index].date)}
            </text>
          ))}
          {hover != null && active && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={h - pad.b} className="mh-grid" />
              <circle cx={x(hover)} cy={y(active.nav)} r="3.2" fill="var(--accent)" stroke="var(--panel)" strokeWidth="1.2" />
            </>
          )}
        </svg>
      </div>
      {active && (
        <div className="mf-nav-tip" style={{ left: `${Math.min(86, Math.max(14, (x(hover ?? 0) / w) * 100))}%` }}>
          <b>{active.date}</b>
          <span>NAV ₹{active.nav.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
        </div>
      )}
    </div>
  );
}

export function FundNavSection({
  nav,
  state,
}: {
  nav: FundNavHistory | null;
  state: 'idle' | 'loading' | 'ready' | 'missing';
}) {
  const performance: FundPerformance | null = useMemo(() => (nav ? fundPerformance(nav.points) : null), [nav]);
  const tiles: { label: string; value: number | null }[] = performance
    ? [
        { label: '1Y return', value: performance.oneYearPct },
        { label: '3Y CAGR', value: performance.threeYearCagr },
        { label: '5Y CAGR', value: performance.fiveYearCagr },
        { label: '5Y total', value: performance.fiveYearPct },
      ]
    : [];
  return (
    <div className="mf-nav">
      <div className="mf-portfolio-head">
        <span className="mf-k">Past 5 years performance</span>
        {nav && (
          <small>
            NAV to {nav.asOf ?? nav.points[nav.points.length - 1]?.date ?? 'latest'} · {nav.source}
          </small>
        )}
      </div>
      {state === 'loading' && <p className="hint mf-empty">Loading NAV history…</p>}
      {state === 'missing' && (
        <p className="hint mf-empty">Five-year NAV history is not available for this scheme right now.</p>
      )}
      {state === 'ready' && nav && performance && (
        <>
          <dl className="mf-kpis mf-nav-kpis">
            {tiles.map((tile) => (
              <div key={tile.label}>
                <dt>{tile.label}</dt>
                <dd className={perfTone(tile.value)}>{fmtPerf(tile.value)}</dd>
              </div>
            ))}
          </dl>
          <FundNavChart nav={nav} />
          <p className="mf-source">
            Point-to-point NAV returns from AMFI NAV history (via the mfapi.in mirror). CAGR annualises the move over
            the matched period. Past performance does not guarantee future returns.
          </p>
        </>
      )}
    </div>
  );
}

/** Shared AMFI scheme details, managers, NAV history and portfolio table. */
export function FundSchemeDetailsBody({
  details,
  state,
  companySymbol,
  nav,
  navState,
}: {
  details: FundSchemeDetails | null;
  state: 'idle' | 'loading' | 'ready' | 'missing';
  companySymbol?: string | null;
  nav: FundNavHistory | null;
  navState: 'idle' | 'loading' | 'ready' | 'missing';
}) {
  if (state === 'loading') {
    return <p className="hint mf-empty">Loading AMFI scheme details…</p>;
  }
  if (state === 'missing' || !details) {
    return (
      <p className="hint mf-empty">
        Could not match this scheme in the AMFI scheme feed right now. The disclosed holding still comes from the
        company filing.
      </p>
    );
  }
  return (
    <>
      <dl className="mf-kpis">
        <div>
          <dt>Fund AUM</dt>
          <dd>
            {details.aumCr !== null
              ? `₹${details.aumCr.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`
              : '—'}
          </dd>
          {details.aumDate ? <small>AMFI · {details.aumDate}</small> : null}
        </div>
        <div>
          <dt>Expense ratio</dt>
          <dd>
            {details.expenseRegular !== null || details.expenseDirect !== null
              ? `${details.expenseRegular !== null ? `${details.expenseRegular.toFixed(2)}% regular` : ''}${
                  details.expenseRegular !== null && details.expenseDirect !== null ? ' · ' : ''
                }${details.expenseDirect !== null ? `${details.expenseDirect.toFixed(2)}% direct` : ''}`
              : '—'}
          </dd>
          {details.terDate ? <small>TER date · {details.terDate}</small> : null}
        </div>
        <div>
          <dt>Category</dt>
          <dd>{details.category ?? details.categoryGroup ?? '—'}</dd>
          {details.plan ? <small>{details.plan} plan</small> : null}
        </div>
        <div>
          <dt>Riskometer</dt>
          <dd>{details.riskometer ?? '—'}</dd>
          {details.benchmark ? <small>Benchmark · {details.benchmark}</small> : null}
        </div>
      </dl>

      <div className="mf-detail-meta">
        <span>
          <b>AMC:</b> {details.amc ?? '—'}
        </span>
        <span>
          <b>Scheme:</b> {details.schemeName}
        </span>
        <span>
          <b>Inception:</b> {details.allotmentDate ?? '—'}
        </span>
        <span>
          <b>Code:</b> {details.schemeCode}
        </span>
      </div>

      {details.managers.length ? (
        <div className="mf-managers">
          <span className="mf-k">Fund managers</span>
          <ul>
            {details.managers.map((manager) => (
              <li key={`${manager.name}-${manager.since ?? ''}`}>
                <b>{manager.name}</b>
                {manager.role ? ` · ${manager.role}` : ''}
                {manager.since ? ` · since ${manager.since}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <FundNavSection nav={nav} state={navState} />

      <div className="mf-portfolio">
        <div className="mf-portfolio-head">
          <span className="mf-k">Portfolio holdings</span>
          <small>
            {details.holdings.length
              ? `Top ${details.holdings.length} equity holdings · ${details.holdingsMonth ?? 'latest month'}`
              : 'Not available for this scheme in our monthly holdings feed'}
          </small>
        </div>
        {details.holdings.length ? (
          <div className="mf-holdings-wrap">
            <table className="mf-holdings-table">
              <thead>
                <tr>
                  <th>Stock</th>
                  <th className="num">Weight</th>
                  <th className="num">Value</th>
                </tr>
              </thead>
              <tbody>
                {details.holdings.map((holding) => (
                  <tr key={`${holding.symbol ?? holding.name}-${holding.pct}`}>
                    <td>
                      {holding.symbol ? (
                        <Link to={`/stock/${holding.symbol}`}>{holding.symbol}</Link>
                      ) : (
                        holding.symbol
                      )}
                      <small>{holding.name}</small>
                    </td>
                    <td className={`num mono${holding.symbol === companySymbol ? ' on' : ''}`}>
                      {holding.pct.toFixed(2)}%
                    </td>
                    <td className="num mono">
                      {holding.valueCr !== null
                        ? `₹${holding.valueCr.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      <p className="mf-source">
        Fetched {details.fetchedAt.slice(0, 10)}. AUM is fund-level across plans; expense ratios are plan-level.
        Holdings are the scheme’s disclosed portfolio.
      </p>
    </>
  );
}
