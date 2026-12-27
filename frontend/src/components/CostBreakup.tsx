import { useEffect, useState } from 'react';
import { loadDepLookup } from '../lib/deps';
import { commodityStock, loadCommodityMap } from '../lib/commodityMap';

const PALETTE = ['var(--accent)', 'var(--amber)', 'var(--accent2)', 'var(--up)', 'var(--muted)', 'var(--text)', 'var(--dim)', 'var(--line2)'];

export default function CostBreakup({
  symbol,
  grossMargin,
}: {
  symbol: string;
  grossMargin: number | null;
}) {
  const [costSplit, setCostSplit] = useState<{ label: string; pct: number }[] | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    let live = true;
    setCostSplit(null);
    setState('loading');
    loadCommodityMap()
      .then((map) => {
        if (!live) return null;
        const mapped = commodityStock(map, symbol);
        if (mapped?.costSplit?.length) {
          setCostSplit(mapped.costSplit);
          setState('ready');
          return null;
        }
        return loadDepLookup(symbol).then((result) => {
          if (!live) return;
          setCostSplit(result?.costSplit ?? null);
          setState(result?.costSplit?.length ? 'ready' : 'missing');
        });
      })
      .catch(() => {
        if (live) setState('missing');
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  if (state === 'loading') {
    return <div className="cost-breakup cost-breakup-loading">Loading the filed cost breakup…</div>;
  }
  const split = (costSplit ?? []).filter((item) => Number.isFinite(item.pct) && item.pct > 0);
  if (state === 'missing' || !split.length) return null;

  const total = split.reduce((sum, item) => sum + item.pct, 0);
  const directCost = grossMargin != null && grossMargin > 0 && grossMargin < 100 ? 100 - grossMargin : null;
  const rows = split.map((item) => ({
    ...item,
    sharePct: total > 0 ? (item.pct / total) * 100 : 0,
  }));
  const costBaseLabel = directCost != null ? `₹${directCost.toFixed(1)}` : `₹${total.toFixed(1)}`;

  return (
    <div className="cost-breakup">
      <div className="cost-breakup-head">
        <span className="section-kicker">Cost breakup</span>
        <span className="hint">per ₹100 revenue · filed cost schedule</span>
      </div>
      <p className="cost-breakup-lead">
        On <b>₹100 revenue</b>, direct cost is about <b>{costBaseLabel}</b>
        {grossMargin != null ? ` (gross margin ${grossMargin.toFixed(1)}%)` : ''}. The filed cost lines below total{' '}
        <b>₹{total.toFixed(1)}</b>; treating that cost pool as 100%, the split is:
      </p>
      <div className="cost-bar" role="img" aria-label={`Cost breakup: ${rows.map((row) => `${row.label} ${row.sharePct.toFixed(1)}%`).join(', ')}`}>
        {rows.map((row, index) => (
          <span
            key={row.label}
            style={{ width: `${row.sharePct}%`, background: PALETTE[index % PALETTE.length] }}
            title={`${row.label}: ${row.sharePct.toFixed(1)}% of cost (₹${row.pct.toFixed(1)} per ₹100 revenue)`}
          />
        ))}
      </div>
      <ul className="cost-rows">
        {rows.map((row, index) => (
          <li key={row.label}>
            <i style={{ background: PALETTE[index % PALETTE.length] }} />
            <span>{row.label}</span>
            <b className="mono">₹{row.pct.toFixed(1)}</b>
            <small>{row.sharePct.toFixed(1)}% of cost</small>
          </li>
        ))}
      </ul>
      {directCost != null && Math.abs(total - directCost) > 1 && (
        <p className="cost-breakup-note">
          Gross margin implies ₹{directCost.toFixed(1)} direct cost per ₹100 revenue; the schedule lists ₹{total.toFixed(1)}{' '}
          across these expense lines, so the percentages above normalise the filed cost pool rather than claiming every
          line sits inside COGS.
        </p>
      )}
    </div>
  );
}
