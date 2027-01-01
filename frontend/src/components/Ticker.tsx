import { useMemo } from 'react';
import StockLink from './StockLink';
import { useLive } from '../ws';
import LivePrice from './LivePrice';
import { fmtPct, cls } from '../format';
import { tapeTimestampLabel } from '../lib/feedStatus';

/**
 * A quiet, manually scrollable quote strip. Quotes never auto-scroll and are
 * listed once (no duplicated marquee halves). Hidden until quotes exist.
 */
export default function Ticker() {
  const items = useLive((s) => s.snapshots);
  const mode = useLive((s) => s.mode);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const list = useMemo(() => Object.values(items).slice(0, 28), [items]);
  const stamp = tapeTimestampLabel(mode, snapshotAt);

  if (!list.length) return null;

  return (
    <div className="ticker" aria-label="Stock quotes">
      {stamp && (
        <span className="ticker-stamp" title="Saved snapshot prices, not live quotes">
          {stamp}
        </span>
      )}
      <div className="ticker-viewport" role="region" aria-label="Quote list, scroll horizontally" tabIndex={0}>
        <div className="ticker-track">
          {list.map((s) => (
            <StockLink key={s.symbol} symbol={s.symbol} className="ticker-item" sameTab>
              <span className="sym">{s.symbol}</span>
              <LivePrice quoteKey={s.symbol} price={s.price} className="px" />
              <span className={cls('chg', s.changePct >= 0 ? 'up' : 'down')}>{fmtPct(s.changePct)}</span>
            </StockLink>
          ))}
        </div>
      </div>
    </div>
  );
}
