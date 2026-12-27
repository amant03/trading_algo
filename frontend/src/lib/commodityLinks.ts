export interface CommodityLink {
  id: string;
  name: string;
  ticker: string;
  role: 'cost' | 'revenue' | 'input';
  note: string;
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
  if (/regulated gas|gas distribution|city gas|lng|natural gas/.test(t)) {
    return [COMMODITY_LINKS.natgas(NATURAL_GAS_COST)];
  }
  if (/crude|refin|oil & gas|oil and gas|petroleum/.test(t)) return [COMMODITY_LINKS.brent(CRUDE_COST)];
  if (/tyre|tire|rubber/.test(t)) return SECTOR_LINKS.tyres;
  if (/paint|coating/.test(t)) return SECTOR_LINKS.paints;
  if (/jewell/.test(t)) return SECTOR_LINKS.jewellery;
  if (/textile|cotton|apparel/.test(t)) return SECTOR_LINKS.textiles;
  if (/cable|wire/.test(t)) return SECTOR_LINKS['cables-wires'];
  if (/cement/.test(t)) return SECTOR_LINKS.cement;
  if (/aluminium|aluminum|alumina/.test(t)) {
    return [COMMODITY_LINKS.aluminium('Aluminium and alumina prices drive realisations and input costs.')];
  }
  return [];
}

export function commodityLinksForStock(
  symbol: string,
  sectorSlug?: string | null,
  sectorText?: string | null,
): CommodityLink[] {
  const key = symbol.trim().toUpperCase();
  if (Object.prototype.hasOwnProperty.call(SYMBOL_LINKS, key)) return SYMBOL_LINKS[key];
  if (sectorSlug && SECTOR_LINKS[sectorSlug]) return SECTOR_LINKS[sectorSlug];
  return linksFromText(`${sectorSlug ?? ''} ${sectorText ?? ''}`);
}
