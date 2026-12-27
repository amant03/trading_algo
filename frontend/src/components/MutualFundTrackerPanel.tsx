import { useEffect, useMemo, useState } from 'react';
import { loadMutualFundTracker, type MutualFundTracker } from '../lib/funds';

const PAGE = 25;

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

export default function MutualFundTrackerPanel({ symbol }: { symbol: string }) {
  const [tracker, setTracker] = useState<MutualFundTracker | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let live = true;
    setTracker(null);
    setState('loading');
    setQuery('');
    setShowAll(false);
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
  }, [query]);

  const filtered = useMemo(() => {
    if (!tracker) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return tracker.funds;
    return tracker.funds.filter((row) =>
      `${row.name} ${row.fundHouse ?? ''} ${row.manager ?? ''}`.toLowerCase().includes(needle),
    );
  }, [tracker, query]);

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
  const rows = showAll ? filtered : filtered.slice(0, PAGE);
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
              <th>Fund scheme</th>
              <th className="num">{latestLabel} shares</th>
              <th className="num">{previousLabel} shares</th>
              <th className="num">Change</th>
              <th className="num">Fund AUM</th>
              <th className="num">% of AUM</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.name}-${row.fundHouse ?? ''}-${index}`}>
                <td>
                  <b className="mf-fund-name">{row.name}</b>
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
        the month; AUM is fund-level and % of AUM is the scheme’s disclosed weight. Cross-check with the quarterly
        exchange shareholding table above.
      </p>
    </section>
  );
}
