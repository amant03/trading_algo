import { useMemo } from 'react';
import StockLink from './StockLink';
import { useLive } from '../ws';
import LivePrice from './LivePrice';
import { fmtPct, cls } from '../format';
import { tapeTimestampLabel } from '../lib/feedStatus';

/**
 * Continuously running quote tape. The list is rendered twice so the marquee
 * loops seamlessly; the duplicate half is hidden from assistive tech and the
 * keyboard. Hovering or focusing the strip pauses it.
 */
export default function Ticker() {
  const items = useLive((s) => s.snapshots);
  const mode = useLive((s) => s.mode);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const list = useMemo(() => Object.values(items).slice(0, 28), [items]);
  const stamp = tapeTimestampLabel(mode, snapshotAt);

  if (!list.length) return null;

  const renderGroup = (copy: number) =>
    list.map((s) => (
      <StockLink
        key={`${copy}-${s.symbol}`}
        symbol={s.symbol}
        className="ticker-item"
        sameTab
        tabIndex={copy === 1 ? -1 : undefined}
      >
        <span className="sym">{s.symbol}</span>
        <LivePrice quoteKey={s.symbol} price={s.price} className="px" />
        <span className={cls('chg', s.changePct >= 0 ? 'up' : 'down')}>{fmtPct(s.changePct)}</span>
      </StockLink>
    ));

  return (
    <div className="ticker" aria-label="Stock quotes">
      {stamp && (
        <span className="ticker-stamp" title="Saved snapshot prices, not live quotes">
          {stamp}
        </span>
      )}
      <div
        className="ticker-viewport"
        role="region"
        aria-label="Stock quote tape, hover or focus to pause"
        tabIndex={0}
      >
        <div className="ticker-track">
          <div className="ticker-group">{renderGroup(0)}</div>
          <div className="ticker-group" aria-hidden="true">
            {renderGroup(1)}
          </div>
        </div>
      </div>
    </div>
  );
}
