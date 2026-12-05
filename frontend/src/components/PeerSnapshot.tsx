import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PeerComparison } from '../lib/peerTable';
import { fetchScreenerCompany } from '../lib/screenerCompany';

const PREFERRED_COLUMNS: RegExp[] = [
  /\bcmp\b|current price/i,
  /\bp\/e\b|stock p\/e/i,
  /mar cap|market cap/i,
  /div yld|dividend yield/i,
  /\broce\b|\broe\b/i,
  /sales|revenue/i,
  /profit/i,
];

function chooseColumns(sheet: PeerComparison): number[] {
  const standard = sheet.columns
    .map((column, index) => ({ column, index }))
    .filter(({ column }) => column.group === 'standard');
  const picked: number[] = [];
  for (const pattern of PREFERRED_COLUMNS) {
    const hit = standard.find(({ column }) => pattern.test(column.label));
    if (hit && !picked.includes(hit.index)) picked.push(hit.index);
    if (picked.length >= 5) break;
  }
  for (const { index } of standard) {
    if (picked.length >= 5) break;
    if (!picked.includes(index)) picked.push(index);
  }
  return picked.sort((a, b) => a - b).slice(0, 5);
}

export default function PeerSnapshot({
  symbol,
  onFullComparison,
}: {
  symbol: string;
  onFullComparison: () => void;
}) {
  const [sheet, setSheet] = useState<PeerComparison | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let live = true;
    setState('loading');
    setSheet(null);
    fetchScreenerCompany(symbol)
      .then((data) => {
        if (!live) return;
        if (data?.columns?.length && data.rows?.length) {
          setSheet(data);
          setState('ready');
        } else setState('error');
      })
      .catch(() => { if (live) setState('error'); });
    return () => { live = false; };
  }, [symbol]);

  const columns = useMemo(() => (sheet ? chooseColumns(sheet) : []), [sheet]);
  const rows = sheet?.rows.slice(0, 9) ?? [];
  const trailing = Boolean(sheet?.broad && sheet?.industry && sheet.broad !== sheet.industry);

  return (
    <section className="panel peer-snapshot" aria-labelledby={`peers-${symbol}`}>
      <header className="peer-snapshot-head">
        <div>
          <span className="section-kicker">Screener.in peer set</span>
          <h2 id={`peers-${symbol}`}>Peer comparison</h2>
          {sheet && (
            <p className="peer-snapshot-breadcrumb">
              {trailing ? (
                <>
                  <span>{sheet.broad}</span>
                  <span aria-hidden="true">›</span>
                  <span>{sheet.industry}</span>
                </>
              ) : (
                <span>{sheet.industry || sheet.broad || 'Industry peers'}</span>
              )}
            </p>
          )}
        </div>
        <div className="peer-snapshot-actions">
          <button type="button" className="btn slim" onClick={onFullComparison}>
            Full comparison <span aria-hidden="true">→</span>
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
          Screener has not published a peer table for {symbol}. No substitute industry list is shown because it
          would compare companies that are not real peers.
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
                        {row.self || !row.symbol || !/[A-Z]/i.test(row.symbol) ? (
                          <strong>{row.name}</strong>
                        ) : (
                          <Link to={`/stock/${row.symbol}`}>{row.name}</Link>
                        )}
                        {row.self && <span className="peer-self-tag">This company</span>}
                      </td>
                      {columns.map((index) => (
                        <td key={sheet.columns[index].id}>{row.cells[index]?.text ?? '—'}</td>
                      ))}
                    </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="peer-co">{sheet.medianLabel || 'Median'}</td>
                  {columns.map((index) => (
                    <td key={sheet.columns[index].id}>{sheet.median[index]?.text ?? '—'}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="peer-snapshot-note">
            The same companies and columns Screener uses on its peer table. Figures in ₹ crore unless the column says
            otherwise.
          </p>
        </>
      )}
    </section>
  );
}
