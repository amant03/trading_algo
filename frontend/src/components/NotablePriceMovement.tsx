import { useEffect, useState } from 'react';
import { loadPerplexity, sourceHost, type PerplexitySnapshot, type PriceMovement } from '../lib/perplexity';
import Modal from './Modal';

const MOVE_PREVIEW = 3;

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

function MovementList({ items }: { items: PriceMovement[] }) {
  return (
    <div className="movement-list">
      {items.map((move, index) => {
        const pct = move.changePct;
        const tone = pct == null ? '' : pct >= 0 ? 'is-up' : 'is-down';
        const sources = move.sources;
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
            {sources.length ? (
              <div className="movement-sources">
                {sources.map((source) => (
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
  );
}

export default function NotablePriceMovement({ symbol }: { symbol: string }) {
  const [data, setData] = useState<PerplexitySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [movesOpen, setMovesOpen] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setData(null);
    setMovesOpen(false);
    loadPerplexity(symbol)
      .then((result) => {
        if (live) setData(result);
      })
      .catch(() => {
        if (live) setData(null);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  const movements = data?.movements.length ? data.movements : [];

  if (!loading && !movements.length) return null;

  return (
    <section className="panel pp-panel" aria-labelledby="notable-movement-title">
      <div className="panel-title">
        <h3 id="notable-movement-title">Notable Price Movement</h3>
        <span className="hint">source - Perplexity Finance</span>
      </div>

      {loading && !movements.length ? (
        <div className="pp-skeleton-list" aria-label="Loading notable price movement">
          {[0, 1, 2].map((index) => (
            <div key={index} className="pp-skeleton-row" />
          ))}
        </div>
      ) : (
        <>
          <MovementList items={movements.slice(0, MOVE_PREVIEW)} />
          {movements.length > MOVE_PREVIEW ? (
            <button type="button" className="movement-more" onClick={() => setMovesOpen(true)}>
              Read more ({movements.length - MOVE_PREVIEW} more)
            </button>
          ) : null}
          <Modal
            open={movesOpen}
            onClose={() => setMovesOpen(false)}
            eyebrow={`${symbol.toUpperCase()} · ${movements.length} movements`}
            title="Notable price movement"
          >
            <MovementList items={movements} />
          </Modal>
        </>
      )}
    </section>
  );
}
