import { useEffect, useState } from 'react';
import ComparisonChart from './ComparisonChart';
import { commodityLinksForStock, type CommodityLink } from '../lib/commodityLinks';
import { commodityStock, loadCommodityMap } from '../lib/commodityMap';
import { loadInstitutionalActivity, stockActivity } from '../lib/institutionalActivity';

const ROLE_LABEL: Record<CommodityLink['role'], string> = {
  cost: 'Input cost',
  input: 'Input',
  revenue: 'Revenue',
};

export default function CommodityLinkagePanel({ symbol }: { symbol: string }) {
  const [links, setLinks] = useState<CommodityLink[]>([]);
  const [sectorName, setSectorName] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLinks([]);
    setSectorName(null);
    Promise.all([loadCommodityMap(), loadInstitutionalActivity()])
      .then(([map, artifact]) => {
        if (!live) return;
        const mapped = commodityStock(map, symbol);
        if (mapped) {
          setLinks(mapped.links);
          setSectorName(mapped.sector ?? stockActivity(artifact, symbol)?.sectorName ?? null);
          return;
        }
        const stock = stockActivity(artifact, symbol);
        setLinks(commodityLinksForStock(symbol, stock?.sector ?? null, stock?.sectorName ?? null));
        setSectorName(stock?.sectorName ?? null);
      })
      .catch(() => {
        if (live) setLinks([]);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  if (!links.length) return null;

  return (
    <section className="panel cm-panel" aria-label="Commodity linkage">
      <div className="panel-title cm-head">
        <div>
          <h3>Commodity linkage</h3>
          <span className="hint">
            {links.length === 1 ? links[0].name : `${links.length} raw-material benchmarks`} vs {symbol}
            {sectorName ? ` · ${sectorName}` : ''}
          </span>
        </div>
      </div>

      <div className="cm-list">
        {links.map((link) => (
          <article key={link.id} className="cm-card">
            <div className="cm-card-head">
              <div className="cm-card-title">
                <span className="cm-dot" aria-hidden="true" />
                <b>{link.name}</b>
                <span className={`cm-role ${link.role}`}>{ROLE_LABEL[link.role]}</span>
                <span className="cm-ticker mono">{link.ticker}</span>
              </div>
              <span className="cm-vs">
                {symbol} vs {link.name}
              </span>
            </div>
            <p className="cm-note">{link.note}</p>
            <ComparisonChart
              primary={{ name: symbol, symbol, global: false }}
              secondary={{ name: link.name, symbol: link.ticker, global: true }}
              initialRange="1y"
              compact
            />
          </article>
        ))}
      </div>

      <p className="cm-foot">
        Each pair is rebased to 100 at the start of the selected window. Correlation uses same-date % returns and is
        descriptive, not a forecast.
      </p>
    </section>
  );
}
