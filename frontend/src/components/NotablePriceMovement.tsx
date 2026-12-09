import { useEffect, useState } from 'react';
import { loadPerplexity, sourceHost, type PerplexitySnapshot } from '../lib/perplexity';

function money(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value)}`;
}

function moveDate(value: string | null): string {
  if (!value) return 'Recent';
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return value;
  return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function NotablePriceMovement({ symbol }: { symbol: string }) {
  const [data, setData] = useState<PerplexitySnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'empty'>('loading');

  useEffect(() => {
    let live = true;
    setState('loading');
    setData(null);
    loadPerplexity(symbol)
      .then((result) => {
        if (!live) return;
        setData(result);
        setState(result?.movements.length ? 'ready' : 'empty');
      })
      .catch(() => {
        if (live) setState('empty');
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  if (state === 'empty') return null;

  return (
    <section className="panel pp-panel" aria-labelledby="notable-movement-title">
      <div className="panel-title">
        <h3 id="notable-movement-title">Notable Price Movement</h3>
        <span className="hint">source - Perplexity Finance</span>
      </div>

      {state === 'loading' || !data ? (
        <div className="pp-skeleton-list" aria-label="Loading notable price movement">
          {[0, 1, 2].map((index) => (
            <div key={index} className="pp-skeleton-row" />
          ))}
        </div>
      ) : (
        <div className="movement-list">
          {data.movements.map((move, index) => {
            const pct = move.changePct;
            const tone = pct == null ? '' : pct >= 0 ? 'is-up' : 'is-down';
            return (
              <article key={`${move.date}-${index}`} className="movement-row">
                <div className="movement-head">
                  <time className="movement-date">{moveDate(move.date)}</time>
                  <span className="movement-price">{money(move.price)}</span>
                  {pct != null ? (
                    <span className={`movement-pct ${tone}`}>
                      {pct >= 0 ? '+' : ''}
                      {pct.toFixed(2)}%
                    </span>
                  ) : null}
                  {move.afterHoursChangePct != null ? (
                    <span className="movement-after">
                      after hours {move.afterHoursChangePct >= 0 ? '+' : ''}
                      {move.afterHoursChangePct.toFixed(2)}%
                    </span>
                  ) : null}
                </div>
                <p className="movement-text">{move.description}</p>
                {move.sources.length ? (
                  <div className="movement-sources">
                    {move.sources.slice(0, 3).map((source) => (
                      <a
                        key={source.url}
                        className="source-chip"
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={source.title}
                      >
                        <img
                          src={`https://www.google.com/s2/favicons?sz=32&domain=${sourceHost(source.url)}`}
                          alt=""
                          loading="lazy"
                        />
                        {sourceHost(source.url)}
                      </a>
                    ))}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
