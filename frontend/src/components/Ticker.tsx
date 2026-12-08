import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLive } from '../ws';
import LivePrice from './LivePrice';
import { fmtPct, cls, timeAgo } from '../format';
import type { Snapshot } from '../types';

export default function Ticker() {
  const snapshots = useLive((s) => s.snapshots);
  const mode = useLive((s) => s.mode);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const [items, setItems] = useState<Snapshot[]>([]);

  useEffect(() => {
    const list = Object.values(snapshots).slice(0, 32);
    if (list.length) setItems(list);
  }, [snapshots]);

  const doubled = [...items, ...items];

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
        {doubled.map((s, i) => (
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
