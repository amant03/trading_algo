import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import StockLink from './StockLink';
import { useLive } from '../ws';
import { fmt, fmtPct } from '../format';
import { shortCompanyName } from '../lib/companyName';

/**
 * The old insights sidebar kept a permanent watchlist column. The drawer keeps
 * the same at-a-glance quotes without spending layout width on every visit.
 */
export default function WatchlistPeek() {
  const watchlist = useLive((state) => state.watchlist);
  const snapshots = useLive((state) => state.snapshots);
  const instruments = useLive((state) => state.instruments);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes = drawerRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
      if (!nodes?.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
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
          name: shortCompanyName(instrument?.name),
          price: snapshot?.price ?? null,
          changePct: snapshot?.changePct ?? null,
        };
      }),
    [watchlist, snapshots, instruments],
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="watchlist-peek"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <span>Watchlist</span>
        <b>{watchlist.length}</b>
      </button>

      {open && (
        <div
          className="wl-drawer-back"
          role="presentation"
          onClick={() => {
            setOpen(false);
            triggerRef.current?.focus();
          }}
        >
          <aside
            ref={drawerRef}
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
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                autoFocus
              >
                ×
              </button>
            </header>

            {rows.length ? (
              <div className="wl-drawer-list">
                {rows.map((row) => (
                  <StockLink
                    key={row.symbol}
                    symbol={row.symbol}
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
                  </StockLink>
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
