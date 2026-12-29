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

/** Bumped when the linkage rules get materially stricter so the client prefers
 *  a freshly built bundled map over an older published artifact. */
export const COMMODITY_RULES_VERSION = 2;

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
  'Crude oil is a direct feedstock, fuel or freight benchmark for this business.';
const CRUDE_REVENUE =
  'Revenue and realisations move with crude oil benchmarks.';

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
      'Tyres use crude-linked synthetic rubber, carbon black and process oils; crude is the traded petro-linked proxy.',
    ),
  ],
  paints: [
    COMMODITY_LINKS.brent(
      'Resins, solvents and binders are crude-linked; crude oil is the traded input proxy.',
    ),
  ],
  jewellery: [COMMODITY_LINKS.gold('Gold is the main raw material and demand driver for jewellery.')],
  textiles: [COMMODITY_LINKS.cotton('Cotton and yarn prices are key raw-material benchmarks for textiles.')],
  'cables-wires': [COMMODITY_LINKS.copper('Copper is the primary conductor input for cables and wires.')],
  cement: [
    COMMODITY_LINKS.brent(
      'Fuel, petcoke and freight are crude-linked energy costs; crude is used as the traded energy proxy.',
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

/** Sectors where a generic commodity link is almost always a false positive
 *  (services, finance, pharma/health, software, telecom, media). Explicit
 *  symbol overrides still win. */
function isExcludedSector(text: string): boolean {
  return /\b(bank|banking|nbfc|finance|financial|insurance|asset management|mutual fund|investment trust|real estate|realty|software|it services|information technology|technology services|packaged software|telecom|telecommunication|wireless|broadcasting|media|pharma|pharmaceutical|drug|medicine|health|hospital|biotech|biotechnology|medical|diagnostic|life sciences|cdmo|cro)\b/i.test(
    text,
  );
}

/** A sector slug only wins when the company's own sector text agrees with it;
 *  broad sector baskets in sector-analysis sometimes include unrelated names. */
const SLUG_CONFIRM: Record<string, RegExp> = {
  'gas-distribution': /gas distributor|regulated gas|gas distribution|city gas/,
  'oil-gas': /oil|refin|petroleum|crude|gas distribution|city gas/,
  tyres: /tyre|tire|rubber|automotive aftermarket/,
  paints: /paint|coating|industrial specialties/,
  jewellery: /jewell|retail trade/,
  textiles: /textile|apparel|footwear/,
  'cables-wires': /cable|wire|electrical/,
  cement: /cement|construction materials/,
  chemicals: /chemical|petrochemical/,
  'agro-chemicals': /agro|fertiliz|agricultural/,
  auto: /auto|motor|vehicle|consumer durables/,
  'auto-ancillary': /auto|motor|vehicle|components|producer manufacturing/,
};

/** Last-resort sector/industry keyword match when a stock has no slug. */
function linksFromText(text: string): CommodityLink[] {
  const t = text.toLowerCase();
  if (/gas distributor|regulated gas|gas distribution|city gas|\blng\b|natural gas|fertiliz|agricultural input/.test(t)) {
    return [COMMODITY_LINKS.natgas(NATURAL_GAS_COST)];
  }
  if (
    /oil refining|integrated oil|oil & gas production|oil and gas production|oilfield services|drilling|exploration|refin|crude|petroleum/.test(
      t,
    )
  ) {
    const revenue = /production|exploration|upstream|oilfield services|drilling/.test(t);
    return [COMMODITY_LINKS.brent(revenue ? CRUDE_REVENUE : CRUDE_COST, revenue ? 'revenue' : 'cost')];
  }
  if (/\bsteel\b|iron ore|coking coal|metal fabrication/.test(t)) {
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
  if (/textile|cotton|apparel|footwear|yarn/.test(t)) return SECTOR_LINKS.textiles;
  if (/cables?\s*(?:&|and)\s*wires?|electrical cables?|winding wire/.test(t)) return SECTOR_LINKS['cables-wires'];
  if (/cement|construction materials/.test(t)) return SECTOR_LINKS.cement;
  if (/chemical/.test(t)) return SECTOR_LINKS.chemicals;
  if (/agro.?chemical|pesticide|insecticide|crop protection/.test(t)) return SECTOR_LINKS['agro-chemicals'];
  if (/auto parts|motor vehicles|trucks|farm machinery|automotive|auto components/.test(t)) return SECTOR_LINKS.auto;
  if (/airlines|air freight|courier|trucking|marine shipping|shipping|freight & logistics/.test(t)) {
    return [COMMODITY_LINKS.brent('Fuel and freight are material operating costs linked to crude oil.')];
  }
  if (/packaging|containers|plastics|polymers|resins/.test(t)) {
    return [COMMODITY_LINKS.brent('Resins, plastics and packaging films are crude-linked inputs.')];
  }
  if (/\bsugar\b/.test(t)) return [COMMODITY_LINKS.sugar('Sugar realisations and cane costs are linked to the sugar cycle.')];
  return [];
}

/**
 * Derive commodity links with provenance for the weekly all-stock artifact.
 * Explicit symbol and curated sector rules win. Text fallback is blocked for
 * financials, software, telecom, media and pharma/health. Filing evidence is
 * used only for direct raw-material inputs with material raw-material cost;
 * macro risk factor labels never create a link on their own.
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
  const excluded = isExcludedSector(`${input.sectorSlug ?? ''} ${input.sectorText ?? ''}`);
  const sectorText = input.sectorText ?? '';
  const slugConfirmed =
    Boolean(input.sectorSlug && SECTOR_LINKS[input.sectorSlug]) &&
    (!sectorText.trim() || (SLUG_CONFIRM[input.sectorSlug as string]?.test(sectorText.toLowerCase()) ?? true));
  if (Object.prototype.hasOwnProperty.call(SYMBOL_LINKS, key)) {
    links = tagged(SYMBOL_LINKS[key], 'symbol', 'high');
  } else if (excluded) {
    links = [];
  } else if (input.sectorSlug && SECTOR_LINKS[input.sectorSlug] && slugConfirmed) {
    links = tagged(SECTOR_LINKS[input.sectorSlug], 'sector-slug', 'high');
  } else {
    const textLinks = linksFromText(sectorText);
    if (textLinks.length) links = tagged(textLinks, 'sector-text', 'medium');
  }
  // Supplier names and macro factor labels are not reliable evidence that a
  // commodity is a material cost driver, so filing evidence alone no longer
  // creates a link. See the Laurus Labs / Brent crude false positive.
  return links;
}

export function commodityLinksForStock(
  symbol: string,
  sectorSlug?: string | null,
  sectorText?: string | null,
): CommodityLink[] {
  return deriveCommodityLinks({ symbol, sectorSlug, sectorText }).map(({ basis: _basis, confidence: _confidence, evidence: _evidence, ...item }) => item);
}
