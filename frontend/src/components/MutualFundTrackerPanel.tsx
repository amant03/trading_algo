import { useEffect, useMemo, useState } from 'react';
import Modal from './Modal';
import { FundSchemeDetailsBody } from './FundSchemeDetails';
import {
  loadFundDetails,
  loadFundNav,
  loadMutualFundTracker,
  type FundNavHistory,
  type FundSchemeDetails,
  type MutualFundTracker,
  type MutualFundTrackerRow,
} from '../lib/funds';

const PAGE = 25;

type TrackerSortKey = 'name' | 'shares' | 'previousShares' | 'changeShares' | 'aumCr' | 'pctOfAum';
type SortDir = 'asc' | 'desc';

function fmtShares(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${(abs / 1e5).toFixed(2)} L`;
  return abs.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function fmtShareChange(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${fmtShares(Math.abs(value))}`;
}

function fmtAum(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (value >= 1000) return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })} cr`;
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })} cr`;
}

function compareRows(a: MutualFundTrackerRow, b: MutualFundTrackerRow, key: TrackerSortKey): number {
  if (key === 'name') return a.name.localeCompare(b.name);
  const av = a[key];
  const bv = b[key];
  if (av == null && bv == null) return a.name.localeCompare(b.name);
  if (av == null) return 1;
  if (bv == null) return -1;
  return av - bv;
}

function TrackerFundDetailsModal({
  row,
  symbol,
  onClose,
}: {
  row: MutualFundTrackerRow | null;
  symbol: string;
  onClose: () => void;
}) {
  const [details, setDetails] = useState<FundSchemeDetails | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'missing'>('idle');
  const [nav, setNav] = useState<FundNavHistory | null>(null);
  const [navState, setNavState] = useState<'idle' | 'loading' | 'ready' | 'missing'>('idle');

  useEffect(() => {
    if (!row) {
      setDetails(null);
      setState('idle');
      return;
    }
    let live = true;
    setDetails(null);
    setState('loading');
    loadFundDetails(row.name)
      .then((result) => {
        if (!live) return;
        setDetails(result);
        setState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (!live) return;
        setDetails(null);
        setState('missing');
      });
    return () => {
      live = false;
    };
  }, [row]);

  useEffect(() => {
    const code = details?.schemeCode;
    if (!code || state !== 'ready') {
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
  }, [details?.schemeCode, state]);

  if (!row) return null;
  return (
    <Modal
      open
      onClose={onClose}
      title={row.name}
      eyebrow={`Fund details · ${row.fundHouse ?? 'AMFI disclosure'} · holds ${symbol}`}
      className="mh-modal"
    >
      <div className="mf-tracker-detail-summary">
        <span className="mf-k">Shares held in {symbol}</span>
        <b className="mf-holding-value">{fmtShares(row.shares)}</b>
        <span className={row.changeShares != null && row.changeShares > 0 ? 'up' : row.changeShares != null && row.changeShares < 0 ? 'down' : 'muted'}>
          {fmtShareChange(row.changeShares)} vs prior month
        </span>
        <span>{row.fundHouse ?? 'Fund house not disclosed'}{row.manager ? ` · ${row.manager}` : ''}</span>
      </div>
      <FundSchemeDetailsBody
        details={details}
        state={state}
        companySymbol={symbol}
        nav={nav}
        navState={navState}
      />
    </Modal>
  );
}

export default function MutualFundTrackerPanel({ symbol }: { symbol: string }) {
  const [tracker, setTracker] = useState<MutualFundTracker | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [sortKey, setSortKey] = useState<TrackerSortKey>('shares');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [selected, setSelected] = useState<MutualFundTrackerRow | null>(null);

  useEffect(() => {
    let live = true;
    setTracker(null);
    setState('loading');
    setQuery('');
    setShowAll(false);
    setSelected(null);
    loadMutualFundTracker(symbol)
      .then((result) => {
        if (!live) return;
        setTracker(result);
        setState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (live) setState('missing');
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  useEffect(() => {
    setShowAll(false);
  }, [query, sortKey, sortDir]);

  const filtered = useMemo(() => {
    if (!tracker) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return tracker.funds;
    return tracker.funds.filter((row) =>
      `${row.name} ${row.fundHouse ?? ''} ${row.manager ?? ''}`.toLowerCase().includes(needle),
    );
  }, [tracker, query]);

  const sorted = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const cmp = compareRows(a, b, sortKey);
      if (sortKey !== 'name' && (a[sortKey] == null) !== (b[sortKey] == null)) return cmp;
      return dir * cmp || a.name.localeCompare(b.name);
    });
  }, [filtered, sortKey, sortDir]);

  const toggleSort = (key: TrackerSortKey) => {
    if (sortKey === key) setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };
  const sortArrow = (key: TrackerSortKey) => (sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');
  const ariaSort = (key: TrackerSortKey): 'ascending' | 'descending' | 'none' =>
    sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';

  if (state === 'loading') {
    return (
      <section className="mf-panel mf-tracker-panel">
        <div className="mf-panel-head">
          <h2>All mutual-fund holdings</h2>
          <span>Loading monthly portfolios…</span>
        </div>
      </section>
    );
  }
  if (state === 'missing' || !tracker) return null;
  const rows = showAll ? sorted : sorted.slice(0, PAGE);
  const latestLabel = tracker.months[0] ?? 'Latest';
  const previousLabel = tracker.months[1] ?? 'Prior';

  return (
    <section className="mf-panel mf-tracker-panel" aria-label="Monthly mutual fund holdings tracker">
      <div className="mf-panel-head">
        <div>
          <h2>All mutual-fund holdings · monthly portfolios</h2>
          <span>
            {latestLabel} portfolio disclosures{tracker.asOf ? ` · as on ${tracker.asOf}` : ''}
          </span>
        </div>
        <span>{tracker.fundCount} funds holding {symbol}</span>
      </div>

      <div className="mf-tracker-summary">
        <div>
          <span className="mf-k">Funds holding</span>
          <b>{tracker.fundCount}</b>
        </div>
        <div>
          <span className="mf-k">Total shares · {latestLabel}</span>
          <b>{fmtShares(tracker.totalShares)}</b>
        </div>
        <div>
          <span className="mf-k">Month change</span>
          <b className={(tracker.changeShares ?? 0) > 0 ? 'up' : (tracker.changeShares ?? 0) < 0 ? 'down' : ''}>
            {fmtShareChange(tracker.changeShares)}
          </b>
        </div>
        <div>
          <span className="mf-k">Funds tracked</span>
          <b>{tracker.totalFunds}</b>
        </div>
      </div>

      <div className="mf-tracker-tools">
        <input
          type="search"
          className="mf-tracker-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search fund, AMC or manager…"
          aria-label="Search mutual funds"
        />
        <span>
          Showing {rows.length} of {filtered.length} funds
        </span>
      </div>

      <div className="mf-table-wrap mf-tracker-wrap">
        <table className="mf-table mf-tracker-table">
          <thead>
            <tr>
              <th scope="col" aria-sort={ariaSort('name')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('name')}>
                  Fund scheme{sortArrow('name')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={ariaSort('shares')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('shares')}>
                  {latestLabel} shares{sortArrow('shares')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={ariaSort('previousShares')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('previousShares')}>
                  {previousLabel} shares{sortArrow('previousShares')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={ariaSort('changeShares')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('changeShares')}>
                  Change{sortArrow('changeShares')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={ariaSort('aumCr')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('aumCr')}>
                  Fund AUM{sortArrow('aumCr')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={ariaSort('pctOfAum')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('pctOfAum')}>
                  % of AUM{sortArrow('pctOfAum')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={`${row.name}-${row.fundHouse ?? ''}-${index}`}
                className="mf-tracker-row"
                onClick={() => setSelected(row)}
              >
                <td>
                  <button
                    type="button"
                    className="mf-fund-name mf-tracker-open"
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelected(row);
                    }}
                    title={`Open ${row.name} details`}
                  >
                    {row.name}
                  </button>
                  <small className="mf-fund-meta">
                    {[row.fundHouse, row.manager].filter(Boolean).join(' · ') || 'Fund manager not disclosed'}
                  </small>
                </td>
                <td className="num mono" title={row.shares != null ? row.shares.toLocaleString('en-IN') : undefined}>
                  {fmtShares(row.shares)}
                </td>
                <td className="num mono" title={row.previousShares != null ? row.previousShares.toLocaleString('en-IN') : undefined}>
                  {fmtShares(row.previousShares)}
                </td>
                <td className={`num mono ${(row.changeShares ?? 0) > 0 ? 'up' : (row.changeShares ?? 0) < 0 ? 'down' : ''}`}>
                  {fmtShareChange(row.changeShares)}
                </td>
                <td className="num mono">{fmtAum(row.aumCr)}</td>
                <td className="num mono">{row.pctOfAum != null ? `${row.pctOfAum.toFixed(2)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length === 0 && <p className="hint mf-empty">No fund matches that search.</p>}
      {filtered.length > PAGE && (
        <button type="button" className="btn slim mf-tracker-more" onClick={() => setShowAll((value) => !value)}>
          {showAll ? `Show top ${PAGE}` : `Show all ${filtered.length} funds`}
        </button>
      )}
      <p className="mf-note">
        Monthly fund portfolio disclosures compiled from AMFI/AMC filings. Shares are actual fund holdings reported for
        the month; AUM is fund-level and % of AUM is the scheme’s disclosed weight. Click a fund to see its scheme
        details, NAV history and portfolio. Cross-check with the quarterly exchange shareholding table above.
      </p>
      {selected && (
        <TrackerFundDetailsModal row={selected} symbol={symbol} onClose={() => setSelected(null)} />
      )}
    </section>
  );
}
