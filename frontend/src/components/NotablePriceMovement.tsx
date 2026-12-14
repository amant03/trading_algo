import { useEffect, useMemo, useState } from 'react';
import type { HistoryRow } from '../types';
import {
  loadPerplexity,
  sourceHost,
  type PerplexitySnapshot,
  type PriceMovement,
} from '../lib/perplexity';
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

/** Perplexity has no narrative for every small cap; fall back to the daily
 *  closes we already load for the chart so the section still appears. */
function movesFromCandles(rows: HistoryRow[] | undefined): PriceMovement[] {
  if (!rows || rows.length < 2) return [];
  const byDay = new Map<string, HistoryRow>();
  for (const row of rows) {
    const day = new Date(row.t * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const previous = byDay.get(day);
    if (!previous || row.t > previous.t) byDay.set(day, row);
  }
  const days = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  if (days.length < 2) return [];
  const out: PriceMovement[] = [];
  for (let index = Math.max(1, days.length - 30); index < days.length; index += 1) {
    const [, row] = days[index];
    const prev = days[index - 1][1].c;
    const pct = prev ? ((row.c - prev) / prev) * 100 : null;
    const direction = pct == null ? 'closed' : pct >= 0 ? 'up' : 'down';
    out.push({
      date: new Date(row.t * 1000).toISOString(),
      description: `Closed at ${money(row.c)}${pct == null ? '' : `, ${direction} ${Math.abs(pct).toFixed(2)}% versus the previous close`}.`,
      price: row.c,
      changePct: pct,
      afterHoursChangePct: null,
      sources: [],
    });
  }
  return out.reverse();
}

function MovementList({ items, detailed = false }: { items: PriceMovement[]; detailed?: boolean }) {
  return (
    <div className={detailed ? 'movement-list movement-list-full' : 'movement-list'}>
      {items.map((move, index) => {
        const pct = move.changePct;
        const tone = pct == null ? '' : pct >= 0 ? 'is-up' : 'is-down';
        const sources = detailed ? move.sources : move.sources.slice(0, 3);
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

export default function NotablePriceMovement({ symbol, rows }: { symbol: string; rows?: HistoryRow[] }) {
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

  const fallback = useMemo(() => movesFromCandles(rows), [rows]);
  const fromSource = data?.movements.length ? data.movements : [];
  // The Perplexity timeline is the source of truth whenever it has any
  // entries - many mid caps legitimately have only 1-4. The NSE-derived
  // moves are only a fallback for symbols with no timeline at all; never
  // replace a short real timeline with a month of generic candle closes.
  const usingSource = fromSource.length > 0;
  const movements = usingSource ? fromSource : fallback;

  if (!loading && !movements.length) return null;

  return (
    <section className="panel pp-panel" aria-labelledby="notable-movement-title">
      <div className="panel-title">
        <h3 id="notable-movement-title">Notable Price Movement</h3>
        <span className="hint">
          {usingSource ? 'source - Perplexity Finance' : 'computed from NSE candles'}
        </span>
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
              Read more
            </button>
          ) : null}
          <Modal
            open={movesOpen}
            onClose={() => setMovesOpen(false)}
            eyebrow={`${symbol.toUpperCase()} · ${movements.length} movements`}
            title="Notable price movement"
          >
            <MovementList items={movements} detailed />
          </Modal>
        </>
      )}
    </section>
  );
}
