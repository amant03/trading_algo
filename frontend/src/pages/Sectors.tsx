import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import StockLink from '../components/StockLink';
import { loadSectorAnalysis, type SectorAnalysis } from '../lib/sectorAnalysis';
import {
  loadSectorFundamentals,
  type SectorFundamentalsArtifact,
} from '../lib/sectorFundamentals';
import SectorCombinedView from '../components/SectorCombinedView';
import SectorFundamentalView from '../components/SectorFundamentalView';
import {
  REGIMES,
  cleanSectorName,
  countByRegime,
  defaultSortDirFor,
  filterAndSortSectors,
  regimeLabel,
  regimeOf,
  type RegimeFilter,
  type SectorSortKey,
  type SortDir,
} from '../lib/sectorBoard';
import { cls, fmt, fmtPct } from '../format';
import './sectors.css';

const pct1 = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n) ? '—' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;

const scoreText = (n: number | null | undefined, signed = false): string => {
  if (n == null || !Number.isFinite(n)) return '—';
  const rounded = Math.round(n);
  return `${signed && rounded > 0 ? '+' : ''}${rounded}`;
};

const returnTone = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n) ? '' : n > 0 ? 'up' : n < 0 ? 'down' : '';

const money = (n: number): string =>
  `${n > 0 ? '+' : n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;

interface ColumnDef {
  key: SectorSortKey;
  label: string;
  className: string;
  numeric: boolean;
}

const COLUMNS: readonly ColumnDef[] = [
  { key: 'name', label: 'Sector', className: 'sec-col-sector', numeric: false },
  { key: 'regime', label: 'Regime', className: 'sec-col-regime', numeric: false },
  { key: 'score', label: 'Score', className: 'sec-col-score', numeric: true },
  { key: 'rs', label: 'Rel. strength', className: 'sec-col-rs', numeric: true },
  { key: 'momentum', label: 'Momentum', className: 'sec-col-momentum', numeric: true },
  { key: 'weekly', label: '1 week', className: 'sec-col-weekly', numeric: true },
  { key: 'monthly', label: '1 month', className: 'sec-col-monthly', numeric: true },
  { key: 'breadth', label: 'Breadth', className: 'sec-col-breadth', numeric: true },
  { key: 'leader', label: 'Top stock (1M)', className: 'sec-col-leader', numeric: false },
];

function SectorBoardTable({
  rows,
  totalCount,
  sortKey,
  sortDir,
  onSort,
  onResetFilters,
}: {
  rows: SectorAnalysis['sectors'];
  totalCount: number;
  sortKey: SectorSortKey;
  sortDir: SortDir;
  onSort: (key: SectorSortKey) => void;
  onResetFilters: () => void;
}) {
  return (
    <div className="sec-table-wrap">
      <table className="sec-board-table">
        <thead>
          <tr>
            {COLUMNS.map((col) => {
              const active = sortKey === col.key;
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={cls(col.className, col.numeric && 'num', active && 'is-sorted')}
                >
                  <button type="button" className="sec-th-btn" onClick={() => onSort(col.key)}>
                    <span>{col.label}</span>
                    {active && (
                      <svg
                        className="sec-sort-icon"
                        viewBox="0 0 12 12"
                        width="11"
                        height="11"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d={sortDir === 'asc' ? 'M2.5 7.5L6 4l3.5 3.5' : 'M2.5 4.5L6 8l3.5-3.5'}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const q = regimeOf(s);
            return (
              <tr key={s.slug} data-regime={q} data-slug={s.slug}>
                <td className="sec-col-sector" data-cell="sector">
                  <Link to={`/sector/${s.slug}`} className="sec-sector-link">
                    {cleanSectorName(s.name)}
                  </Link>
                </td>
                <td className="sec-col-regime" data-cell="regime">
                  <span className="sec-regime-text">{regimeLabel(q)}</span>
                </td>
                <td className="num sec-col-score" data-cell="score">{scoreText(s.rotationScore)}</td>
                <td className="num sec-col-rs" data-cell="rs">{scoreText(s.rsScore, true)}</td>
                <td className="num sec-col-momentum" data-cell="momentum">{scoreText(s.momentumScore, true)}</td>
                <td className={cls('num', 'sec-col-weekly', returnTone(s.weeklyReturn))} data-cell="weekly">
                  {pct1(s.weeklyReturn)}
                </td>
                <td className={cls('num', 'sec-col-monthly', returnTone(s.monthlyReturn))} data-cell="monthly">
                  {pct1(s.monthlyReturn)}
                </td>
                <td className="num sec-col-breadth" data-cell="breadth">
                  {Number.isFinite(s.breadth) ? `${s.breadth}%` : '—'}
                </td>
                <td className="sec-col-leader" data-cell="leader">
                  {s.topStock ? (
                    <span className="sec-leader">
                      <StockLink symbol={s.topStock.symbol} className="sec-leader-link">
                        {s.topStock.symbol}
                      </StockLink>
                      <span className={cls('sec-leader-ret', returnTone(s.topStock.return))}>
                        {pct1(s.topStock.return)}
                      </span>
                    </span>
                  ) : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="sec-no-results">
          No sectors match the current filter.{' '}
          <button type="button" className="sec-text-btn" onClick={onResetFilters}>
            Clear filters
          </button>
          {totalCount > 0 ? ` (${totalCount} sectors in the full list)` : ''}
        </p>
      )}
    </div>
  );
}

function RrgChart({ data }: { data: SectorAnalysis }) {
  const navigate = useNavigate();
  const [focusedSlug, setFocusedSlug] = useState<string | null>(null);
  const W = 980;
  const H = 520;
  const pad = { l: 52, r: 24, t: 26, b: 46 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (v: number) => pad.l + ((Math.max(-100, Math.min(100, v)) + 100) / 200) * iw;
  const y = (v: number) => pad.t + ih - ((Math.max(-100, Math.min(100, v)) + 100) / 200) * ih;

  const placed: { x1: number; x2: number; y1: number; y2: number }[] = [];
  const labelSet = new Set<string>();
  for (const s of [...data.sectors].sort((a, b) => b.rotationScore - a.rotationScore)) {
    const lx = x(s.rsScore) + 9;
    const ly = y(s.momentumScore) - 5;
    const w = cleanSectorName(s.name).length * 6.2 + 8;
    const box = { x1: lx, x2: lx + w, y1: ly, y2: ly + 13 };
    if (box.x2 > W - pad.r || box.y1 < pad.t || box.y2 > H - pad.b) continue;
    if (placed.some((p) => box.x1 < p.x2 && box.x2 > p.x1 && box.y1 < p.y2 && box.y2 > p.y1)) continue;
    placed.push(box);
    labelSet.add(s.slug);
  }

  const trailSessions = Math.min(8, data.history.dates.length);
  const trailDates = data.history.dates.slice(-trailSessions);
  const smooth = (values: number[], alpha = 0.45): number[] => {
    if (!values.length) return [];
    let e = values[0];
    return values.map((v) => {
      e = e + alpha * (v - e);
      return e;
    });
  };

  return (
    <div className="sec-rrg-panel-flat">
      <div className="sec-rrg-scroll">
        <svg className="sec-rrg" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Relative rotation graph of sectors">
          <rect x={pad.l} y={pad.t} width={iw} height={ih} fill="var(--panel)" stroke="var(--line)" />
          {[-100, -50, 0, 50, 100].map((t) => (
            <g key={`x${t}`}>
              <line x1={x(t)} x2={x(t)} y1={pad.t} y2={pad.t + ih} stroke={t === 0 ? 'var(--line2)' : 'var(--line)'} strokeWidth={1} />
              <text x={x(t)} y={H - 20} textAnchor="middle" className="sec-rrg-tick">{t}</text>
            </g>
          ))}
          {[-100, -50, 0, 50, 100].map((t) => (
            <g key={`y${t}`}>
              <line x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--line2)' : 'var(--line)'} strokeWidth={1} />
              <text x={pad.l - 9} y={y(t) + 4} textAnchor="end" className="sec-rrg-tick">{t}</text>
            </g>
          ))}

          <text x={pad.l + 12} y={pad.t + 20} className="sec-rrg-quad">{regimeLabel('improving')}</text>
          <text x={pad.l + iw - 12} y={pad.t + 20} textAnchor="end" className="sec-rrg-quad">{regimeLabel('leading')}</text>
          <text x={pad.l + 12} y={pad.t + ih - 12} className="sec-rrg-quad">{regimeLabel('lagging')}</text>
          <text x={pad.l + iw - 12} y={pad.t + ih - 12} textAnchor="end" className="sec-rrg-quad">{regimeLabel('weakening')}</text>
          <text x={pad.l + iw / 2} y={H - 3} textAnchor="middle" className="sec-rrg-axis">Relative strength</text>
          <text transform={`translate(14 ${pad.t + ih / 2}) rotate(-90)`} textAnchor="middle" className="sec-rrg-axis">Momentum</text>

          {data.sectors.map((s) => {
            const pts = trailDates
              .map((d) => data.history.snapshots[d]?.[s.slug])
              .filter(Boolean) as { rs: number; mom: number }[];
            if (pts.length < 2) return null;
            const rsSm = smooth(pts.map((p) => p.rs));
            const momSm = smooth(pts.map((p) => p.mom));
            const back = Math.min(5, rsSm.length - 1);
            const cx = x(s.rsScore);
            const cy = y(s.momentumScore);
            const dx = cx - x(rsSm[rsSm.length - 1 - back]);
            const dy = cy - y(momSm[momSm.length - 1 - back]);
            const len = Math.hypot(dx, dy);
            if (len < 3) return null;
            const ux = dx / len;
            const uy = dy / len;
            const tail = Math.min(20, Math.max(8, len * 0.55));
            return (
              <line
                key={`tail-${s.slug}`}
                x1={cx - ux * tail}
                y1={cy - uy * tail}
                x2={cx}
                y2={cy}
                stroke="var(--line2)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            );
          })}

          {data.sectors.map((s) => {
            const cx = x(s.rsScore);
            const cy = y(s.momentumScore);
            const label = cleanSectorName(s.name);
            const isFocused = focusedSlug === s.slug;
            return (
              <g
                key={s.slug}
                className="sec-rrg-point"
                role="button"
                tabIndex={0}
                aria-label={`${label}: ${regimeLabel(regimeOf(s))}, relative strength ${scoreText(s.rsScore)}, momentum ${scoreText(s.momentumScore, true)}, score ${scoreText(s.rotationScore)}`}
                onClick={() => navigate(`/sector/${s.slug}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/sector/${s.slug}`);
                  }
                }}
                onFocus={() => setFocusedSlug(s.slug)}
                onBlur={() => setFocusedSlug((cur) => (cur === s.slug ? null : cur))}
              >
                <title>{`${label} · ${regimeLabel(regimeOf(s))} · RS ${scoreText(s.rsScore)} · momentum ${scoreText(s.momentumScore, true)} · score ${scoreText(s.rotationScore)}`}</title>
                <circle className="sec-rrg-dot" cx={cx} cy={cy} r={isFocused ? 6.5 : 4.5} fill="var(--accent)" stroke="var(--panel)" strokeWidth="1.5" />
                {(labelSet.has(s.slug) || isFocused) && (
                  <text
                    x={Math.min(W - pad.r - 90, Math.max(pad.l + 4, cx + 9))}
                    y={Math.min(H - pad.b - 4, Math.max(pad.t + 12, cy + 4))}
                    className="sec-rrg-label"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="sec-rrg-caption">
        Horizontal axis: relative strength score (−100 to +100). Vertical axis: 21-session momentum score. Short tails show movement over the last {trailSessions} stored sessions.
      </p>
    </div>
  );
}

function EdgePanel({ data }: { data: SectorAnalysis }) {
  const edge = data.edge;
  if (!edge) return null;
  const lead = edge.transitions?.find((t) => t.quadrant === 'leading');
  const imp = edge.transitions?.find((t) => t.quadrant === 'improving');
  const brain = edge.brain;

  return (
    <section className="sec-evidence-section" aria-labelledby="sec-evidence-heading">
      <div className="sec-section-head-simple">
        <h2 id="sec-evidence-heading">Forward returns by regime</h2>
        <p>
          Average return over the next {edge.horizon} sessions after each sector close in stored history. The overlay holds only Leading and Improving sectors, rebalanced every 5 sessions.
        </p>
      </div>
      <div className="sec-evidence-grid">
        <div className="sec-evidence-main">
          <div className="sec-table-wrap">
            <table className="sec-sub-table">
              <thead>
                <tr>
                  <th scope="col">Regime</th>
                  <th scope="col" className="num">Avg {edge.horizon}d</th>
                  <th scope="col" className="num">Positive</th>
                  <th scope="col" className="num">Vs NIFTY</th>
                  <th scope="col" className="num">Samples</th>
                </tr>
              </thead>
              <tbody>
                {REGIMES.map((meta) => {
                  const r = edge.byQuadrant.find((x) => x.quadrant === meta.id);
                  if (!r) return null;
                  return (
                    <tr key={meta.id}>
                      <td>{meta.label}</td>
                      <td className={cls('num', returnTone(r.avgForwardReturn))}>{pct1(r.avgForwardReturn)}</td>
                      <td className="num">{r.hitRate.toFixed(0)}%</td>
                      <td className={cls('num', returnTone(r.avgExcess))}>{pct1(r.avgExcess)}</td>
                      <td className="num sec-dim-cell">{r.samples.toLocaleString('en-IN')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {lead && imp && (
            <p className="sec-evidence-note">
              Leading baskets finished positive {lead.positiveForward.toFixed(0)}% of the time and stayed Leading {lead.becameLeading.toFixed(0)}% of the time. Improving baskets became Leading {imp.becameLeading.toFixed(0)}% of the time.
            </p>
          )}
        </div>
        <dl className="sec-edge-dl">
          <div className="sec-edge-dl-row">
            <dt>Overlay return</dt>
            <dd className={returnTone(edge.overlay.totalReturn)}>{pct1(edge.overlay.totalReturn)}</dd>
            <dd className="sec-dl-sub">NIFTY {pct1(edge.overlay.benchmarkReturn)} over {edge.overlay.days} sessions</dd>
          </div>
          <div className="sec-edge-dl-row">
            <dt>Excess vs NIFTY</dt>
            <dd className={returnTone(edge.overlay.excess)}>{pct1(edge.overlay.excess)}</dd>
            <dd className="sec-dl-sub">{edge.overlay.blocks} rebalance blocks, {edge.overlay.avgSectorsHeld.toFixed(0)} sectors held on average</dd>
          </div>
          <div className="sec-edge-dl-row">
            <dt>Block win rate</dt>
            <dd>{edge.overlay.winRate.toFixed(0)}%</dd>
            <dd className="sec-dl-sub">5-session rebalance periods beating NIFTY</dd>
          </div>
          <div className="sec-edge-dl-row">
            <dt>Max drawdown</dt>
            <dd className={returnTone(edge.overlay.maxDrawdown)}>{pct1(edge.overlay.maxDrawdown)}</dd>
            <dd className="sec-dl-sub">NIFTY {pct1(edge.overlay.benchmarkMaxDrawdown)}</dd>
          </div>
        </dl>
      </div>

      {brain && brain.trades > 0 && (
        <div className="sec-brain-block">
          <div className="sec-brain-head">
            <h3>Paper Trades by regime</h3>
            <Link to="/paper?tab=brain" className="sec-text-link">Open Paper Trades</Link>
          </div>
          <div className="sec-table-wrap">
            <table className="sec-sub-table">
              <thead>
                <tr>
                  <th scope="col">Regime</th>
                  <th scope="col" className="num">Trades</th>
                  <th scope="col" className="num">Win rate</th>
                  <th scope="col" className="num">Avg return</th>
                  <th scope="col" className="num">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {brain.byQuadrant.map((b) => (
                  <tr key={b.quadrant}>
                    <td>{regimeLabel(b.quadrant)}</td>
                    <td className="num">{b.trades}</td>
                    <td className="num">{b.winRate.toFixed(0)}%</td>
                    <td className={cls('num', returnTone(b.avgRet))}>{pct1(b.avgRet)}</td>
                    <td className={cls('num', returnTone(b.net))}>{money(b.net)}</td>
                  </tr>
                ))}
                {brain.uplift && (
                  <tr className="sec-brain-uplift">
                    <td>Filter vs all trades</td>
                    <td className="num">—</td>
                    <td className="num">
                      {brain.uplift.winRatePts >= 0 ? '+' : ''}{brain.uplift.winRatePts.toFixed(0)} pts
                    </td>
                    <td className="num">—</td>
                    <td className={cls('num', returnTone(brain.uplift.net))}>{money(brain.uplift.net)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {brain.uplift && (
            <p className="sec-evidence-note">
              Filter row compares paper trades in Leading and Improving sectors against all sector paper trades; {brain.uplift.losingTradesRemoved} losing trades in Weakening and Lagging sectors were excluded. Simulated paper trades, not live execution.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function TechnicalDesk({ data }: { data: SectorAnalysis }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [regime, setRegime] = useState<RegimeFilter>('all');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SectorSortKey>('score');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const view: 'table' | 'chart' = searchParams.get('view') === 'chart' ? 'chart' : 'table';
  const setView = (next: 'table' | 'chart') => {
    const params = new URLSearchParams(searchParams);
    if (next === 'chart') params.set('view', 'chart');
    else params.delete('view');
    setSearchParams(params, { replace: true });
  };

  const allSectors = data.sectors ?? [];
  const counts = useMemo(() => countByRegime(allSectors), [allSectors]);
  const rows = useMemo(
    () => filterAndSortSectors(allSectors, { regime, query, sortKey, sortDir }),
    [allSectors, regime, query, sortKey, sortDir],
  );

  const handleSort = (key: SectorSortKey) => {
    if (key === sortKey) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(defaultSortDirFor(key));
    }
  };

  const asOf = new Date(`${data.asOf}T12:00:00+05:30`).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
  });
  const generatedLabel = `${new Date(data.generatedAt).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata',
  })} IST`;
  const totalCount = allSectors.length;
  const marketBreadth = Number.isFinite(data.header?.marketBreadth) ? data.header.marketBreadth : 0;

  return (
    <div className="sec-board-page">
      <header className="sec-board-header">
        <div className="sec-header-top">
          <h1>Sectors</h1>
          <div className="sec-header-meta">
            <span className="sec-meta-item">
              <span className="sec-meta-label">{data.benchmark.name}</span>{' '}
              <span className="sec-fig">{fmt(data.benchmark.price)}</span>{' '}
              <span className={cls('sec-fig', returnTone(data.benchmark.changePct))}>
                {fmtPct(data.benchmark.changePct)}
              </span>
            </span>
            <span className="sec-meta-sep" aria-hidden="true">·</span>
            <span className="sec-meta-item">Close {asOf}</span>
          </div>
        </div>
        <p className="sec-header-sub">
          Equal-weight NSE baskets scored against NIFTY 50 by relative strength and its 21-session momentum change: Score = <span className="sec-nowrap">0.6 × relative strength + 0.4 × momentum</span>.
        </p>
      </header>

      <section className="sec-summary-strip" aria-label="Regime counts and market breadth">
        {REGIMES.map((meta) => (
          <div key={meta.id} className="sec-summary-item">
            <div className="sec-summary-line">
              <span className="sec-summary-count">{counts[meta.id]}</span>
              <span className="sec-summary-label">{meta.label}</span>
            </div>
            <div className="sec-summary-sub">{meta.subtitle}</div>
          </div>
        ))}
        <div className="sec-summary-item sec-summary-breadth">
          <div className="sec-summary-line">
            <span className="sec-summary-count">{marketBreadth}%</span>
            <span className="sec-summary-label">Market breadth</span>
          </div>
          <div className="sec-summary-sub">Above 50-day average</div>
        </div>
      </section>

      <section className="sec-board-section" aria-labelledby="sector-ranking-heading">
        <div className="sec-board-head">
          <div className="sec-board-title">
            <h2 id="sector-ranking-heading">Sector ranking</h2>
            <p className="sec-result-count" aria-live="polite">
              Showing {rows.length} of {totalCount} sectors
            </p>
          </div>
          <div className="sec-board-controls">
            <label className="sec-search-label">
              <span className="sr-only">Filter sectors</span>
              <input
                type="search"
                className="sec-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter sectors"
                aria-label="Filter sectors"
              />
            </label>
            <div className="sec-view-switch" role="group" aria-label="Sector view">
              <button
                type="button"
                aria-pressed={view === 'table'}
                onClick={() => setView('table')}
              >
                Table
              </button>
              <button
                type="button"
                aria-pressed={view === 'chart'}
                onClick={() => setView('chart')}
              >
                Rotation chart
              </button>
            </div>
          </div>
        </div>

        <div className="sec-filter-bar">
          <div className="sec-regime-filters" role="group" aria-label="Filter by regime">
            <button
              type="button"
              className={cls('sec-filter-btn', regime === 'all' && 'is-active')}
              aria-pressed={regime === 'all'}
              data-regime-filter="all"
              onClick={() => setRegime('all')}
            >
              All sectors <span className="sec-filter-count">{totalCount}</span>
            </button>
            {REGIMES.map((meta) => (
              <button
                key={meta.id}
                type="button"
                className={cls('sec-filter-btn', regime === meta.id && 'is-active')}
                aria-pressed={regime === meta.id}
                data-regime-filter={meta.id}
                onClick={() => setRegime(meta.id)}
              >
                {meta.label} <span className="sec-filter-count">{counts[meta.id]}</span>
              </button>
            ))}
          </div>
          <p className="sec-filter-note">Breadth is the share of constituents above their 50-day average.</p>
        </div>

        {view === 'table' ? (
          <SectorBoardTable
            rows={rows}
            totalCount={totalCount}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={handleSort}
            onResetFilters={() => {
              setRegime('all');
              setQuery('');
            }}
          />
        ) : (
          <RrgChart data={data} />
        )}
      </section>

      <EdgePanel data={data} />

      <section className="sec-method-section" aria-label="Methodology and data freshness">
        <details className="sec-method-details">
          <summary>How scores work</summary>
          <dl className="sec-method-dl">
            <div>
              <dt>Formula</dt>
              <dd>Score = 0.6 × relative strength + 0.4 × momentum. Scores range from −100 to +100.</dd>
            </div>
            <div>
              <dt>Baskets</dt>
              <dd>Equal-weight baskets built from covered NSE companies by stored industry classification. One stock belongs to one basket; the eight largest names form the index.</dd>
            </div>
            <div>
              <dt>Relative strength</dt>
              <dd>{data.method.rs}</dd>
            </div>
            <div>
              <dt>Momentum</dt>
              <dd>{data.method.momentum}</dd>
            </div>
            <div className="sec-method-regimes">
              <dt>Regime definitions</dt>
              <dd>
                {REGIMES.map((r) => `${r.label}: ${r.rule} (${r.subtitle.toLowerCase()})`).join('; ')}.
              </dd>
            </div>
          </dl>
        </details>
        <p className="sec-source-note">
          Rankings use the published sector scan of {totalCount} baskets from {asOf} close, generated {generatedLabel}. Method horizon: {data.method.horizon} Educational research, not investment advice.
        </p>
      </section>
    </div>
  );
}

type SectorView = 'combined' | 'fundamental' | 'technical';

const VIEW_TABS: { id: SectorView; label: string }[] = [
  { id: 'combined', label: 'Combined' },
  { id: 'fundamental', label: 'Fundamental' },
  { id: 'technical', label: 'Technical' },
];

export default function Sectors() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<SectorAnalysis | null>(null);
  const [pulse, setPulse] = useState<SectorFundamentalsArtifact | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void Promise.all([loadSectorAnalysis(), loadSectorFundamentals()]).then(([analysis, fundamentals]) => {
      if (!alive) return;
      setData(analysis);
      setPulse(fundamentals);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const rawTab = searchParams.get('tab');
  const legacyChart = searchParams.get('view') === 'chart';
  const tab: SectorView =
    rawTab === 'technical' || rawTab === 'fundamental' || rawTab === 'combined'
      ? rawTab
      : legacyChart
        ? 'technical'
        : 'combined';

  const setTab = (next: SectorView): void => {
    const params = new URLSearchParams(searchParams);
    if (next === 'combined') params.delete('tab');
    else params.set('tab', next);
    if (next !== 'technical') params.delete('view');
    setSearchParams(params, { replace: true });
  };

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const next = VIEW_TABS[(index + delta + VIEW_TABS.length) % VIEW_TABS.length];
    setTab(next.id);
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>(`#sec-tab-${next.id}`)
      ?.focus();
  };

  if (loading) {
    return (
      <div className="sec-board-page">
        <div className="empty sec-loading">Loading sectors...</div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="sec-board-page">
        <header className="sec-board-header">
          <h1>Sectors</h1>
          <p className="sec-header-sub">Sector analysis has not been published yet. Please try again later.</p>
        </header>
      </div>
    );
  }

  return (
    <div className="secv-shell">
      <nav className="secv-tabs" role="tablist" aria-label="Sector views">
        {VIEW_TABS.map((item, index) => (
          <button
            key={item.id}
            id={`sec-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`sec-panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            className={tab === item.id ? 'active' : ''}
            onClick={() => setTab(item.id)}
            onKeyDown={(event) => onTabKeyDown(event, index)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div
        className="secv-panel-wrap"
        id={`sec-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`sec-tab-${tab}`}
      >
        {tab === 'combined' &&
          (pulse ? (
            <SectorCombinedView analysis={data} pulse={pulse} />
          ) : (
            <div className="empty sec-loading">
              Sector fundamentals are not published yet. Run <code>npx tsx scripts/ci/sector-fundamentals.ts</code>.
            </div>
          ))}
        {tab === 'fundamental' &&
          (pulse ? (
            <SectorFundamentalView pulse={pulse} />
          ) : (
            <div className="empty sec-loading">
              Sector fundamentals are not published yet. Run <code>npx tsx scripts/ci/sector-fundamentals.ts</code>.
            </div>
          ))}
        {tab === 'technical' && <TechnicalDesk data={data} />}
      </div>
    </div>
  );
}
