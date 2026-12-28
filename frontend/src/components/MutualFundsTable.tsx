import { useEffect, useMemo, useState } from 'react';
import type { OwnershipInvestor } from '../lib/shareholding';
import { formatPct } from '../lib/shareholding';
import { fundPageHref, sortFundHolders, type FundSortKey, type SortDirection } from '../lib/funds';

const PAGE_SIZE = 8;

function fmtDelta(holder: OwnershipInvestor): { text: string; tone: 'up' | 'down' | 'flat' } {
  if (holder.deltaPp != null) {
    if (holder.deltaPp > 0.005) return { text: `+${holder.deltaPp.toFixed(2)} pp`, tone: 'up' };
    if (holder.deltaPp < -0.005) return { text: `${holder.deltaPp.toFixed(2)} pp`, tone: 'down' };
    return { text: '0.00 pp', tone: 'flat' };
  }
  if (holder.latest == null && holder.previous != null) return { text: 'Exited', tone: 'down' };
  return { text: '—', tone: 'flat' };
}

export default function MutualFundsTable({
  symbol,
  holders,
  latestLabel,
}: {
  symbol: string;
  holders: OwnershipInvestor[];
  latestLabel?: string | null;
}) {
  const [sortKey, setSortKey] = useState<FundSortKey>('latest');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [symbol]);

  const sorted = useMemo(() => sortFundHolders(holders, sortKey, sortDir), [holders, sortKey, sortDir]);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const rows = sorted.slice(start, start + PAGE_SIZE);

  const toggleSort = (key: FundSortKey) => {
    if (sortKey === key) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const arrow = (key: FundSortKey) => (sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');
  const ariaSort = (key: FundSortKey): 'ascending' | 'descending' | 'none' =>
    sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';

  if (!holders.length) return null;

  return (
    <section className="ow-mf" aria-label={`Mutual funds holding ${symbol}`}>
      <div className="ow-mf-head">
        <div>
          <span className="ow-named-title">Mutual funds holding {symbol}</span>
          <span className="ow-mf-meta">
            {holders.length} fund{holders.length === 1 ? '' : 's'}
            {latestLabel ? ` · ${latestLabel} filing` : ''} · sorted by stake
          </span>
        </div>
        <a
          className="ow-mf-link"
          href={fundPageHref({ symbol })}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open mutual funds page
        </a>
      </div>

      <div className="mf-table-wrap ow-mf-wrap">
        <table className="mf-table ow-mf-table">
          <caption className="sr-only">
            Mutual funds holding {symbol}, sortable by stake and quarter change
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={ariaSort('name')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('name')}>
                  Fund scheme{arrow('name')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={ariaSort('latest')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('latest')}>
                  Stake %{arrow('latest')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={ariaSort('previous')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('previous')}>
                  Prev qtr %{arrow('previous')}
                </button>
              </th>
              <th scope="col" className="num" aria-sort={ariaSort('delta')}>
                <button type="button" className="ow-sort" onClick={() => toggleSort('delta')}>
                  QoQ{arrow('delta')}
                </button>
              </th>
              <th scope="col" className="num">
                Details
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((holder) => {
              const href = fundPageHref({ symbol, fund: holder.name });
              const delta = fmtDelta(holder);
              return (
                <tr key={holder.name}>
                  <td>
                    <a
                      className="ow-mf-name"
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open details for ${holder.name}`}
                    >
                      {holder.name}
                    </a>
                    <small>{holder.latest == null && holder.previous != null ? 'Below 1% now' : 'Latest holder'}</small>
                  </td>
                  <td className="num mono">{holder.latest != null ? formatPct(holder.latest) : '—'}</td>
                  <td className="num mono">{holder.previous != null ? formatPct(holder.previous) : '—'}</td>
                  <td className={`num mono ${delta.tone === 'up' ? 'up' : delta.tone === 'down' ? 'down' : ''}`}>
                    {delta.text}
                  </td>
                  <td className="num">
                    <a
                      className="ow-mf-link"
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`AUM, expense ratio, managers and portfolio for ${holder.name}`}
                    >
                      Details
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="ow-mf-pager">
          <span className="ow-mf-count">
            Showing {start + 1}–{Math.min(start + PAGE_SIZE, sorted.length)} of {sorted.length} funds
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
      ) : (
        <span className="ow-mf-count">Showing all {sorted.length} fund{sorted.length === 1 ? '' : 's'}</span>
      )}

      <p className="ow-named-note">
        Scheme names come from the latest quarterly shareholding disclosure; only holders at or above 1% are named.
        QoQ compares with the prior quarter. Open Details for AUM, expense ratio, managers and the scheme portfolio.
      </p>
    </section>
  );
}
