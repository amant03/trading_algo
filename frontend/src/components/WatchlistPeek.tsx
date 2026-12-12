import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLive } from '../ws';
import { fmt, fmtPct } from '../format';

function shortName(name: string | undefined): string {
  if (!name) return '';
  return name
    .replace(/\s+\([^)]*\)/g, '')
    .replace(/\b(private|pvt\.?|limited|ltd\.?|incorporated|inc\.?|corporation|corp\.?)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.-])/g, '$1')
    .trim();
}

/**
 * The old insights sidebar kept a permanent watchlist column. The drawer keeps
 * the same at-a-glance quotes without spending layout width on every visit.
 */
export default function WatchlistPeek() {
  const watchlist = useLive((state) => state.watchlist);
  const snapshots = useLive((state) => state.snapshots);
  const instruments = useLive((state) => state.instruments);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const rows = useMemo(
    () =>
      watchlist.map((symbol) => {
        const snapshot = snapshots[symbol];
        const instrument = instruments.find((item) => item.symbol === symbol);
        return {
          symbol,
          name: shortName(instrument?.name),
          price: snapshot?.price ?? null,
          changePct: snapshot?.changePct ?? null,
        };
      }),
    [watchlist, snapshots, instruments],
  );

  return (
    <>
      <button
        type="button"
        className="watchlist-peek"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <span>Watchlist</span>
        <b>{watchlist.length}</b>
      </button>

      {open && (
        <div className="wl-drawer-back" role="presentation" onClick={() => setOpen(false)}>
          <aside
            className="wl-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Watchlist"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="wl-drawer-head">
              <div>
                <span className="wl-drawer-kicker">Your list</span>
                <h2>Watchlist</h2>
              </div>
              <button
                type="button"
                className="wl-drawer-close"
                aria-label="Close watchlist"
                onClick={() => setOpen(false)}
                autoFocus
              >
                ×
              </button>
            </header>

            {rows.length ? (
              <div className="wl-drawer-list">
                {rows.map((row) => (
                  <Link
                    key={row.symbol}
                    to={`/stock/${row.symbol}`}
                    className="wl-drawer-row"
                    onClick={() => setOpen(false)}
                  >
                    <span className="wl-drawer-id">
                      <b>{row.symbol}</b>
                      {row.name ? <small>{row.name}</small> : null}
                    </span>
                    <span className="wl-drawer-quote">
                      {row.price != null ? <b className="mono">{fmt(row.price)}</b> : null}
                      {row.changePct != null ? (
                        <small className={row.changePct >= 0 ? 'up' : 'down'}>{fmtPct(row.changePct)}</small>
                      ) : null}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="wl-drawer-empty">
                Nothing saved yet. Use the search bar above, or add a stock from its page.
              </p>
            )}

            <footer className="wl-drawer-foot">
              <Link to="/watchlist" className="btn slim" onClick={() => setOpen(false)}>
                Open full watchlist →
              </Link>
              <span className="dim">Saved on this device.</span>
            </footer>
          </aside>
        </div>
      )}
    </>
  );
}
