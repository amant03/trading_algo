import { useEffect, useMemo, useState } from 'react';
import {
  dealDate,
  dealsFor,
  fmtQty,
  fmtValue,
  loadNamedDeals,
  type NamedDealsArtifact,
} from '../lib/namedDeals';
import './NamedDeals.css';

export default function NamedDeals({
  symbol,
  symbols,
  title = 'Named FII/DII deals',
  limit = 10,
  bare = false,
  includeOther = false,
  hideWhenEmpty = false,
}: {
  symbol?: string;
  symbols?: string[];
  title?: string;
  limit?: number;
  bare?: boolean;
  includeOther?: boolean;
  /** Stock pages omit the card when this name has no classified FII/DII deal. */
  hideWhenEmpty?: boolean;
}) {
  const [data, setData] = useState<NamedDealsArtifact | null>(null);
  const [loading, setLoading] = useState(true);
  const keys = useMemo(() => (symbols?.length ? symbols : symbol ? [symbol] : []), [symbol, symbols]);
  const showSymbol = keys.length !== 1;

  useEffect(() => {
    let live = true;
    setLoading(true);
    loadNamedDeals().then((artifact) => {
      if (!live) return;
      setData(artifact);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, []);

  const rows = useMemo(() => {
    const all = dealsFor(data, keys, 5000);
    const visible = includeOther ? all : all.filter((deal) => deal.category !== 'Other');
    return visible.slice(0, limit);
  }, [data, keys, limit, includeOther]);

  if (hideWhenEmpty && (loading || !data || rows.length === 0)) return null;

  if (loading) {
    return (
      <section className={`named-deals${bare ? ' is-bare' : ' panel'}`}>
        <div className="named-loading">Loading named FII/DII deals…</div>
      </section>
    );
  }

  return (
    <section className={`named-deals${bare ? ' is-bare' : ' panel'}`} aria-label={title}>
      <header className="named-head">
        <div>
          <h3>{title}</h3>
          <p>Bulk and block disclosures that name the client. Large deals only — not the full holding change.</p>
        </div>
        {data ? (
          <a className="named-source" href={data.sourceUrl} target="_blank" rel="noopener noreferrer">
            NSE · last {data.window.days} days ↗
          </a>
        ) : null}
      </header>

      {!data ? (
        <p className="named-empty">The named-deal feed is not available right now.</p>
      ) : rows.length === 0 ? (
        <p className="named-empty">
          No named FII/DII bulk or block deal for {showSymbol ? 'these stocks' : keys[0]} in the last{' '}
          {data.window.days} days.
        </p>
      ) : (
        <div className="named-table-wrap">
          <table className="named-table">
            <thead>
              <tr>
                <th>Date</th>
                {showSymbol ? <th>Stock</th> : null}
                <th>Client</th>
                <th>Type</th>
                <th>Side</th>
                <th className="num">Quantity</th>
                <th className="num">Price</th>
                <th className="num">Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((deal, index) => (
                <tr key={`${deal.symbol}-${deal.date}-${deal.client}-${deal.side}-${index}`}>
                  <td className="named-date">{dealDate(deal.date)}</td>
                  {showSymbol ? <td className="named-symbol">{deal.symbol}</td> : null}
                  <td className="named-client" title={deal.client}>{deal.client}</td>
                  <td>
                    <span className={`named-cat ${deal.category.toLowerCase()}`}>{deal.category}</span>
                  </td>
                  <td>
                    <span className={deal.side === 'BUY' ? 'up' : 'down'}>{deal.side === 'BUY' ? 'Buy' : 'Sell'}</span>
                  </td>
                  <td className="num mono">{fmtQty(deal.qty)}</td>
                  <td className="num mono">₹{deal.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                  <td className="num mono">{fmtValue(deal.valueCr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="named-note">
        {data?.note ??
          'NSE publishes a client name only for bulk and block deals. The FII/DII label is inferred from that name.'}{' '}
        A missing row does not mean the institution did nothing.
      </p>
    </section>
  );
}
