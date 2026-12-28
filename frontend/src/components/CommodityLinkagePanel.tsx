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
            {links.map((item) => `${item.name} (${ROLE_LABEL[item.role].toLowerCase()})`).join(' · ')} vs {symbol}
            {sectorName ? ` · ${sectorName}` : ''}
          </span>
        </div>
      </div>
      <p className="cm-note">
        {links.map((item) => item.note).join(' ')} The chart compares {symbol} with{' '}
        {links.length > 1 ? 'its linked commodity benchmarks' : 'the raw-material benchmark'}, each rebased to 100 over
        the same window.
      </p>
      <ComparisonChart
        primary={{ name: symbol, symbol, global: false }}
        secondaries={links.map((item) => ({ name: item.name, symbol: item.ticker, global: true }))}
        initialRange="1y"
        compact
      />
      <p className="cm-foot">
        All series are rebased to 100 at the start of the selected window. Correlation uses same-date % returns and is
        descriptive, not a forecast.
      </p>
    </section>
  );
}
