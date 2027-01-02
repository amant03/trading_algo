/**
 * Weekly all-stock commodity linkage + cost-structure map.
 *
 * Derived from the published supply-chain artifact (dependencies.json), the
 * sector map (sectors.json), sector-analysis symbol slugs, universe and
 * analysis files. No external scraping is done here; it turns the filings
 * already read by the dependency engine into a compact lookup for every
 * covered stock:
 *
 *   - commodity benchmark links with basis/confidence/evidence
 *   - filed cost split (raw materials / employee / other) for cost breakup
 *   - raw-material share of sales and factor labels
 *
 * Writes: frontend/public/commodity-map.json
 * Run: npx tsx scripts/ci/commodity-map.ts
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COMMODITY_RULES_VERSION,
  deriveCommodityLinks,
  type DerivedCommodityLink,
} from '../../frontend/src/lib/commodityLinks.ts';
import { decodeEntities } from '../../frontend/src/format.ts';

const PUB = join(process.cwd(), 'frontend', 'public');
const IN_DIR = process.env.COMMODITY_MAP_IN || PUB;
const OUT = process.env.COMMODITY_MAP_OUT || join(PUB, 'commodity-map.json');

interface DependencyRow {
  name?: string;
  symbol?: string | null;
  side?: string;
}
interface DependencyEntry {
  suppliers?: DependencyRow[];
  costSplit?: { label: string; pct: number }[] | null;
  factors?: { label: string; evidence?: string; source?: string }[] | null;
  checkedAt?: string;
  coverage?: { pageFound?: boolean; complete?: boolean; checkedAt?: string } | null;
}
interface DependenciesFile {
  generatedAt?: string;
  topN?: number;
  universe?: number;
  data?: Record<string, DependencyEntry>;
}
interface SectorsFile {
  updatedAt?: string;
  sectors?: Record<string, { sector?: string; industry?: string }>;
}
interface SectorAnalysisFile {
  generatedAt?: string;
  symbolSectors?: Record<string, string>;
}
interface UniverseFile {
  generatedAt?: string;
  stocks?: { symbol?: string; name?: string }[];
}
interface AnalysisFile {
  generatedAt?: string;
  stocks?: Record<string, { symbol?: string; name?: string; marketCap?: number | null; sector?: string | null; industry?: string | null }>;
}

export interface CommodityMapStock {
  symbol: string;
  name: string;
  sector: string | null;
  industry: string | null;
  sectorSlug: string | null;
  marketCapCr: number | null;
  links: DerivedCommodityLink[];
  costSplit: { label: string; pct: number }[] | null;
  rawMaterialPct: number | null;
  factorLabels: string[];
  coverage: { pageFound: boolean | null; complete: boolean | null; checkedAt: string | null };
}

export interface CommodityMapArtifact {
  generatedAt: string;
  schemaVersion: number;
  rulesVersion: number;
  source: string;
  method: string;
  inputs: Record<string, string | null>;
  counts: {
    universe: number;
    symbols: number;
    linked: number;
    withCostSplit: number;
    withFactors: number;
    withFilingLinks: number;
    byCommodity: Record<string, number>;
  };
  commodities: Record<string, { id: string; name: string; ticker: string }>;
  symbols: Record<string, CommodityMapStock>;
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export function buildCommodityMap(
  dependencies: DependenciesFile | null,
  sectors: SectorsFile | null,
  sectorAnalysis: SectorAnalysisFile | null,
  universe: UniverseFile | null,
  analysis: AnalysisFile | null,
  generatedAt = new Date().toISOString(),
): CommodityMapArtifact {
  const depData = dependencies?.data ?? {};
  const names = new Map<string, string>();
  for (const row of universe?.stocks ?? []) {
    if (row.symbol && row.name) names.set(row.symbol.toUpperCase(), row.name);
  }
  const analysisStocks = analysis?.stocks ?? {};
  const symbols: Record<string, CommodityMapStock> = {};
  const byCommodity: Record<string, number> = {};
  const commodities: Record<string, { id: string; name: string; ticker: string }> = {};
  let linked = 0;
  let withCostSplit = 0;
  let withFactors = 0;
  let withFilingLinks = 0;

  const keys = new Set<string>([
    ...Object.keys(depData),
    ...Object.keys(sectorAnalysis?.symbolSectors ?? {}),
    ...Object.keys(analysisStocks),
  ]);
  for (const rawSymbol of [...keys].sort()) {
    const symbol = rawSymbol.trim().toUpperCase();
    if (!symbol) continue;
    const entry = depData[symbol] ?? depData[rawSymbol] ?? {};
    const sectorInfo = sectors?.sectors?.[symbol] ?? sectors?.sectors?.[rawSymbol] ?? {};
    const sectorSlug = sectorAnalysis?.symbolSectors?.[symbol] ?? sectorAnalysis?.symbolSectors?.[rawSymbol] ?? null;
    const sectorText = `${sectorInfo.sector ?? ''} ${sectorInfo.industry ?? ''}`.trim();
    const fallbackSectorText = `${analysisStocks[symbol]?.sector ?? ''} ${analysisStocks[symbol]?.industry ?? ''}`.trim();
    const deriveSectorText = sectorText || fallbackSectorText;
    const rawInputs = [...new Set(
      (entry.suppliers ?? [])
        .filter((row) => row?.side === 'supplier' && !row.symbol && typeof row.name === 'string' && row.name.trim())
        .map((row) => (row.name as string).trim()),
    )].slice(0, 20);
    const costSplit = Array.isArray(entry.costSplit)
      ? entry.costSplit.filter((item) => typeof item?.label === 'string' && typeof item?.pct === 'number' && Number.isFinite(item.pct))
      : null;
    const rawRow = costSplit?.find((item) => /raw material/i.test(item.label));
    const rawMaterialPct = rawRow ? round(rawRow.pct, 2) : null;
    const factorLabels = [...new Set(
      (entry.factors ?? [])
        .map((factor) => (typeof factor?.label === 'string' ? factor.label.trim() : ''))
        .filter(Boolean),
    )].slice(0, 12);
    const filingFactors = (entry.factors ?? [])
      .map((factor) => ({
        label: typeof factor?.label === 'string' ? factor.label : '',
        evidence: typeof factor?.evidence === 'string' ? factor.evidence : '',
      }))
      .filter((factor) => factor.evidence.trim().length > 0);
    const links = deriveCommodityLinks({
      symbol,
      sectorSlug,
      sectorText: deriveSectorText,
      rawInputs,
      factorLabels,
      filingFactors,
      rawMaterialPct,
    });
    const mcapRaw = analysisStocks[symbol]?.marketCap;
    const marketCapCr =
      typeof mcapRaw === 'number' && Number.isFinite(mcapRaw) && mcapRaw > 0
        ? round(mcapRaw / 1e7, 0)
        : null;
    if (costSplit?.length) withCostSplit += 1;
    if (factorLabels.length) withFactors += 1;
    if (links.some((item) => item.basis === 'filing')) withFilingLinks += 1;
    if (links.length) {
      linked += 1;
      for (const item of links) {
        byCommodity[item.id] = (byCommodity[item.id] ?? 0) + 1;
        commodities[item.id] = { id: item.id, name: item.name, ticker: item.ticker };
      }
    }
    const rawSector = sectorInfo.sector ?? analysisStocks[symbol]?.sector ?? null;
    const rawIndustry = sectorInfo.industry ?? analysisStocks[symbol]?.industry ?? null;
    symbols[symbol] = {
      symbol,
      name: decodeEntities(names.get(symbol) ?? analysisStocks[symbol]?.name ?? symbol),
      sector: rawSector ? decodeEntities(rawSector) : null,
      industry: rawIndustry ? decodeEntities(rawIndustry) : null,
      sectorSlug,
      marketCapCr,
      links,
      costSplit: costSplit?.length ? costSplit : null,
      rawMaterialPct,
      factorLabels,
      coverage: {
        pageFound: entry.coverage?.pageFound ?? null,
        complete: entry.coverage?.complete ?? null,
        checkedAt: entry.checkedAt ?? entry.coverage?.checkedAt ?? null,
      },
    };
  }

  return {
    generatedAt,
    schemaVersion: 1,
    rulesVersion: COMMODITY_RULES_VERSION,
    source: 'Dependencies filings + sector map + analysis/universe artifacts',
    method:
      'Curated sector rules with explicit stock overrides; excludes pharma/health, financials, software, telecom and media; sector slugs must agree with the company sector text; supplier lists and macro factor labels never create links. Descriptive linkage, not a forecast.',
    inputs: {
      dependenciesGeneratedAt: dependencies?.generatedAt ?? null,
      sectorsUpdatedAt: sectors?.updatedAt ?? null,
      sectorAnalysisGeneratedAt: sectorAnalysis?.generatedAt ?? null,
      universeGeneratedAt: universe?.generatedAt ?? null,
      analysisGeneratedAt: analysis?.generatedAt ?? null,
    },
    counts: {
      universe: dependencies?.universe ?? Object.keys(depData).length,
      symbols: Object.keys(symbols).length,
      linked,
      withCostSplit,
      withFactors,
      withFilingLinks,
      byCommodity,
    },
    commodities,
    symbols,
  };
}

async function main(): Promise<void> {
  const dependencies = readJson<DependenciesFile>(join(IN_DIR, 'dependencies.json'));
  if (!dependencies?.data || !Object.keys(dependencies.data).length) {
    console.warn('commodity-map: dependencies.json missing or empty');
    return;
  }
  const artifact = buildCommodityMap(
    dependencies,
    readJson<SectorsFile>(join(IN_DIR, 'sectors.json')),
    readJson<SectorAnalysisFile>(join(IN_DIR, 'sector-analysis.json')),
    readJson<UniverseFile>(join(IN_DIR, 'universe.json')),
    readJson<AnalysisFile>(join(IN_DIR, 'analysis.json')),
  );
  mkdirSync(dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  const bytes = JSON.stringify(artifact).length;
  console.log(
    `commodity-map: ${artifact.counts.symbols} symbols · ${artifact.counts.linked} linked · ${artifact.counts.withCostSplit} with cost split · ${artifact.counts.withFilingLinks} filing links · ${(bytes / 1024 / 1024).toFixed(2)} MB -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('commodity-map failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
