export interface CommodityLink {
  id: string;
  name: string;
  ticker: string;
  role: 'cost' | 'revenue' | 'input';
  note: string;
}

export type CommodityLinkBasis = 'symbol' | 'sector-slug' | 'sector-text' | 'filing';
export type CommodityLinkConfidence = 'high' | 'medium' | 'low';

export interface DerivedCommodityLink extends CommodityLink {
  basis: CommodityLinkBasis;
  confidence: CommodityLinkConfidence;
  evidence?: string | null;
}

const link = (
  id: string,
  name: string,
  ticker: string,
  role: CommodityLink['role'],
  note: string,
): CommodityLink => ({ id, name, ticker, role, note });

export const COMMODITY_LINKS = {
  brent: (note: string, role: CommodityLink['role'] = 'cost') =>
    link('brent', 'Brent crude oil', 'BZ=F', role, note),
  natgas: (note: string, role: CommodityLink['role'] = 'cost') =>
    link('natural-gas', 'Natural gas (Henry Hub)', 'NG=F', role, note),
  copper: (note: string, role: CommodityLink['role'] = 'cost') =>
    link('copper', 'Copper', 'HG=F', role, note),
  aluminium: (note: string, role: CommodityLink['role'] = 'cost') =>
    link('aluminium', 'Aluminium', 'ALI=F', role, note),
  zinc: (note: string, role: CommodityLink['role'] = 'input') =>
    link('zinc', 'Zinc', 'ZNC=F', role, note),
  ironOre: (note: string, role: CommodityLink['role'] = 'cost') =>
    link('iron-ore', 'Iron ore', 'TIO=F', role, note),
  steel: (note: string, role: CommodityLink['role'] = 'revenue') =>
    link('steel', 'Steel (HRC futures)', 'HRC=F', role, note),
  gold: (note: string, role: CommodityLink['role'] = 'cost') =>
    link('gold', 'Gold', 'GC=F', role, note),
  silver: (note: string, role: CommodityLink['role'] = 'input') =>
    link('silver', 'Silver', 'SI=F', role, note),
  cotton: (note: string, role: CommodityLink['role'] = 'cost') =>
    link('cotton', 'Cotton', 'CT=F', role, note),
  sugar: (note: string, role: CommodityLink['role'] = 'input') =>
    link('sugar', 'Sugar', 'SB=F', role, note),
} as const;

const NATURAL_GAS_COST =
  'Natural gas / LNG is the primary feedstock or tariff benchmark for this business.';
const CRUDE_COST =
  'Crude-linked feedstock, fuel or freight is a material input cost for this business.';
const CRUDE_REVENUE =
  'Realisation moves with crude oil benchmarks; higher crude usually supports revenue.';

/** Explicit symbol-level benches where the sector default would be too broad. */
const SYMBOL_LINKS: Record<string, CommodityLink[]> = {
  MGL: [COMMODITY_LINKS.natgas(NATURAL_GAS_COST)],
  IGL: [COMMODITY_LINKS.natgas(NATURAL_GAS_COST)],
  ATGL: [COMMODITY_LINKS.natgas(NATURAL_GAS_COST)],
  GUJENERGY: [COMMODITY_LINKS.natgas(NATURAL_GAS_COST)],
  GAIL: [COMMODITY_LINKS.natgas('Gas transmission and marketing spreads are tied to natural gas / LNG prices.')],
  PETRONET: [COMMODITY_LINKS.natgas('LNG regasification and gas trading are linked to natural gas / LNG benchmarks.')],
  IOC: [COMMODITY_LINKS.brent('Crude oil is the main refinery feedstock; crude also drives inventory gains and losses.')],
  BPCL: [COMMODITY_LINKS.brent('Crude oil is the main refinery feedstock; crude also drives inventory gains and losses.')],
  HINDPETRO: [COMMODITY_LINKS.brent('Crude oil is the main refinery feedstock; crude also drives inventory gains and losses.')],
  MRPL: [COMMODITY_LINKS.brent('Crude oil is the main refinery feedstock; crude also drives inventory gains and losses.')],
  RELIANCE: [COMMODITY_LINKS.brent('Crude drives refining, petrochemical feedstock and upstream realisations.')],
  ONGC: [COMMODITY_LINKS.brent(CRUDE_REVENUE, 'revenue')],
  OIL: [COMMODITY_LINKS.brent(CRUDE_REVENUE, 'revenue')],
  COALINDIA: [],
  HINDALCO: [COMMODITY_LINKS.aluminium('Aluminium and alumina prices drive both realisations and input costs.')],
  VEDL: [
    COMMODITY_LINKS.aluminium('Aluminium and alumina prices drive a large share of realisations.'),
    COMMODITY_LINKS.zinc('Zinc realisations move with the LME zinc benchmark.'),
  ],
  NATIONALUM: [COMMODITY_LINKS.aluminium('Aluminium and alumina prices drive realisations and input costs.')],
  HINDZINC: [
    COMMODITY_LINKS.zinc('Zinc realisations move with the LME zinc benchmark.'),
    COMMODITY_LINKS.silver('Silver is a valuable by-product and moves with the silver benchmark.'),
  ],
  TATASTEEL: [COMMODITY_LINKS.ironOre('Iron ore and coking coal are primary steel inputs; iron ore is the traded benchmark.')],
  JSWSTEEL: [COMMODITY_LINKS.ironOre('Iron ore and coking coal are primary steel inputs; iron ore is the traded benchmark.')],
  SAIL: [COMMODITY_LINKS.ironOre('Iron ore and coking coal are primary steel inputs; iron ore is the traded benchmark.')],
  JINDALSTEL: [COMMODITY_LINKS.ironOre('Iron ore and coking coal are primary steel inputs; iron ore is the traded benchmark.')],
  TITAN: [COMMODITY_LINKS.gold('Gold is the main raw material and demand driver for jewellery.')],
  KALYANKJIL: [COMMODITY_LINKS.gold('Gold is the main raw material and demand driver for jewellery.')],
  LALITHAA: [COMMODITY_LINKS.gold('Gold is the main raw material and demand driver for jewellery.')],
  THANGAMAYL: [COMMODITY_LINKS.gold('Gold is the main raw material and demand driver for jewellery.')],
  PCJEWELLER: [COMMODITY_LINKS.gold('Gold is the main raw material and demand driver for jewellery.')],
  BLUESTONE: [COMMODITY_LINKS.gold('Gold is the main raw material and demand driver for jewellery.')],
  POLYCAB: [COMMODITY_LINKS.copper('Copper is the primary conductor input for cables and wires.')],
  KEI: [COMMODITY_LINKS.copper('Copper is the primary conductor input for cables and wires.')],
  RRKABEL: [COMMODITY_LINKS.copper('Copper is the primary conductor input for cables and wires.')],
  INDIGO: [COMMODITY_LINKS.brent('Aviation turbine fuel is a major operating cost and is priced off crude oil.')],
  COROMANDEL: [COMMODITY_LINKS.natgas('Ammonia and natural gas are key fertiliser inputs.')],
  CHAMBLFERT: [COMMODITY_LINKS.natgas('Ammonia and natural gas are key fertiliser inputs.')],
  GNFC: [COMMODITY_LINKS.natgas('Natural gas is a key feedstock for ammonia and urea.')],
  FACT: [COMMODITY_LINKS.natgas('Ammonia and natural gas are key fertiliser inputs.')],
  DEEPAKFERT: [COMMODITY_LINKS.natgas('Ammonia and natural gas are key fertiliser inputs.')],
  BALRAMCHIN: [COMMODITY_LINKS.sugar('Sugar realisations and cane costs are linked to the sugar cycle.')],
  SHREERENUKA: [COMMODITY_LINKS.sugar('Sugar realisations and cane costs are linked to the sugar cycle.')],
};

const SECTOR_LINKS: Record<string, CommodityLink[]> = {
  'gas-distribution': [COMMODITY_LINKS.natgas(NATURAL_GAS_COST)],
  'oil-gas': [COMMODITY_LINKS.brent(CRUDE_COST)],
  tyres: [
    COMMODITY_LINKS.brent(
      'Tyres use petro-based synthetic rubber, carbon black and process oils; natural rubber has no free global futures feed here, so crude is shown as the traded petro-linked proxy.',
    ),
  ],
  paints: [
    COMMODITY_LINKS.brent(
      'Resins, solvents, intermediates and packaging are crude-linked; crude oil is the main traded input proxy.',
    ),
  ],
  jewellery: [COMMODITY_LINKS.gold('Gold is the main raw material and demand driver for jewellery.')],
  textiles: [COMMODITY_LINKS.cotton('Cotton and yarn prices are key raw-material benchmarks for textiles.')],
  'cables-wires': [COMMODITY_LINKS.copper('Copper is the primary conductor input for cables and wires.')],
  cement: [
    COMMODITY_LINKS.brent(
      'Fuel, petcoke and freight are crude-linked cost lines; crude is used as the traded energy-cost proxy.',
    ),
  ],
  power: [
    COMMODITY_LINKS.brent(
      'Fuel and freight costs move with energy prices; crude is used as a proxy where coal/gas has no free global futures feed.',
    ),
  ],
  chemicals: [COMMODITY_LINKS.brent('Crude oil is the primary feedstock for many petrochemicals and specialty chemicals.')],
  'agro-chemicals': [
    COMMODITY_LINKS.brent('Petro-based intermediates and freight are key inputs for agrochemicals.'),
  ],
  auto: [COMMODITY_LINKS.aluminium('Steel, aluminium and copper are key auto inputs; aluminium is the traded light-metal benchmark.')],
  'auto-ancillary': [
    COMMODITY_LINKS.aluminium('Steel, aluminium and copper feed auto components; aluminium is the traded benchmark.'),
  ],
};

/** Last-resort sector/industry keyword match when a stock has no slug. */
function linksFromText(text: string): CommodityLink[] {
  const t = text.toLowerCase();
  if (/gas distributor|regulated gas|gas distribution|city gas|\blng\b|natural gas/.test(t)) {
    return [COMMODITY_LINKS.natgas(NATURAL_GAS_COST)];
  }
  if (
    /oil refining|integrated oil|oil & gas production|oil and gas production|oilfield services|refin|crude|petroleum/.test(
      t,
    )
  ) {
    return [COMMODITY_LINKS.brent(CRUDE_COST)];
  }
  if (/\bsteel\b|iron ore|coking coal/.test(t)) {
    return [COMMODITY_LINKS.ironOre('Iron ore and coking coal are primary steel inputs; iron ore is the traded benchmark.')];
  }
  if (/\balumin(i)?um\b|alumina|bauxite/.test(t)) {
    return [COMMODITY_LINKS.aluminium('Aluminium and alumina prices drive realisations and input costs.')];
  }
  if (/\bcopper\b/.test(t)) return [COMMODITY_LINKS.copper('Copper is the primary input for conductors and electrical products.')];
  if (/\bzinc\b/.test(t)) return [COMMODITY_LINKS.zinc('Zinc realisations move with the LME zinc benchmark.')];
  if (/jewell|\bgold\b/.test(t)) return SECTOR_LINKS.jewellery;
  if (/\bsilver\b/.test(t)) return [COMMODITY_LINKS.silver('Silver is a precious-metal input and by-product benchmark.')];
  if (/tyre|tire|rubber/.test(t)) return SECTOR_LINKS.tyres;
  if (/paint|coating/.test(t)) return SECTOR_LINKS.paints;
  if (/textile|cotton|apparel|footwear/.test(t)) return SECTOR_LINKS.textiles;
  if (/cable|wire/.test(t)) return SECTOR_LINKS['cables-wires'];
  if (/cement|construction materials/.test(t)) return SECTOR_LINKS.cement;
  if (/electric utilit|alternative power|power generation|utilities/.test(t)) return SECTOR_LINKS.power;
  if (/chemical/.test(t)) return SECTOR_LINKS.chemicals;
  if (/auto parts|motor vehicles|trucks|farm machinery|automotive/.test(t)) return SECTOR_LINKS.auto;
  if (/airlines|air freight|courier|trucking|marine shipping/.test(t)) {
    return [COMMODITY_LINKS.brent('Fuel and freight are material operating costs linked to crude oil.')];
  }
  if (/packaging|containers/.test(t)) {
    return [COMMODITY_LINKS.brent('Resins, plastics and packaging films are crude-linked inputs.')];
  }
  if (/\bsugar\b/.test(t)) return [COMMODITY_LINKS.sugar('Sugar realisations and cane costs are linked to the sugar cycle.')];
  return [];
}

const RAW_INPUT_RULES: { re: RegExp; make: () => CommodityLink }[] = [
  { re: /\bnatural gas\b|\blng\b|piped natural gas/, make: () => COMMODITY_LINKS.natgas(NATURAL_GAS_COST) },
  {
    re: /crude oil|crude\b|furnace oil|naphtha|petroleum|polymers?|resins?|solvents?|plastics?|petro/i,
    make: () => COMMODITY_LINKS.brent(CRUDE_COST),
  },
  { re: /\bcopper\b/, make: () => COMMODITY_LINKS.copper('Copper is the primary conductor input.') },
  { re: /alumin(i)?um|alumina|bauxite/, make: () => COMMODITY_LINKS.aluminium('Aluminium and alumina prices drive realisations and input costs.') },
  { re: /\bzinc\b/, make: () => COMMODITY_LINKS.zinc('Zinc realisations move with the LME zinc benchmark.') },
  { re: /iron ore|coking coal|\bsteel\b/, make: () => COMMODITY_LINKS.ironOre('Iron ore and coking coal are primary steel inputs.') },
  { re: /\bgold\b/, make: () => COMMODITY_LINKS.gold('Gold is a primary raw material for jewellery.') },
  { re: /\bsilver\b/, make: () => COMMODITY_LINKS.silver('Silver is a precious-metal input and by-product benchmark.') },
  { re: /cotton|yarn/, make: () => COMMODITY_LINKS.cotton('Cotton and yarn prices are key raw-material benchmarks.') },
  { re: /\bsugar\b/, make: () => COMMODITY_LINKS.sugar('Sugar realisations and cane costs are linked to the sugar cycle.') },
  {
    re: /rubber|carbon black/,
    make: () =>
      COMMODITY_LINKS.brent(
        'Rubber, carbon black and process oils are petro-linked inputs; crude oil is shown as the traded proxy.',
      ),
  },
  { re: /ammonia/, make: () => COMMODITY_LINKS.natgas('Ammonia is made from natural gas; gas is a key feedstock.') },
];

function isFinancialSector(text: string): boolean {
  return /\b(bank|banking|nbfc|finance|financial|insurance|asset management|investment trust|real estate|software|it services|telecom)\b/i.test(
    text,
  );
}

/**
 * Derive commodity links with provenance for the weekly all-stock artifact.
 * Explicit symbol and curated sector rules win; filing evidence is only used
 * when material raw-material lines are present and never for financials.
 */
export function deriveCommodityLinks(input: {
  symbol: string;
  sectorSlug?: string | null;
  sectorText?: string | null;
  rawInputs?: string[];
  factorLabels?: string[];
  rawMaterialPct?: number | null;
}): DerivedCommodityLink[] {
  const key = input.symbol.trim().toUpperCase();
  const tagged = (links: CommodityLink[], basis: CommodityLinkBasis, confidence: CommodityLinkConfidence, evidence?: string | null) =>
    links.map((item) => ({ ...item, basis, confidence, ...(evidence ? { evidence } : {}) }));
  let links: DerivedCommodityLink[] = [];
  if (Object.prototype.hasOwnProperty.call(SYMBOL_LINKS, key)) {
    links = tagged(SYMBOL_LINKS[key], 'symbol', 'high');
  } else if (input.sectorSlug && SECTOR_LINKS[input.sectorSlug]) {
    links = tagged(SECTOR_LINKS[input.sectorSlug], 'sector-slug', 'high');
  } else {
    const text = `${input.sectorSlug ?? ''} ${input.sectorText ?? ''}`;
    const textLinks = linksFromText(text);
    if (textLinks.length) links = tagged(textLinks, 'sector-text', 'medium');
  }

  const sectorText = `${input.sectorSlug ?? ''} ${input.sectorText ?? ''}`;
  const materiality = input.rawMaterialPct ?? null;
  const canUseFiling =
    !isFinancialSector(sectorText) &&
    (materiality != null ? materiality >= 30 : (input.rawInputs?.length ?? 0) > 0) &&
    (materiality !== null && materiality >= 30 ? true : (input.factorLabels ?? []).includes('Input costs'));
  if (canUseFiling) {
    const existing = new Set(links.map((item) => item.ticker));
    const candidates: { text: string; link: CommodityLink }[] = [];
    for (const raw of input.rawInputs ?? []) {
      for (const rule of RAW_INPUT_RULES) {
        if (rule.re.test(raw)) candidates.push({ text: raw, link: rule.make() });
      }
    }
    if (links.length === 0 && candidates.length === 0) {
      for (const label of input.factorLabels ?? []) {
        if (!/crude|steel|metal/i.test(label)) continue;
        if (/crude/i.test(label)) candidates.push({ text: label, link: COMMODITY_LINKS.brent(CRUDE_COST) });
        if (/steel|metal/i.test(label)) {
          candidates.push({
            text: label,
            link: COMMODITY_LINKS.ironOre('Steel and metal prices are key input/output benchmarks.'),
          });
        }
      }
    }
    for (const candidate of candidates) {
      if (existing.has(candidate.link.ticker)) continue;
      existing.add(candidate.link.ticker);
      links.push({
        ...candidate.link,
        basis: 'filing',
        confidence: materiality != null && materiality >= 40 ? 'medium' : 'low',
        evidence: candidate.text.slice(0, 180),
      });
      if (links.length >= 3) break;
    }
  }
  return links;
}

export function commodityLinksForStock(
  symbol: string,
  sectorSlug?: string | null,
  sectorText?: string | null,
): CommodityLink[] {
  return deriveCommodityLinks({ symbol, sectorSlug, sectorText }).map(({ basis: _basis, confidence: _confidence, evidence: _evidence, ...item }) => item);
}
