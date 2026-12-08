import { useEffect, useState } from 'react';
import {
  formatCount,
  formatPct,
  loadOwnership,
  type OwnershipSnapshot,
} from '../lib/shareholding';

interface Props {
  symbol: string;
  compact?: boolean;
}

const PREVIEW_QUARTERS = 8;

function pledgeDelta(series: { pledge: number | null }[]): number | null {
  if (series.length < 2) return null;
  const latest = series[0]?.pledge;
  const previous = series[1]?.pledge;
  if (latest == null || previous == null) return null;
  const delta = latest - previous;
  return Math.abs(delta) < 0.005 ? 0 : delta;
}

export default function OwnershipPanel({ symbol, compact = false }: Props) {
  const [data, setData] = useState<OwnershipSnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let alive = true;
    setState('loading');
    setShowAll(false);
    loadOwnership(symbol)
      .then((result) => {
        if (!alive) return;
        setData(result);
        setState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (alive) setState('missing');
      });
    return () => {
      alive = false;
    };
  }, [symbol]);

  const latest = data && data.quarters.length ? data.quarters[data.quarters.length - 1] : null;
  const pledge = data?.pledge.value ?? null;
  const delta = data ? pledgeDelta(data.pledge.series) : null;

  const total = data?.quarters.length ?? 0;
  const start = showAll ? 0 : Math.max(0, total - PREVIEW_QUARTERS);
  const quarters = data ? data.quarters.slice(start) : [];
  const rows = data
    ? data.rows.map((row) => ({
        ...row,
        values: row.values.slice(start, start + quarters.length),
      }))
    : [];

  return (
    <section className="panel ownership-panel" style={{ marginTop: compact ? 0 : 14 }}>
      <div className="panel-title">
        <h3>Shareholding pattern</h3>
        <div className="shp-head-right">
          <span className="hint">{latest ? `Quarterly · ${latest.label}` : 'Quarterly'}</span>
          {total > PREVIEW_QUARTERS && (
            <button type="button" className="shp-toggle" onClick={() => setShowAll((value) => !value)}>
              {showAll ? 'Recent quarters' : `All ${total} quarters`}
            </button>
          )}
        </div>
      </div>

      {state === 'ready' && data ? (
        <>
          {pledge != null ? (
            <div className="shp-pledge">
              <div className="shp-pledge-main">
                <span className="shp-pledge-k">Promoter pledge</span>
                <b className={pledge > 0 ? 'down' : 'up'}>{formatPct(pledge)}</b>
                {delta !== null && delta !== 0 && (
                  <span className={`shp-pledge-delta ${delta > 0 ? 'down' : 'up'}`}>
                    {delta > 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(2)} pp
                  </span>
                )}
              </div>
              <span className="shp-pledge-note">
                {pledge > 0 ? 'of promoter holding is pledged' : 'No promoter shares pledged'}
                {data.pledge.asOf ? ` · ${data.pledge.asOf}` : ''}
              </span>
            </div>
          ) : (
            <div className="shp-pledge">
              <div className="shp-pledge-main">
                <span className="shp-pledge-k">Promoter pledge</span>
                <b className="muted">—</b>
              </div>
              <span className="shp-pledge-note">Pledge data is not reported for this symbol.</span>
            </div>
          )}

          <div className="shp-scroll">
            <table className="shp-table">
              <caption className="sr-only">
                Quarterly shareholding pattern for {symbol}
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="shp-cat">Category</th>
                  {quarters.map((quarter, index) => (
                    <th
                      key={`${quarter.date}-${index}`}
                      scope="col"
                      className={index === quarters.length - 1 ? 'is-latest' : undefined}
                    >
                      {quarter.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key} className={row.key === 'promoter' ? 'is-promoter' : undefined}>
                    <th scope="row" className="shp-cat">{row.label}</th>
                    {row.values.map((value, index) => (
                      <td
                        key={`${row.key}-${index}`}
                        className={index === row.values.length - 1 ? 'is-latest' : undefined}
                      >
                        {row.key === 'shareholders' ? formatCount(value) : formatPct(value)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="hint shp-foot">
            Figures are a percentage of equity capital, except the shareholder count. The promoter pledge
            is reported separately from the shareholding pattern and may be dated a quarter earlier.
          </p>
        </>
      ) : state === 'loading' ? (
        <p className="hint">Loading shareholding pattern.</p>
      ) : (
        <p className="hint">Shareholding pattern is not available for this symbol yet.</p>
      )}
    </section>
  );
}
