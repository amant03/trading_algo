import { Link } from 'react-router-dom';
import { fmt, fmtPct, cls } from '../format';
import { useLive } from '../ws';
import type { PeerInfo } from '../types';

export default function PeerHighlights({
  symbol,
  peers,
  onFullComparison,
}: {
  symbol: string;
  peers: PeerInfo[];
  onFullComparison: () => void;
}) {
  const snapshots = useLive((s) => s.snapshots);
  const visible = peers
    .filter((peer) => peer.symbol && peer.symbol !== symbol)
    .slice(0, 4);

  return (
    <section className="peer-highlights panel" aria-labelledby="peer-highlights-title">
      <header className="peer-highlights-head">
        <div>
          <span className="peer-highlights-kicker">NEXT: COMPARE</span>
          <h2 id="peer-highlights-title">Companies in a similar space</h2>
          <p>These names share a sector or industry; they may not be direct competitors.</p>
        </div>
        <button type="button" className="peer-highlights-full" onClick={onFullComparison}>
          Full peer comparison <span aria-hidden="true">→</span>
        </button>
      </header>

      {visible.length ? (
        <div className="peer-highlight-grid">
          {visible.map((peer) => {
            const quote = snapshots[peer.symbol];
            return (
              <Link className="peer-highlight-card" key={peer.symbol} to={`/stock/${peer.symbol}`}>
                <span className="peer-highlight-sector">{peer.industry || peer.sector || 'Related company'}</span>
                <strong>{peer.name || peer.symbol}</strong>
                <span className="peer-highlight-symbol">{peer.symbol}</span>
                <span className="peer-highlight-quote">
                  {quote?.price != null ? (
                    <>
                      <b>₹{fmt(quote.price)}</b>
                      <span className={cls(quote.changePct >= 0 ? 'up' : 'down')}>{fmtPct(quote.changePct)}</span>
                    </>
                  ) : (
                    <span className="muted">Live quote unavailable</span>
                  )}
                </span>
                <span className="peer-highlight-open">Open company <span aria-hidden="true">↗</span></span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="peer-highlights-empty">
          We don’t have enough verified peer data for this company yet. The full comparison may become available as coverage grows.
        </div>
      )}
    </section>
  );
}
