import { useEffect, useId, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Modal from '../components/Modal';
import MutualFundTrackerPanel from '../components/MutualFundTrackerPanel';
import {
  cleanSchemeQuery,
  fundPageHref,
  fundPerformance,
  loadFundDetails,
  loadFundNav,
  matchesAmc,
  mutualFundHolders,
  sortFundHolders,
  type FundNavHistory,
  type FundPerformance,
  type FundSchemeDetails,
  type FundSortKey,
  type SortDirection,
} from '../lib/funds';
import {
  fmtPp,
  loadInstitutionalActivity,
  stockActivity,
  type InstitutionalStock,
} from '../lib/institutionalActivity';
import {
  formatPct,
  loadOwnership,
  loadShareholding,
  type OwnershipInvestor,
  type OwnershipSnapshot,
  type ShareholdingRow,
} from '../lib/shareholding';

function estValueCr(pct: number | null, marketCapCr: number | null): number | null {
  if (pct === null || marketCapCr === null) return null;
  return (pct / 100) * marketCapCr;
}

function fmtEstimate(value: number | null): string {
  if (value === null) return '—';
  if (value >= 1000) return `≈ ₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
  return `≈ ₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`;
}

function holderStatus(holder: OwnershipInvestor): { label: string; tone: 'up' | 'down' | 'flat' } {
  if (holder.deltaPp !== null && holder.deltaPp > 0.005) return { label: 'Bought', tone: 'up' };
  if (holder.deltaPp !== null && holder.deltaPp < -0.005) return { label: 'Sold', tone: 'down' };
  if (holder.deltaPp !== null) return { label: 'Unchanged', tone: 'flat' };
  if (holder.latest === null && holder.previous !== null) return { label: 'Below 1% now', tone: 'flat' };
  return { label: 'Disclosed', tone: 'flat' };
}

function HolderHistoryChart({ holder }: { holder: OwnershipInvestor }) {
  const gradId = `holder-hist-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const series = holder.series;
  if (series.length < 2) {
    return <p className="hint mh-empty">Only one disclosed quarter is on file for this holder.</p>;
  }
  const w = 560;
  const h = 200;
  const pad = { l: 42, r: 14, t: 18, b: 28 };
  const values = series.map((point) => point.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const spread = Math.max(maxValue - minValue, 0.5);
  const min = Math.max(0, minValue - spread * 0.15);
  const max = maxValue + spread * 0.15;
  const x = (index: number) => pad.l + (index / (series.length - 1)) * (w - pad.l - pad.r);
  const y = (value: number) => pad.t + (1 - (value - min) / (max - min || 1)) * (h - pad.t - pad.b);
  const path = series.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const ticks = [max, (max + min) / 2, min];
  return (
    <div className="mh-chart-wrap">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="mh-chart"
        role="img"
        aria-label={`${holder.name} quarterly holding history`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={w - pad.r} y1={y(tick)} y2={y(tick)} className="mh-grid" />
            <text x={pad.l - 6} y={y(tick) + 3} textAnchor="end" className="mh-tick">{tick.toFixed(2)}%</text>
          </g>
        ))}
        <path d={`${path} L${x(series.length - 1).toFixed(1)},${(h - pad.b).toFixed(1)} L${x(0).toFixed(1)},${(h - pad.b).toFixed(1)} Z`} fill={`url(#${gradId})`} />
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {series.map((point, index) => (
          <g key={`${point.label}-${index}`}>
            <circle cx={x(index)} cy={y(point.value)} r="3.2" fill="var(--accent)" stroke="var(--panel)" strokeWidth="1.2" />
            {(() => {
              const step = series.length > 8 ? Math.ceil(series.length / 4) : 1;
              return index === 0 || index === series.length - 1 || index % step === 0 ? (
                <text x={x(index)} y={h - 7} textAnchor="middle" className="mh-tick">{point.label}</text>
              ) : null;
            })()}
          </g>
        ))}
      </svg>
    </div>
  );
}

function HolderHistoryModal({
  holder,
  onClose,
  latestLabel,
  marketCap,
}: {
  holder: OwnershipInvestor | null;
  onClose: () => void;
  latestLabel: string;
  marketCap: number | null;
}) {
  if (!holder) return null;
  const series = [...holder.series].reverse();
  const status = holderStatus(holder);
  return (
    <Modal open onClose={onClose} title={holder.name} eyebrow={`Holder history · ${latestLabel}`} className="mh-modal">
      <div className="mh-summary">
        <span className="mf-k">Latest disclosed holding</span>
        <b>{holder.latest !== null ? formatPct(holder.latest) : '—'}</b>
        <span className={status.tone === 'up' ? 'up' : status.tone === 'down' ? 'down' : 'muted'}>
          {status.label}
          {holder.deltaPp !== null ? ` · ${fmtPp(holder.deltaPp)}` : ''}
        </span>
        {holder.latest !== null && marketCap != null && (
          <small>
            Estimated stake value ≈ ₹{((holder.latest / 100) * marketCap).toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr
          </small>
        )}
      </div>
      <HolderHistoryChart holder={holder} />
      <div className="mf-table-wrap mh-table-wrap">
        <table className="mf-table mh-table">
          <thead>
            <tr>
              <th>Quarter</th>
              <th className="num">Stake</th>
              <th className="num">Change</th>
            </tr>
          </thead>
          <tbody>
            {series.map((point, index) => {
              const previous = series[index + 1];
              const delta = previous ? Math.round((point.value - previous.value) * 100) / 100 : null;
              return (
                <tr key={`${point.label}-${index}`}>
                  <td>{point.label}</td>
                  <td className="num mono">{formatPct(point.value)}</td>
                  <td className={`num mono ${delta != null && delta > 0.005 ? 'up' : delta != null && delta < -0.005 ? 'down' : ''}`}>
                    {delta != null ? fmtPp(delta) : 'First disclosure'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mf-note">
        Quarterly shareholding disclosures, holders at or above 1% of equity. A missing quarter can mean the stake fell
        below 1%, not necessarily a sale.
      </p>
    </Modal>
  );
}

function SchemeRow({
  holder,
  selected,
  latestLabel,
  marketCapCr,
  onSelect,
}: {
  holder: OwnershipInvestor;
  selected: boolean;
  latestLabel: string;
  marketCapCr: number | null;
  onSelect: () => void;
}) {
  const status = holderStatus(holder);
  const estimate = estValueCr(holder.latest, marketCapCr);
  return (
    <tr className={selected ? 'on' : undefined}>
      <td>
        <button type="button" className="mf-scheme-btn" onClick={onSelect} aria-pressed={selected}>
          <span>{holder.name}</span>
          <small>
            {latestLabel} holder · {status.label}
          </small>
        </button>
      </td>
      <td className="num mono">{holder.latest !== null ? formatPct(holder.latest) : '—'}</td>
      <td className={`num mono ${status.tone === 'up' ? 'up' : status.tone === 'down' ? 'down' : ''}`}>
        {holder.deltaPp !== null ? fmtPp(holder.deltaPp) : holder.previous !== null ? 'Exited' : '—'}
      </td>
      <td className="num mono">{fmtEstimate(estimate)}</td>
      <td className="num">
        <button type="button" className="btn slim" onClick={onSelect} aria-pressed={selected}>
          Details
        </button>
      </td>
    </tr>
  );
}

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
  const gradId = `funds-nav-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const points = nav.points;
  if (points.length < 2) return null;
  const w = 600;
  const h = 200;
  const pad = { l: 50, r: 14, t: 16, b: 26 };
  const values = points.map((point) => point.nav);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const spread = Math.max(maxValue - minValue, maxValue * 0.01, 0.01);
  const min = Math.min(...values) - spread * 0.08;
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

function FundNavSection({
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

function FundDetail({
  holder,
  details,
  state,
  latestLabel,
  previousLabel,
  marketCapCr,
  companySymbol,
  nav,
  navState,
}: {
  holder: OwnershipInvestor | null;
  details: FundSchemeDetails | null;
  state: 'idle' | 'loading' | 'ready' | 'missing';
  latestLabel: string;
  previousLabel: string | null;
  marketCapCr: number | null;
  companySymbol: string;
  nav: FundNavHistory | null;
  navState: 'idle' | 'loading' | 'ready' | 'missing';
}) {
  if (!holder) {
    return <p className="hint mf-empty">Pick a scheme to see its AUM, portfolio holdings and other details.</p>;
  }
  const status = holderStatus(holder);
  const estimate = estValueCr(holder.latest, marketCapCr);
  return (
    <div className="mf-detail-body">
      <div className="mf-detail-holding">
        <div>
          <span className="mf-k">Holding in {companySymbol}</span>
          <b className="mf-holding-value">{holder.latest !== null ? formatPct(holder.latest) : '—'}</b>
        </div>
        <div className="mf-holding-meta">
          <span>
            {previousLabel ?? 'Prior quarter'} to {latestLabel}
          </span>
          <b className={status.tone === 'up' ? 'up' : status.tone === 'down' ? 'down' : 'muted'}>
            {holder.deltaPp !== null ? `${status.label} · ${fmtPp(holder.deltaPp)}` : status.label}
          </b>
          <span>Estimated stake value {fmtEstimate(estimate)}</span>
        </div>
      </div>

      {state === 'loading' ? (
        <p className="hint mf-empty">Loading AMFI scheme details…</p>
      ) : state === 'missing' || !details ? (
        <p className="hint mf-empty">
          Could not match “{cleanSchemeQuery(holder.name)}” in the AMFI scheme feed right now. The quarterly holding
          above still comes from the company filing.
        </p>
      ) : (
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
            Fetched {details.fetchedAt.slice(0, 10)}. AUM is fund-level across plans; expense ratios
            are plan-level. Holdings are the scheme’s disclosed portfolio, estimated values are stake × market cap.
          </p>
        </>
      )}
    </div>
  );
}

export default function Funds() {
  const [params] = useSearchParams();
  const symbol = (params.get('symbol') ?? '').trim().toUpperCase();
  const fundParam = (params.get('fund') ?? '').trim();
  const amcParam = (params.get('amc') ?? '').trim();

  const [ownership, setOwnership] = useState<OwnershipSnapshot | null>(null);
  const [stock, setStock] = useState<InstitutionalStock | null>(null);
  const [shareRow, setShareRow] = useState<ShareholdingRow | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'missing'>('idle');
  const [selectedName, setSelectedName] = useState('');
  const [details, setDetails] = useState<FundSchemeDetails | null>(null);
  const [detailState, setDetailState] = useState<'idle' | 'loading' | 'ready' | 'missing'>('idle');
  const [nav, setNav] = useState<FundNavHistory | null>(null);
  const [navState, setNavState] = useState<'idle' | 'loading' | 'ready' | 'missing'>('idle');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sortKey, setSortKey] = useState<FundSortKey>('latest');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!symbol) {
      setOwnership(null);
      setState('idle');
      return;
    }
    let live = true;
    setState('loading');
    setOwnership(null);
    setStock(null);
    setShareRow(null);
    setHistoryOpen(false);
    loadOwnership(symbol)
      .then((result) => {
        if (!live) return;
        setOwnership(result);
        setState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (live) setState('missing');
      });
    loadInstitutionalActivity()
      .then((artifact) => {
        if (live) setStock(stockActivity(artifact, symbol));
      })
      .catch(() => {
        if (live) setStock(null);
      });
    loadShareholding(symbol)
      .then((row) => {
        if (live) setShareRow(row);
      })
      .catch(() => {
        if (live) setShareRow(null);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  const allFunds = useMemo(() => mutualFundHolders(ownership), [ownership]);
  const funds = useMemo(() => allFunds.filter((holder) => matchesAmc(holder.name, amcParam)), [allFunds, amcParam]);
  const sortedFunds = useMemo(() => sortFundHolders(funds, sortKey, sortDir), [funds, sortKey, sortDir]);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(sortedFunds.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageFunds = sortedFunds.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [symbol, amcParam, sortKey, sortDir]);

  const toggleSort = (key: FundSortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };
  const sortArrow = (key: FundSortKey) => (sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');
  const ariaSort = (key: FundSortKey): 'ascending' | 'descending' | 'none' =>
    sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';

  useEffect(() => {
    setSelectedName((current) => {
      if (current && funds.some((holder) => holder.name === current)) return current;
      if (fundParam) {
        const wanted = fundParam.toLowerCase();
        const exact = funds.find((holder) => holder.name.toLowerCase() === wanted);
        if (exact) return exact.name;
        const partial = funds.find(
          (holder) =>
            holder.name.toLowerCase().includes(wanted) || wanted.includes(holder.name.toLowerCase()),
        );
        if (partial) return partial.name;
      }
      return funds[0]?.name ?? '';
    });
  }, [funds, fundParam]);

  useEffect(() => {
    if (!selectedName) {
      setDetails(null);
      setDetailState('idle');
      return;
    }
    let live = true;
    setDetails(null);
    setDetailState('loading');
    loadFundDetails(selectedName)
      .then((result) => {
        if (!live) return;
        setDetails(result);
        setDetailState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (!live) return;
        setDetails(null);
        setDetailState('missing');
      });
    return () => {
      live = false;
    };
  }, [selectedName]);

  useEffect(() => {
    const code = details?.schemeCode;
    if (!code || detailState !== 'ready') {
      setNav(null);
      setNavState('idle');
      return;
    }
    let live = true;
    setNav(null);
    setNavState('loading');
    loadFundNav(code)
      .then((result) => {
        if (!live) return;
        setNav(result);
        setNavState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (!live) return;
        setNav(null);
        setNavState('missing');
      });
    return () => {
      live = false;
    };
  }, [details?.schemeCode, detailState]);

  const activeHolder = funds.find((holder) => holder.name === selectedName) ?? null;
  const latestLabel = ownership?.quarters[ownership.quarters.length - 1]?.label ?? ownership?.asOf ?? 'latest filing';
  const previousLabel =
    ownership && ownership.quarters.length >= 2 ? ownership.quarters[ownership.quarters.length - 2]?.label ?? null : null;
  const marketCapCr = stock?.marketCapCr ?? shareRow?.ratios?.marketCapCr ?? null;
  const combinedHolding = funds.reduce((sum, holder) => sum + (holder.latest ?? 0), 0);
  const combinedDelta = funds.reduce((sum, holder) => sum + (holder.deltaPp ?? 0), 0);

  if (!symbol) {
    return (
      <div className="mf-page">
        <header className="mf-head">
          <div>
            <h1>Mutual funds</h1>
            <p>
              Open this page from a stock’s shareholding section or from an FII/DII named deal to see the mutual funds
              invested in that company.
            </p>
          </div>
        </header>
        <section className="mf-panel mf-empty-panel">
          <h2>Choose a company first</h2>
          <p>
            Mutual-fund holdings are read from a company&apos;s quarterly shareholding filing. Search any stock in the
            bar above, or open one of these starting points.
          </p>
          <div className="mf-empty-actions">
            <Link className="btn primary" to="/stock/RELIANCE">Open Reliance Industries</Link>
            <Link className="btn" to="/screener">Browse the screener</Link>
            <Link className="btn" to="/insights">Market insights</Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mf-page">
      <header className="mf-head">
        <div>
          <span className="mf-kicker">Institutional holdings</span>
          <h1>
            Mutual funds holding {symbol}
            <small>{latestLabel} quarterly filing</small>
          </h1>
          <p>
            Mutual-fund schemes and ETFs disclosed as DII holders (≥1% of the company), with scheme AUM, portfolio
            holdings and fund details. Use the stock page for the full FII/DII ownership trend.
          </p>
        </div>
        <div className="mf-head-links">
          <Link to={`/stock/${symbol}`}>Open {symbol} stock page</Link>
          {amcParam ? (
            <a href={fundPageHref({ symbol, fund: selectedName })}>
              Fund house filter: {amcParam} · clear
            </a>
          ) : null}
        </div>
      </header>

      {state === 'loading' ? (
        <section className="mf-panel">
          <p className="hint mf-empty">Loading institutional holders for {symbol}…</p>
        </section>
      ) : state === 'missing' || !ownership ? (
        <section className="mf-panel">
          <p className="hint mf-empty">Shareholding and mutual-fund holder data is not available for {symbol} yet.</p>
        </section>
      ) : (
        <>
          <section className="mf-summary">
            <div>
              <span className="mf-k">Disclosed mutual funds</span>
              <b>{funds.length}</b>
            </div>
            <div>
              <span className="mf-k">Combined stake in {symbol}</span>
              <b>{formatPct(combinedHolding)}</b>
            </div>
            <div>
              <span className="mf-k">Quarter change</span>
              <b className={combinedDelta > 0.005 ? 'up' : combinedDelta < -0.005 ? 'down' : ''}>
                {fmtPp(combinedDelta)}
              </b>
            </div>
            <div>
              <span className="mf-k">Market cap base</span>
              <b>{marketCapCr !== null ? `₹${marketCapCr.toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr` : '—'}</b>
            </div>
          </section>

          <div className="mf-layout">
            <section className="mf-panel mf-list-panel">
              <div className="mf-panel-head">
                <h2>Schemes holding {symbol}</h2>
                <span>
                  {funds.length} of {allFunds.length} disclosed fund holders
                </span>
              </div>
              {funds.length === 0 ? (
                <p className="hint mf-empty">
                  {amcParam
                    ? `No mutual-fund scheme from ${amcParam} disclosed a ≥1% holding in ${symbol} in ${latestLabel}. Named NSE deals can still exist without crossing the filing threshold.`
                    : `No mutual-fund scheme disclosed a ≥1% holding in ${symbol} in ${latestLabel}.`}
                </p>
              ) : (
                <div className="mf-table-wrap">
                  <table className="mf-table">
                    <thead>
                      <tr>
                        <th scope="col" aria-sort={ariaSort('name')}>
                          <button type="button" className="ow-sort" onClick={() => toggleSort('name')}>
                            Scheme{sortArrow('name')}
                          </button>
                        </th>
                        <th scope="col" className="num" aria-sort={ariaSort('latest')}>
                          <button type="button" className="ow-sort" onClick={() => toggleSort('latest')}>
                            {latestLabel}{sortArrow('latest')}
                          </button>
                        </th>
                        <th scope="col" className="num" aria-sort={ariaSort('delta')}>
                          <button type="button" className="ow-sort" onClick={() => toggleSort('delta')}>
                            QoQ{sortArrow('delta')}
                          </button>
                        </th>
                        <th scope="col" className="num">Stake value</th>
                        <th scope="col" className="num">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageFunds.map((holder) => (
                        <SchemeRow
                          key={holder.name}
                          holder={holder}
                          selected={holder.name === selectedName}
                          latestLabel={latestLabel}
                          marketCapCr={marketCapCr}
                          onSelect={() => setSelectedName(holder.name)}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {sortedFunds.length > pageSize && (
                <div className="ow-mf-pager">
                  <span className="ow-mf-count">
                    Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedFunds.length)} of{' '}
                    {sortedFunds.length} schemes
                  </span>
                  <div className="ow-mf-pager-btns">
                    <button
                      type="button"
                      className="btn slim"
                      disabled={safePage <= 1}
                      onClick={() => setPage(Math.max(1, safePage - 1))}
                    >
                      Previous
                    </button>
                    <span className="ow-mf-page mono">
                      Page {safePage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      className="btn slim"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
              <p className="mf-note">
                Quarterly shareholding disclosures. Only holders at or above 1% are named;
                small or newly exited positions can be absent. Stake value is an estimate at the current market cap.
              </p>
            </section>

            <section className="mf-panel mf-detail-panel">
              <div className="mf-panel-head">
                <h2>Scheme details</h2>
                {activeHolder ? (
                  <button type="button" className="mf-link-btn" onClick={() => setHistoryOpen(true)}>
                    Holder history
                  </button>
                ) : null}
              </div>
              <h3 className="mf-scheme-title">{activeHolder?.name ?? 'No scheme selected'}</h3>
              <FundDetail
                holder={activeHolder}
                details={details}
                state={detailState}
                latestLabel={latestLabel}
                previousLabel={previousLabel}
                marketCapCr={marketCapCr}
                companySymbol={symbol}
                nav={nav}
                navState={navState}
              />
            </section>
          </div>
        </>
      )}

      <MutualFundTrackerPanel symbol={symbol} />
      <HolderHistoryModal
        holder={historyOpen ? activeHolder : null}
        onClose={() => setHistoryOpen(false)}
        latestLabel={latestLabel}
        marketCap={marketCapCr}
      />
    </div>
  );
}
