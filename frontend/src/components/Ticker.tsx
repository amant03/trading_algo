import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLive } from '../ws';
import LivePrice from './LivePrice';
import { fmtPct, cls, timeAgo } from '../format';

export default function Ticker() {
  const items = useLive((s) => s.snapshots);
  const mode = useLive((s) => s.mode);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const list = useMemo(() => Object.values(items).slice(0, 32), [items]);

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
      <div className="ticker-track">
        {list.map((s, i) => (
          <Link key={`${s.symbol}-${i}`} to={`/stock/${s.symbol}`} className="ticker-item" style={{ textDecoration: 'none' }}>
            <span className="sym">{s.symbol}</span>
            <LivePrice quoteKey={s.symbol} price={s.price} className="px" />
            <span className={cls('chg', s.changePct >= 0 ? 'up' : 'down')}>{fmtPct(s.changePct)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
