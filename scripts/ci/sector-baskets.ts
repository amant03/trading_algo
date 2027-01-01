/**
 * Sector basket taxonomy and constituent assignment shared by the sector
 * rotation analysis and the overall-score input audit.
 *
 * Every matched NSE stock is mapped in `symbolSectors` so the overall score's
 * sector-trend input covers the whole covered universe; the basket index
 * itself still uses the largest 8 constituents for a stable, liquid equal-weight
 * series.
 */

export interface AnalysisStock {
  symbol: string;
  name?: string;
  sector?: string | null;
  industry?: string | null;
  marketCap?: number | string | null;
  price?: number;
}

interface BasketDef {
  slug: string;
  name: string;
  /** Tested against "name industry sector" with &amp; decoded. */
  match: RegExp;
  /** Optional explicit symbol allow-list (still needs to pass nothing else). */
  symbols?: string[];
  /** Must not match these. */
  exclude?: RegExp;
  /** Priority: lower wins when a stock matches several baskets. */
  priority: number;
}

// The taxonomy mirrors the way Indian desks actually talk about the market:
// banks split by ownership, pharma split from hospitals/CDMO, the capex chain
// split into capital goods / defence / railways / EMS / cables, etc. It is
// deliberately finer than TradingView's generic 11 sectors because rotation
// happens inside those sectors, not just across them.
const BASKETS: BasketDef[] = [
  { slug: 'cdmo', name: 'CDMO', priority: 1, match: /\bcdmo\b|contract research|contract manufactur/, symbols: ['DIVISLAB', 'LAURUSLABS', 'SYNGENE', 'BIOCON', 'GLAND', 'NEULANDLAB', 'SOLARA', 'HIKAL', 'PIRAMALENT'] },
  { slug: 'psu-banks', name: 'PSU Banks', priority: 2, match: /public sector bank|nationalised bank/, symbols: ['SBIN', 'PNB', 'UNIONBANK', 'BANKBARODA', 'CANBK', 'INDIANB', 'BANKINDIA', 'MAHABANK', 'IOB', 'CENTRALBK', 'UCOBANK', 'PSB'] },
  { slug: 'private-banks', name: 'Private Banks', priority: 3, match: /banks? - regional|private bank|other bank/, exclude: /public sector bank/ },
  { slug: 'insurance', name: 'Insurance', priority: 4, match: /insurance|reinsurance/ },
  { slug: 'nbfc', name: 'NBFC', priority: 5, match: /non banking financial|\bnbfc\b/ },
  { slug: 'financial-services', name: 'Financial Services', priority: 6, match: /credit services|asset management|capital markets|stockbroking|mortgage finance|housing finance|financial institution|investment company|financial conglomerate|holding company|financial data & stock exchange|finance & investments|fintech|financial services|other financial services/ },
  { slug: 'it', name: 'IT', priority: 7, match: /information technology services|computers - software & consulting|software products|software - application|it enabled|bpo|kpo|computer hardware|computers hardware|electronics & computer distribution/ },
  { slug: 'pharma', name: 'Pharma', priority: 8, match: /drug manufacturers|pharmaceuticals|pharmaceutical|biotechnology/ },
  { slug: 'hospitals', name: 'Hospitals', priority: 9, match: /medical care facilities|\bhospital\b|healthcare service provider/ },
  { slug: 'healthcare-services', name: 'Healthcare Services', priority: 10, match: /diagnostics & research|health information services|medical equipment|medical instruments|medical devices|healthcare research|healthcare analytics|healthcare technology|healthcare plans/ },
  { slug: 'jewellery', name: 'Jewellery', priority: 11, match: /jewel|luxury goods/, symbols: ['TITAN', 'KALYANKJIL', 'LALITHAA', 'THANGAMAYL', 'PCJEWELLER', 'BLUESTONE', 'PNGJL', 'TBZ', 'DPABHUSHAN', 'SENCO'] },
  { slug: 'fmcg', name: 'FMCG', priority: 12, match: /packaged foods|household & personal products|tobacco|breweries & distilleries|edible oil|other beverages|beverages - wineries|consumer defensive|food products|dairy|sugar|confection|personal care/, symbols: ['JYOTHYLAB', 'DALMIASUG', 'TRIVENI', 'HONASA'] },
  { slug: 'consumer-durables', name: 'Consumer Durables', priority: 13, match: /furnishings, fixtures & appliances|household appliances|consumer electronics|appliances|furniture|houseware|sanitary ware|plywood|laminates|plastic products - consumer/ },
  { slug: 'retail', name: 'Retail', priority: 14, match: /speciality retail|specialty retail|diversified retail|e-retail|e-commerce|internet retail|department stores|apparel retail|restaurants?|leisure|footwear|home improvement retail|pharmacy retail|auto & truck dealerships|education & training|other consumer services|retailing|travel services|tour|wellness/ },
  { slug: 'new-age-internet', name: 'New Age Internet', priority: 15, match: /internet content & information|software - infrastructure|internet retail/, symbols: ['ETERNAL', 'MEESHO', 'NYKAA', 'SWIGGY', 'PAYTM', 'NAUKRI', 'INDIAMART', 'POLICYBZR', 'ZOMATO', 'JUSTDIAL', 'IXIGO'] },
  { slug: 'hotels', name: 'Hotels', priority: 16, match: /lodging|resorts|hospitality/ },
  { slug: 'tyres', name: 'Tyres', priority: 17, match: /tyre|tire/, symbols: ['MRF', 'BALKRISIND', 'APOLLOTYRE', 'JKTYRE', 'CEAT', 'GOODYEAR', 'TVSSRICHAK', 'RUBYMILLS'] },
  { slug: 'auto', name: 'Auto', priority: 18, match: /auto manufacturers|passenger cars|2\/3 wheelers|commercial vehicles|automobiles/ },
  { slug: 'auto-ancillary', name: 'Auto Ancillary', priority: 19, match: /auto parts|auto components|auto ancillary/ },
  { slug: 'defence', name: 'Defence', priority: 20, match: /aerospace & defense|ship building|defense|defence/ },
  { slug: 'railways', name: 'Railways', priority: 21, match: /railroads|railway|railroad/, symbols: ['RVNL', 'IRFC', 'IRCON', 'TITAGARH', 'JWL', 'TEXRAIL', 'RAILTEL', 'CONCOR', 'IRCTC', 'RITES', 'NBCC'] },
  { slug: 'ems', name: 'EMS', priority: 22, match: /electronic components|electronic equipment|printed circuit|contract electronics/, symbols: ['DIXON', 'SYRMA', 'KAYNES', 'PGEL', 'AMBER', 'CGPOWER', 'HONAUT', 'VOLTAS'] },
  { slug: 'cables-wires', name: 'Cables & Wires', priority: 23, match: /cables - electricals|cables & wires|wires & cables/, symbols: ['POLYCAB', 'KEI', 'FINOLEXIND', 'RRKABEL', 'LASERPOWER', 'DYCL', 'PARACABLES', 'AVANTEL'] },
  { slug: 'capital-goods', name: 'Capital Goods', priority: 24, match: /specialty industrial machinery|heavy electrical equipment|engineering & construction|compressors, pumps|electrical equipment & parts|industrial machinery|building products & equipment|metal fabrication|conglomerates?|industrial products|other industrial products|tools & accessories|farm & heavy construction machinery|construction vehicles|civil construction|infrastructure operations|specialty business services|diversified commercial services|consulting services|pollution & treatment controls|other electrical equipment|abrasives & bearings|electrodes|refractories|business equipment & supplies|industrial distribution|rental & leasing services|scientific & technical instruments|trading & distribut/ },
  { slug: 'renewables', name: 'Renewables', priority: 25, match: /solar|utilities - renewable|renewable energy|green energy|wind energy/ },
  { slug: 'power', name: 'Power', priority: 26, match: /integrated power utilities|independent power producers|utilities - regulated electric|power distribution|power generation|power trading/ },
  { slug: 'gas-distribution', name: 'Gas Distribution', priority: 27, match: /utilities - regulated gas|gas distribution|gas transmission/ },
  { slug: 'oil-gas', name: 'Oil & Gas', priority: 28, match: /oil & gas refining|oil & gas integrated|oil & gas exploration|oil & gas production|refineries & marketing|thermal coal|consumable fuels|oil & gas e&p|oil equipment|oil & gas equipment/ },
  { slug: 'metals', name: 'Metals', priority: 29, match: /steel|iron & steel|aluminum|aluminium|zinc|copper|diversified metals|metal fabrication|minerals & mining|industrial metals|precious metals|mining|coking coal|industrial minerals/ },
  { slug: 'cement', name: 'Cement', priority: 30, match: /cement|building materials|lumber|wood production/ },
  { slug: 'paints', name: 'Paints', priority: 31, match: /paints?|coating/, symbols: ['ASIANPAINT', 'JSWDULUX', 'BERGEPAINT', 'KANSAINER', 'INDIGOPNTS', 'SIRCA', 'AKZONOBEL'] },
  { slug: 'agro-chemicals', name: 'Agro Chemicals', priority: 32, match: /agricultural inputs|agro chemical|fertiliz|pesticide/ },
  { slug: 'chemicals', name: 'Chemicals', priority: 33, match: /specialty chemicals|chemicals|petrochemical|packaging|paper & paper products|plastic products/ },
  { slug: 'textiles', name: 'Textiles', priority: 34, match: /textile manufacturing|apparel manufacturing|textile|garment|fabric/ },
  { slug: 'real-estate', name: 'Real Estate', priority: 35, match: /real estate - development|real estate - diversified|real estate services|real estate|realty|residential, commercial projects/ },
  { slug: 'telecom', name: 'Telecom', priority: 36, match: /telecom services|telecom -|telecommunication|communication equipment/ },
  { slug: 'media', name: 'Media', priority: 37, match: /media|broadcast|entertainment|multiplex|publishing|advertising agencies/, symbols: ['PVRINOX', 'SUNTV', 'NAZARA', 'SAREGAMA', 'AMAGI', 'PFOCUS', 'ZEEL', 'NETWORK18', 'TV18BRDCST', 'HATHWAY'] },
  { slug: 'logistics', name: 'Logistics', priority: 38, match: /integrated freight & logistics|marine shipping|airline|airports & air services|logistics|shipping|courier|freight|transport infrastructure|port & port|port services/ },
  { slug: 'utilities', name: 'Utilities', priority: 39, match: /utilities - regulated water|utilities - independent|water utilities|other utilities/ },
];

const PRIORITY = [...BASKETS].sort((a, b) => a.priority - b.priority);

function decode(s: string): string {
  // One pass only. Chaining `&amp;` before the other entities would let
  // `&amp;#39;` decode twice (CodeQL js/double-escaping). A single regex
  // maps each known entity exactly once and stops.
  return String(s ?? '')
    .replace(/&(amp|#39|quot);/g, (_, entity: string) =>
      entity === 'amp' ? '&' : entity === '#39' ? "'" : '"',
    )
    .toLowerCase();
}

export interface BasketMember {
  symbol: string;
  name: string;
  marketCap: number;
}

export interface Basket {
  slug: string;
  name: string;
  members: BasketMember[];
}

export interface BasketResult {
  /** Top 8 members per surviving basket, used for the sector indices. */
  baskets: Basket[];
  /** Every matched NSE symbol mapped to its surviving basket (not only top 8). */
  symbolSectors: Record<string, string>;
}

export function buildBaskets(analysis: AnalysisStock[], nse: Set<string>): BasketResult {
  const assigned = new Map<string, string>(); // symbol -> slug
  const baskets = BASKETS.map((b) => ({ slug: b.slug, name: b.name, members: [] as BasketMember[] }));

  const sorted = [...analysis]
    .filter((s) => s?.symbol)
    .sort((a, b) => Number(b.marketCap ?? 0) - Number(a.marketCap ?? 0));

  for (const s of sorted) {
    const symbol = s.symbol.toUpperCase();
    if (assigned.has(symbol)) continue;
    const hay = decode(`${s.name ?? ''} ${s.industry ?? ''} ${s.sector ?? ''}`);
    for (const def of PRIORITY) {
      if (def.exclude && def.exclude.test(hay)) continue;
      const explicit = def.symbols?.includes(symbol) ?? false;
      if (!explicit && !def.match.test(hay)) continue;
      assigned.set(symbol, def.slug);
      if (!nse.has(symbol)) break;
      const basket = baskets.find((b) => b.slug === def.slug)!;
      basket.members.push({
        symbol,
        name: String(s.name ?? symbol),
        marketCap: Number(s.marketCap ?? 0) || 0,
      });
      break;
    }
  }

  const kept = baskets
    .filter((b) => b.members.length >= 3)
    .map((b) => ({ ...b, members: b.members.slice(0, 8) }));
  const keptSlugs = new Set(kept.map((b) => b.slug));
  const symbolSectors: Record<string, string> = {};
  for (const [symbol, slug] of assigned) {
    if (keptSlugs.has(slug)) symbolSectors[symbol] = slug;
  }
  return { baskets: kept, symbolSectors };
}
