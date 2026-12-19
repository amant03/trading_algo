import { useEffect, useState } from 'react';
import {
  formatCount,
  formatPct,
  loadOwnership,
  ownershipChange,
  type OwnershipQuarterChange,
  type OwnershipSnapshot,
} from '../lib/shareholding';
import {
  fmtCr,
  fmtPp,
  fmtQty,
  loadInstitutionalActivity,
  stockActivity,
  type InstitutionalStock,
} from '../lib/institutionalActivity';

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

function moveTone(deltaPp: number): 'up' | 'down' | 'flat' {
  if (deltaPp > 0.005) return 'up';
  if (deltaPp < -0.005) return 'down';
  return 'flat';
}

function activityMatches(change: OwnershipQuarterChange, stock: InstitutionalStock | null): boolean {
  if (!stock) return false;
  const norm = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();
  if (norm(stock.to) !== norm(change.to)) return false;
  return !stock.from || !change.from || norm(stock.from) === norm(change.from);
}

function OwnershipChangeBlock({
  change,
  activity,
  source,
}: {
  change: OwnershipQuarterChange;
  activity: InstitutionalStock | null;
  source?: string | null;
}) {
  const matches = activityMatches(change, activity);
  const buyers = change.moves
    .filter((move) => move.deltaPp >= 0.01)
    .sort((a, b) => b.deltaPp - a.deltaPp);
  const sellers = change.moves
    .filter((move) => move.deltaPp <= -0.01)
    .sort((a, b) => a.deltaPp - b.deltaPp);

  return (
    <div className="ow-change" aria-label="Quarterly FII and DII ownership change">
      <div className="ow-change-head">
        <span className="ow-change-title">Last quarter change</span>
        <span className="ow-change-window">
          {change.from} to {change.to}
        </span>
      </div>
      <div className="ow-change-grid">
        {(['fii', 'dii'] as const).map((kind) => {
          const move = change[kind];
          const label = kind === 'fii' ? 'FII' : 'DII';
          if (!move) {
            return (
              <article className="ow-change-card flat" key={kind}>
                <div className="ow-change-top">
                  <span>{label}</span>
                  <b className="muted">—</b>
                </div>
                <div className="ow-change-levels">
                  <span>Prior quarter not on file</span>
                </div>
              </article>
            );
          }
          const tone = moveTone(move.deltaPp);
          const estimate = matches && activity ? activity : null;
          const qty = estimate ? (kind === 'fii' ? estimate.fiiQty : estimate.diiQty) : null;
          const value = estimate ? (kind === 'fii' ? estimate.fiiValueCr : estimate.diiValueCr) : null;
          const price = estimate?.price ?? null;
          const verdict = tone === 'up' ? 'Bought' : tone === 'down' ? 'Sold' : 'Unchanged';
          return (
            <article className={`ow-change-card ${tone}`} key={kind}>
              <div className="ow-change-top">
                <span>{label}</span>
                <b className={tone === 'up' ? 'up' : tone === 'down' ? 'down' : 'muted'}>{fmtPp(move.deltaPp)}</b>
              </div>
              <div className="ow-change-levels">
                <span>
                  {formatPct(move.fromPct)} to {formatPct(move.toPct)}
                </span>
                <small>{verdict}</small>
              </div>
              {qty != null || value != null ? (
                <div className="ow-change-est">
                  {qty != null ? fmtQty(qty) : ''}
                  {qty != null && value != null ? ' · ' : ''}
                  {value != null ? fmtCr(value) : ''}
                  {price != null ? ` at ₹${price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : ''}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      <p className="ow-change-summary">
        {buyers.length || sellers.length ? (
          <>
            {buyers.length > 0 ? (
              <span>
                <b className="up">Bought:</b>{' '}
                {buyers.map((move) => `${move.label} ${fmtPp(move.deltaPp)}`).join(', ')}
              </span>
            ) : null}
            {buyers.length > 0 && sellers.length > 0 ? <span className="ow-sep">·</span> : null}
            {sellers.length > 0 ? (
              <span>
                <b className="down">Sold:</b>{' '}
                {sellers.map((move) => `${move.label} ${fmtPp(move.deltaPp)}`).join(', ')}
              </span>
            ) : null}
          </>
        ) : (
          'No material ownership category changed in the quarter.'
        )}
      </p>
      <p className="ow-change-note">
        Quarterly shareholding filing.{' '}
        {matches && activity
          ? 'Share quantities and value are estimates from stake change × market cap at the last close, not actual trade prints. '
          : ''}
        Filings report holdings about three weeks after quarter-end.
        {source ? (
          <>
            {' '}
            <a href={source} target="_blank" rel="noopener noreferrer">
              Filing source
            </a>
            .
          </>
        ) : null}
      </p>
    </div>
  );
}

export default function OwnershipPanel({ symbol, compact = false }: Props) {
  const [data, setData] = useState<OwnershipSnapshot | null>(null);
  const [activity, setActivity] = useState<InstitutionalStock | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let alive = true;
    setState('loading');
    setData(null);
    setActivity(null);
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
    loadInstitutionalActivity()
      .then((artifact) => {
        if (alive) setActivity(stockActivity(artifact, symbol));
      })
      .catch(() => {
        if (alive) setActivity(null);
      });
    return () => {
      alive = false;
    };
  }, [symbol]);

  const latest = data && data.quarters.length ? data.quarters[data.quarters.length - 1] : null;
  const pledge = data?.pledge.value ?? null;
  const delta = data ? pledgeDelta(data.pledge.series) : null;
  const change = data ? ownershipChange(data) : null;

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

          {change ? (
            <OwnershipChangeBlock change={change} activity={activity} source={data.source} />
          ) : (
            <p className="ow-change ow-change-empty">
              Last quarter FII/DII change is not on file yet. Two consecutive quarterly filings are needed.
            </p>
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
