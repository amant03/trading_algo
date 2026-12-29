import { useEffect, useState } from 'react';
import ComparisonChart from './ComparisonChart';
import InfoTip from './InfoTip';
import { commodityLinksForStock, type CommodityLink, type DerivedCommodityLink } from '../lib/commodityLinks';
import { commodityStock, loadCommodityMap } from '../lib/commodityMap';
import { loadInstitutionalActivity, stockActivity } from '../lib/institutionalActivity';

const ROLE_LABEL: Record<CommodityLink['role'], string> = {
  cost: 'Input cost',
  input: 'Input',
  revenue: 'Revenue',
};

export default function CommodityLinkagePanel({ symbol }: { symbol: string }) {
  const [links, setLinks] = useState<DerivedCommodityLink[]>([]);

  useEffect(() => {
    let live = true;
    setLinks([]);
    Promise.all([loadCommodityMap(), loadInstitutionalActivity()])
      .then(([map, artifact]) => {
        if (!live) return;
        const mapped = commodityStock(map, symbol);
        if (mapped) {
          setLinks(mapped.links);
          return;
        }
        const stock = stockActivity(artifact, symbol);
        setLinks(
          commodityLinksForStock(symbol, stock?.sector ?? null, stock?.sectorName ?? null).map((item) => ({
            ...item,
            basis: 'sector-text',
            confidence: 'medium',
          })),
        );
      })
      .catch(() => {
        if (live) setLinks([]);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  if (!links.length) return null;

  const reason = links
    .map(
      (item) =>
        `${item.name} (${ROLE_LABEL[item.role].toLowerCase()}): ${item.note}${
          item.evidence ? ` Evidence: ${item.evidence}` : ''
        }`,
    )
    .join(' ');

  return (
    <section className="panel cm-panel" aria-label="Commodity linkage">
      <div className="panel-title cm-head">
        <div className="cm-title">
          <h3>Commodity linkage</h3>
          <InfoTip above text={reason} label="Why this commodity is linked" />
        </div>
      </div>
      <ComparisonChart
        primary={{ name: symbol, symbol, global: false }}
        secondaries={links.map((item) => ({ name: item.name, symbol: item.ticker, global: true }))}
        initialRange="1y"
        compact
        minimal
      />
    </section>
  );
}
