import { useEffect, useState } from 'react';
import { commodityLinksForStock, type DerivedCommodityLink } from './commodityLinks';
import { commodityStock, loadCommodityMap } from './commodityMap';
import { loadDepLookup } from './deps';
import { loadInstitutionalActivity, stockActivity } from './institutionalActivity';

export interface StockCostProfile {
  loading: boolean;
  links: DerivedCommodityLink[];
  costSplit: { label: string; pct: number }[] | null;
  rawMaterialPct: number | null;
  name: string | null;
}

const EMPTY: StockCostProfile = {
  loading: true,
  links: [],
  costSplit: null,
  rawMaterialPct: null,
  name: null,
};

/** One shared load of commodity links + filed cost split for the overview stack. */
export function useStockCostProfile(symbol: string): StockCostProfile {
  const [profile, setProfile] = useState<StockCostProfile>(EMPTY);

  useEffect(() => {
    let live = true;
    setProfile(EMPTY);
    (async () => {
      try {
        const [map, artifact] = await Promise.all([
          loadCommodityMap().catch(() => null),
          loadInstitutionalActivity().catch(() => null),
        ]);
        const mapped = commodityStock(map, symbol);
        let links: DerivedCommodityLink[] = mapped?.links ?? [];
        let costSplit = mapped?.costSplit ?? null;
        let rawMaterialPct = mapped?.rawMaterialPct ?? null;

        if (!links.length) {
          const stock = stockActivity(artifact, symbol);
          links = commodityLinksForStock(symbol, stock?.sector ?? null, stock?.sectorName ?? null).map((item) => ({
            ...item,
            basis: 'sector-text' as const,
            confidence: 'medium' as const,
          }));
        }

        if (!costSplit?.length) {
          const deps = await loadDepLookup(symbol).catch(() => null);
          if (deps?.costSplit?.length) {
            costSplit = deps.costSplit;
            const raw = deps.costSplit.find((row) => /raw material/i.test(row.label));
            if (raw && Number.isFinite(raw.pct)) rawMaterialPct = raw.pct;
          }
        }

        if (live) {
          setProfile({
            loading: false,
            links,
            costSplit,
            rawMaterialPct,
            name: mapped?.name ?? null,
          });
        }
      } catch {
        if (live) {
          setProfile({ loading: false, links: [], costSplit: null, rawMaterialPct: null, name: null });
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [symbol]);

  return profile;
}
