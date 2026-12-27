import { useEffect, useState } from 'react';
import ComparisonChart from './ComparisonChart';
import { commodityLinksForStock, type CommodityLink } from '../lib/commodityLinks';
import { commodityStock, loadCommodityMap } from '../lib/commodityMap';
import { loadInstitutionalActivity, stockActivity } from '../lib/institutionalActivity';

export default function CommodityLinkagePanel({ symbol }: { symbol: string }) {
  const [links, setLinks] = useState<CommodityLink[]>([]);
  const [activeId, setActiveId] = useState('');
  const [sectorName, setSectorName] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLinks([]);
    setActiveId('');
    setSectorName(null);
    Promise.all([loadCommodityMap(), loadInstitutionalActivity()])
      .then(([map, artifact]) => {
        if (!live) return;
        const mapped = commodityStock(map, symbol);
        if (mapped) {
          const next: CommodityLink[] = mapped.links;
          setLinks(next);
          setActiveId(next[0]?.id ?? '');
          setSectorName(mapped.sector ?? stockActivity(artifact, symbol)?.sectorName ?? null);
          return;
        }
        const stock = stockActivity(artifact, symbol);
        const next = commodityLinksForStock(symbol, stock?.sector ?? null, stock?.sectorName ?? null);
        setLinks(next);
        setActiveId(next[0]?.id ?? '');
        setSectorName(stock?.sectorName ?? null);
      })
      .catch(() => {
        if (live) setLinks([]);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  const active = links.find((item) => item.id === activeId) ?? links[0];
  if (!active) return null;

  return (
    <section className="panel cm-panel" aria-label="Commodity linkage">
      <div className="panel-title">
        <div>
          <h3>Commodity linkage</h3>
          <span className="hint">
            {active.name} vs {symbol}
            {sectorName ? ` · ${sectorName}` : ''}
          </span>
        </div>
      </div>
      {links.length > 1 && (
        <div className="cm-tabs" role="group" aria-label="Commodity benchmark">
          {links.map((item) => (
            <button
              key={item.id}
              type="button"
              className={item.id === active.id ? 'on' : ''}
              aria-pressed={item.id === active.id}
              onClick={() => setActiveId(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
      <p className="cm-note">
        {active.note} The chart compares the stock with the raw-material benchmark, rebased to 100 over the same window.
      </p>
      <ComparisonChart
        primary={{ name: symbol, symbol, global: false }}
        secondary={{ name: active.name, symbol: active.ticker, global: true }}
        initialRange="1y"
        compact
      />
    </section>
  );
}
