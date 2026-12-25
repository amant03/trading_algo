import { useMemo } from 'react';
import StockLink from './StockLink';
import { useLive } from '../ws';
import LivePrice from './LivePrice';
import { fmtPct, cls, timeAgo } from '../format';

export default function Ticker() {
  const items = useLive((s) => s.snapshots);
  const mode = useLive((s) => s.mode);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const list = useMemo(() => Object.values(items).slice(0, 32), [items]);
  // Repeat the strip so one half always overflows the viewport; the two
  // halves are identical, which is what makes the -50% loop exact.
  const halfRepeats = list.length ? Math.max(1, Math.ceil(24 / list.length)) : 0;
  const sequence = useMemo(
    () => (list.length ? Array.from({ length: halfRepeats * 2 }, () => list).flat() : []),
    [list, halfRepeats],
  );
  const halfCount = sequence.length / 2;

  return (
    <div className="ticker">
      {mode === 'snapshot' && (
        <span
          className="ticker-stamp"
          title="These are the last published snapshot prices, not live quotes"
        >
          SNAPSHOT · {snapshotAt ? timeAgo(snapshotAt) : 'older'}
        </span>
      )}
      <div className="ticker-viewport">
        <div
          className="ticker-track"
          // Keep the strip lively: 32 names across ~64s instead of ~2 min.
          style={{ animationDuration: `${Math.max(28, halfCount * 2)}s` }}
        >
          {sequence.map((s, i) => (
            <StockLink
              key={`${s.symbol}-${i}`}
              symbol={s.symbol}
              className="ticker-item"
              style={{ textDecoration: 'none' }}
              sameTab
              aria-hidden={i >= halfCount || undefined}
              tabIndex={i >= halfCount ? -1 : undefined}
            >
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
