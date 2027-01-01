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
        const map = await loadCommodityMap().catch(() => null);
        const mapped = commodityStock(map, symbol);
        const mappedLinks: DerivedCommodityLink[] = mapped?.links ?? [];
        let costSplit = mapped?.costSplit ?? null;
        let rawMaterialPct = mapped?.rawMaterialPct ?? null;

        // Publish the map result first so the expense card does not wait for
        // slower fallback lookups.
        if (live) {
          setProfile({
            loading: false,
            links: mappedLinks,
            costSplit,
            rawMaterialPct,
            name: mapped?.name ?? null,
          });
        }

        const depsTask = !costSplit?.length ? loadDepLookup(symbol).catch(() => null) : null;
        const activityTask = !mappedLinks.length ? loadInstitutionalActivity().catch(() => null) : null;

        if (depsTask) {
          const deps = await depsTask;
          if (!live) return;
          if (deps?.costSplit?.length) {
            costSplit = deps.costSplit;
            const raw = deps.costSplit.find((row) => /raw material/i.test(row.label));
            if (raw && Number.isFinite(raw.pct)) rawMaterialPct = raw.pct;
            setProfile((prev) => ({ ...prev, costSplit, rawMaterialPct }));
          }
        }

        if (activityTask) {
          const artifact = await activityTask;
          if (!live) return;
          const stock = stockActivity(artifact, symbol);
          const links = commodityLinksForStock(symbol, stock?.sector ?? null, stock?.sectorName ?? null).map(
            (item) => ({
              ...item,
              basis: 'sector-text' as const,
              confidence: 'medium' as const,
            }),
          );
          if (links.length) setProfile((prev) => ({ ...prev, links }));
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
