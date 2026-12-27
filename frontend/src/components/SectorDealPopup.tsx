import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  dealDate,
  dealsFor,
  fmtQty,
  fmtValue,
  loadNamedDeals,
  type NamedDeal,
  type NamedDealsArtifact,
  type SectorDealTarget,
} from '../lib/namedDeals';
import type { InstitutionalActivity } from '../lib/institutionalActivity';
import { fundPageHref, isMutualFundName } from '../lib/funds';
import './SectorDealPopup.css';

function isSamePrint(a: NamedDeal, b: NamedDeal): boolean {
  if (a.symbol !== b.symbol || a.date !== b.date) return false;
  const qtyTolerance = Math.max(1, a.qty * 0.001);
  const priceTolerance = Math.max(0.01, a.price * 0.005);
  return Math.abs(a.qty - b.qty) <= qtyTolerance && Math.abs(a.price - b.price) <= priceTolerance;
}

function DealRows({
  rows,
  showCategory = false,
  matched,
}: {
  rows: NamedDeal[];
  showCategory?: boolean;
  matched?: Set<NamedDeal>;
}) {
  if (!rows.length) {
    return <p className="deal-empty-side">No opposite-side large-deal print disclosed for this stock.</p>;
  }
  return (
    <div className="deal-table">
      <div className={`deal-rows-head${showCategory ? ' with-cat' : ''}`} aria-hidden="true">
        <span>Date</span>
        <span>Client</span>
        {showCategory ? <span>Investor</span> : null}
        <span className="deal-num">Qty</span>
        <span className="deal-num">Price</span>
        <span className="deal-num">Value</span>
      </div>
      <ul className={`deal-rows${showCategory ? ' with-cat' : ''}`}>
        {rows.map((deal, index) => (
          <li key={`${deal.date}-${deal.client}-${deal.side}-${index}`}>
            <span className="deal-date">
              {dealDate(deal.date)}
              <small>{deal.type === 'block' ? 'Block' : 'Bulk'}</small>
            </span>
            <span className="deal-client" title={deal.client}>
              {deal.category === 'DII' && isMutualFundName(deal.client) ? (
                <a
                  href={fundPageHref({ symbol: deal.symbol, amc: deal.client })}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open mutual fund details in a new tab"
                >
                  {deal.client}
                </a>
              ) : (
                deal.client
              )}
            </span>
            {showCategory ? <span className={`named-cat ${deal.category.toLowerCase()}`}>{deal.category}</span> : null}
            <span className="deal-qty mono">{fmtQty(deal.qty)}</span>
            <span
              className="deal-price mono"
              title="NSE-reported trade / weighted-average price for that client, not the closing price"
            >
              ₹{deal.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
            <span className="deal-value mono">{fmtValue(deal.valueCr)}</span>
            {matched?.has(deal) ? <span className="deal-match">qty match</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function SectorDealPopup({
  activity,
  target,
  onClose,
}: {
  activity: InstitutionalActivity;
  target: SectorDealTarget | null;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<'fii' | 'dii'>(target?.kind ?? 'fii');
  const [side, setSide] = useState<'buy' | 'sell'>(target?.side ?? 'buy');
  const [data, setData] = useState<NamedDealsArtifact | null>(null);

  useEffect(() => {
    if (!target) return;
    setKind(target.kind);
    setSide(target.side);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [target, onClose]);

  useEffect(() => {
    if (!target) return;
    let live = true;
    loadNamedDeals().then((artifact) => {
      if (live) setData(artifact);
    });
    return () => {
      live = false;
    };
  }, [target]);

  const sector = target ? activity.sectors.find((item) => item.slug === target.sectorSlug) : null;
  const stocks = useMemo(() => {
    if (!target) return [];
    return activity.stocks.filter((stock) => stock.sector === target.sectorSlug);
  }, [activity, target]);
  const stockNames = useMemo(
    () => new Map(stocks.map((stock) => [stock.symbol, stock.name])),
    [stocks],
  );

  const groups = useMemo(() => {
    if (!target) return [];
    const symbols = stocks.map((stock) => stock.symbol);
    const all = dealsFor(data, symbols, 10_000);
    const selectedSide = side === 'buy' ? 'BUY' : 'SELL';
    const oppositeSide = side === 'buy' ? 'SELL' : 'BUY';
    const label = kind.toUpperCase();
    const bySymbol = new Map<string, { left: NamedDeal[]; right: NamedDeal[]; matched: Set<NamedDeal> }>();
    for (const deal of all) {
      if (deal.category !== label || deal.side !== selectedSide) continue;
      const group = bySymbol.get(deal.symbol) ?? { left: [], right: [], matched: new Set<NamedDeal>() };
      group.left.push(deal);
      bySymbol.set(deal.symbol, group);
    }
    for (const deal of all) {
      if (deal.side !== oppositeSide) continue;
      const group = bySymbol.get(deal.symbol);
      if (!group) continue;
      group.right.push(deal);
      if (group.left.some((left) => isSamePrint(left, deal))) group.matched.add(deal);
    }
    return [...bySymbol.entries()]
      .map(([symbol, group]) => {
        group.left.sort((a, b) => b.valueCr - a.valueCr);
        group.right.sort((a, b) => (group.matched.has(b) ? 1 : 0) - (group.matched.has(a) ? 1 : 0) || b.valueCr - a.valueCr);
        return {
          symbol,
          name: stockNames.get(symbol) ?? symbol,
          ...group,
          leftValue: group.left.reduce((sum, deal) => sum + deal.valueCr, 0),
          rightValue: group.right.reduce((sum, deal) => sum + deal.valueCr, 0),
        };
      })
      .sort((a, b) => b.leftValue - a.leftValue);
  }, [data, stocks, stockNames, target, kind, side]);

  if (!target) return null;

  const selectedLabel = kind.toUpperCase();
  const sideLabel = side === 'buy' ? 'buying' : 'selling';
  const leftTotal = groups.reduce((sum, group) => sum + group.leftValue, 0);
  const rightTotal = groups.reduce((sum, group) => sum + group.rightValue, 0);
  const oppositeLabel = side === 'buy' ? 'sellers' : 'buyers';
  const days = data?.window.days ?? 60;
  const windowLabel = data
    ? `${dealDate(data.window.from)} to ${dealDate(data.window.to)} (${data.window.days} days)`
    : `the last ${days} days`;

  return createPortal(
    <div
      className="sector-deal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="sector-deal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sector-deal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="sector-deal-head">
          <div>
            <span className="sector-deal-kicker">Sector drill-down</span>
            <h2 id="sector-deal-title">{sector?.name ?? target.sectorSlug}</h2>
            <p>
              {selectedLabel} {sideLabel} · {target.context}. Named rows are NSE bulk and block deals disclosed{' '}
              {windowLabel}; each row carries its own deal date, client, quantity, price and value.
            </p>
          </div>
          <button type="button" className="sector-deal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className="sector-deal-controls">
          <div className="flow-tabs" role="tablist" aria-label="Institution">
            {(['fii', 'dii'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={kind === option}
                className={kind === option ? 'on' : ''}
                onClick={() => setKind(option)}
              >
                {option.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="flow-tabs" role="tablist" aria-label="Side">
            {(['buy', 'sell'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={side === option}
                className={side === option ? 'on' : ''}
                onClick={() => setSide(option)}
              >
                {option === 'buy' ? 'Buying' : 'Selling'}
              </button>
            ))}
          </div>
          <span className="sector-deal-legend">
            {selectedLabel} {sideLabel} <b>{fmtValue(leftTotal)}</b> · {oppositeLabel} <b>{fmtValue(rightTotal)}</b>
          </span>
        </div>

        <p className="sector-deal-note">
          NSE publishes each side separately. “Qty match” marks an opposite-side row with the same stock, date,
          quantity and price; the exchange does not confirm the pair.
        </p>

        {!data ? (
          <p className="sector-deal-empty">Loading named deals…</p>
        ) : groups.length === 0 ? (
          <div className="sector-deal-empty">
            <b>No named {selectedLabel} {sideLabel} print in this sector from {windowLabel}.</b>
            <span>
              The sector flow above comes from shareholding filings, which do not name the fund. Only bulk and block
              deals disclose a client.
            </span>
          </div>
        ) : (
          <div className="sector-deal-list">
            {groups.map((group) => (
              <article className="sector-deal-stock" key={group.symbol}>
                <header>
                  <div>
                    <b>{group.symbol}</b>
                    <span>{group.name}</span>
                  </div>
                  <small>
                    {group.left.length} {selectedLabel} {side === 'buy' ? 'buy' : 'sell'} print
                    {group.left.length === 1 ? '' : 's'} · {fmtValue(group.leftValue)}
                  </small>
                </header>
                <div className="sector-deal-cols">
                  <div className="deal-col left">
                    <div className="deal-col-head">{selectedLabel} {side === 'buy' ? 'bought' : 'sold'}</div>
                    <DealRows rows={group.left} />
                  </div>
                  <div className="deal-col right">
                    <div className="deal-col-head">Disclosed {oppositeLabel}</div>
                    <DealRows rows={group.right} showCategory matched={group.matched} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className="sector-deal-source">
          Large deals (bulk and block) from the exchange. FII/DII labels are inferred from the disclosed client name.
        </p>
      </div>
    </div>,
    document.body,
  );
}
