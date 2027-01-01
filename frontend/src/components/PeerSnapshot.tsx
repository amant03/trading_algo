import { Fragment, useEffect, useMemo, useState } from 'react';
import StockLink from './StockLink';
import type { PeerComparison } from '../lib/peerTable';
import { fetchScreenerCompany } from '../lib/screenerCompany';
import { useBasis } from '../lib/basisContext';

export default function PeerSnapshot({
  symbol,
  onDetailedComparison,
  onOpenResearch,
}: {
  symbol: string;
  onDetailedComparison: () => void;
  onOpenResearch: () => void;
}) {
  const basis = useBasis();
  const basisView = basis.resolution.available.length > 0 ? basis.view : undefined;
  const [sheet, setSheet] = useState<PeerComparison | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let live = true;
    setState('loading');
    setSheet(null);
    fetchScreenerCompany(symbol, basisView)
      .then((data) => {
        if (!live) return;
        if (data?.columns?.length && data.rows?.length) {
          setSheet(data);
          setState('ready');
        } else setState('error');
      })
      .catch(() => { if (live) setState('error'); });
    return () => { live = false; };
  }, [symbol, basisView]);

  // Show every default ratio the public peer table carries, not a hand-picked
  // subset. The table scrolls sideways and keeps the company names pinned.
  const columns = useMemo(() => (sheet ? sheet.columns.map((_, index) => index) : []), [sheet]);
  const rows = sheet?.rows.slice(0, 9) ?? [];
  const trailing = Boolean(sheet?.broad && sheet?.industry && sheet.broad !== sheet.industry);

  return (
    <section className="panel peer-snapshot" aria-labelledby={`peers-${symbol}`}>
      <header className="peer-snapshot-head">
        <div>
          <h2 id={`peers-${symbol}`}>Peer comparison</h2>
          {sheet && (
            <p className="peer-snapshot-breadcrumb">
              {trailing ? (
                <>
                  <span>{sheet.broad}</span>
                  <span aria-hidden="true">&gt;</span>
                  <span>{sheet.industry}</span>
                </>
              ) : (
                <span>{sheet.industry || sheet.broad || 'Industry peers'}</span>
              )}
            </p>
          )}
        </div>
        <div className="peer-snapshot-actions">
          <button type="button" className="btn slim" onClick={onDetailedComparison}>
            Detailed comparison
          </button>
          <button type="button" className="peer-snapshot-link" onClick={onOpenResearch}>
            Open in research <span aria-hidden="true"></span>
          </button>
        </div>
      </header>

      {state === 'loading' && (
        <div className="peer-snapshot-skeleton" aria-label="Loading peer comparison">
          <span /><span /><span /><span />
        </div>
      )}

      {state === 'error' && (
        <div className="peer-snapshot-empty">
          No peer table is published for {symbol}. No substitute industry list is shown because it would compare
          companies that are not real peers.
        </div>
      )}

      {state === 'ready' && sheet && (
        <>
          <div className="peer-scroll">
            <table className="peer-table peer-table-snapshot">
              <thead>
                <tr>
                  <th className="peer-co">{sheet.nameHeader || 'Company'}</th>
                  {columns.map((index) => {
                    const column = sheet.columns[index];
                    return (
                      <th key={column.id} title={column.hint ?? column.label}>
                        {column.unit && <span className="peer-unit">{column.unit}</span>}
                        {column.label}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Fragment key={row.companyId}>
                    {row.group && (
                      <tr className="peer-group-row">
                        <td colSpan={columns.length + 1}>{row.group}</td>
                      </tr>
                    )}
                    <tr className={row.self ? 'is-self' : undefined}>
                      <td className="peer-co" title={row.note ?? undefined}>
                        <span className="peer-co-in">
                          {row.self || !row.symbol || !/[A-Z]/i.test(row.symbol) ? (
                            <strong className="peer-co-name" title={row.name}>{row.name}</strong>
                          ) : (
                            <StockLink className="peer-co-name" title={row.name} symbol={row.symbol}>{row.name}</StockLink>
                          )}
                          {row.self && <span className="peer-self-tag">This company</span>}
                        </span>
                      </td>
                      {columns.map((index) => (
                        <td key={sheet.columns[index].id}>{row.cells[index]?.text ?? '-'}</td>
                      ))}
                    </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="peer-co">{sheet.medianLabel || 'Median'}</td>
                  {columns.map((index) => (
                    <td key={sheet.columns[index].id}>{sheet.median[index]?.text ?? '-'}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="peer-snapshot-note">
            Default public ratios for this industry. Scroll sideways for more columns, or open the detailed
            comparison to add your own ratios.
          </p>
        </>
      )}
    </section>
  );
}
