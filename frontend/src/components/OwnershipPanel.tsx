import { useEffect, useState } from 'react';
import { formatCount, formatPct, loadShareholding, type ShareholdingRow } from '../lib/shareholding';

interface Props {
  symbol: string;
  compact?: boolean;
}

export default function OwnershipPanel({ symbol, compact = false }: Props) {
  const [row, setRow] = useState<ShareholdingRow | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    let alive = true;
    setState('loading');
    loadShareholding(symbol)
      .then((result) => {
        if (!alive) return;
        setRow(result);
        setState(result ? 'ready' : 'missing');
      })
      .catch(() => {
        if (alive) setState('missing');
      });
    return () => {
      alive = false;
    };
  }, [symbol]);

  return (
    <section className="panel" style={{ marginTop: compact ? 0 : 14 }}>
      <div className="panel-title">
        <h3>Ownership</h3>
        <span className="hint">{row ? `Screener.in · ${row.asOf}` : 'Screener.in · nightly'}</span>
      </div>

      {state === 'ready' && row ? (
        <>
          <div className="grid-d">
            <div className="stat">
              <div className="k">Promoter</div>
              <div className="v">{row.promoter == null ? 'No promoter' : formatPct(row.promoter)}</div>
            </div>
            <div className="stat">
              <div className="k">FII</div>
              <div className="v">{formatPct(row.fii)}</div>
            </div>
            <div className="stat">
              <div className="k">DII</div>
              <div className="v">{formatPct(row.dii)}</div>
            </div>
            <div className="stat">
              <div className="k">Public</div>
              <div className="v">{formatPct(row.public)}</div>
            </div>
            <div className="stat">
              <div className="k">Pledge</div>
              <div className="v" style={{ color: row.pledge && row.pledge > 0 ? 'var(--down)' : 'var(--up)' }}>
                {formatPct(row.pledge)}
              </div>
            </div>
            <div className="stat">
              <div className="k">Shareholders</div>
              <div className="v">{formatCount(row.shareholders)}</div>
            </div>
          </div>

          <p className="hint" style={{ marginTop: 10, lineHeight: 1.6 }}>
            Shareholding from{' '}
            <a href={row.sources.shareholding} target="_blank" rel="noreferrer">
              Screener.in
            </a>{' '}
            ({row.asOf}); pledge from{' '}
            <a href={row.sources.pledge} target="_blank" rel="noreferrer">
              Finology
            </a>
            {row.pledgeAsOf ? ` (${row.pledgeAsOf})` : ''}. Conflicts resolve to Screener.in.
          </p>

          <details style={{ marginTop: 8 }}>
            <summary className="hint" style={{ cursor: 'pointer' }}>
              How to read this
            </summary>
            <p className="hint" style={{ marginTop: 6, lineHeight: 1.6 }}>
              Percentages are the latest reported quarter from the consolidated shareholding pattern. “No promoter”
              means the company has no identifiable promoter (for example, HDFC Bank and ICICI Bank). Pledge is the
              promoter pledge percentage. Ownership is context, not a recommendation.
            </p>
          </details>
        </>
      ) : state === 'loading' ? (
        <p className="hint">Loading ownership…</p>
      ) : (
        <p className="hint">
          Ownership data pending — the nightly Screener.in batch will cover this symbol. No synthetic fallback is
          shown.
        </p>
      )}
    </section>
  );
}
