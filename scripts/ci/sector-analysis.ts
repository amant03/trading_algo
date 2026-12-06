// Sector rotation analysis — our own reverse-engineered version of the
// "where is capital moving" dashboard.
//
// Method (all from daily closes, no paid feed):
//   1. Group the covered NSE universe into sector baskets (industry + name
//      rules below; one stock belongs to one basket).
//   2. Build an equal-weight total-return index per basket from constituent
//      daily returns.
//   3. Relative strength = blended excess return vs NIFTY 50 over 1M/3M/6M/1Y,
//      percentile-ranked across baskets onto a -100..100 scale.
//   4. Momentum = 21-session change in that relative-strength blend,
//      percentile-ranked onto the same scale.
//   5. Rotation = 0.6 × RS + 0.4 × momentum. Quadrants are the signs:
//        leading    RS > 0, momentum > 0   (strong and still rising)
//        improving  RS < 0, momentum > 0   (weak but gaining)
//        weakening  RS > 0, momentum < 0   (strong but rolling over)
//        lagging    RS < 0, momentum < 0   (weak and falling further)
//   6. Edge test: replay the sign rules over the stored history and measure
//      forward 5-session returns by quadrant, plus a leading+improving
//      rotation overlay vs NIFTY. That is the evidence the Bot Brain uses.
//
// Writes: frontend/public/sector-analysis.json
// Run: npx tsx scripts/ci/sector-analysis.ts

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = join(PUB, 'sector-analysis.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const YAHOO = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
const SLEEP = (ms: number) => new Promise((r) => setTimeout(r, ms));
const round = (n: number, d = 2): number => Math.round(n * 10 ** d) / 10 ** d;

interface AnalysisStock {
  symbol: string;
  name?: string;
  sector?: string;
  industry?: string;
  marketCap?: number | string | null;
  price?: number;
}

interface UniverseStock {
  symbol: string;
  exchange?: string;
  cap?: string;
}

interface TechRow {
  symbol: string;
  techScore?: number;
  rating?: string;
  changePct?: number;
  points?: { label: string; value: string }[];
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
  { slug: 'financial-services', name: 'Financial Services', priority: 6, match: /credit services|asset management|capital markets|stockbroking|mortgage finance|financial institution|investment company|financial conglomerate|holding company|financial data & stock exchange|finance & investments|fintech/ },
  { slug: 'it', name: 'IT', priority: 7, match: /information technology services|computers - software & consulting|software products|software - application|it enabled|bpo|kpo/ },
  { slug: 'pharma', name: 'Pharma', priority: 8, match: /drug manufacturers|pharmaceuticals|pharmaceutical/ },
  { slug: 'hospitals', name: 'Hospitals', priority: 9, match: /medical care facilities|\bhospital\b/ },
  { slug: 'healthcare-services', name: 'Healthcare Services', priority: 10, match: /diagnostics & research|health information services|medical equipment|medical instruments|medical devices/ },
  { slug: 'jewellery', name: 'Jewellery', priority: 11, match: /jewel/, symbols: ['TITAN', 'KALYANKJIL', 'LALITHAA', 'THANGAMAYL', 'PCJEWELLER', 'BLUESTONE', 'PNGJL', 'TBZ', 'DPABHUSHAN', 'SENCO'] },
  { slug: 'fmcg', name: 'FMCG', priority: 12, match: /packaged foods|household & personal products|tobacco|breweries & distilleries|edible oil|other beverages|beverages - wineries|consumer defensive|food products/ },
  { slug: 'consumer-durables', name: 'Consumer Durables', priority: 13, match: /furnishings, fixtures & appliances|household appliances|consumer electronics|appliances|furniture/ },
  { slug: 'retail', name: 'Retail', priority: 14, match: /speciality retail|diversified retail|e-retail|e-commerce|internet retail|department stores|apparel retail/ },
  { slug: 'new-age-internet', name: 'New Age Internet', priority: 15, match: /internet content & information|software - infrastructure|internet retail/, symbols: ['ETERNAL', 'MEESHO', 'NYKAA', 'SWIGGY', 'PAYTM', 'NAUKRI', 'INDIAMART', 'POLICYBZR', 'ZOMATO', 'JUSTDIAL', 'IXIGO'] },
  { slug: 'hotels', name: 'Hotels', priority: 16, match: /lodging|resorts|hospitality/ },
  { slug: 'tyres', name: 'Tyres', priority: 17, match: /tyre|tire/, symbols: ['MRF', 'BALKRISIND', 'APOLLOTYRE', 'JKTYRE', 'CEAT', 'GOODYEAR', 'TVSSRICHAK', 'RUBYMILLS'] },
  { slug: 'auto', name: 'Auto', priority: 18, match: /auto manufacturers|passenger cars|2\/3 wheelers|commercial vehicles|automobiles/ },
  { slug: 'auto-ancillary', name: 'Auto Ancillary', priority: 19, match: /auto parts|auto components|auto ancillary/ },
  { slug: 'defence', name: 'Defence', priority: 20, match: /aerospace & defense|ship building|defense|defence/ },
  { slug: 'railways', name: 'Railways', priority: 21, match: /railroads|railway|railroad/, symbols: ['RVNL', 'IRFC', 'IRCON', 'TITAGARH', 'JWL', 'TEXRAIL', 'RAILTEL', 'CONCOR', 'IRCTC', 'RITES', 'NBCC'] },
  { slug: 'ems', name: 'EMS', priority: 22, match: /electronic components|electronic equipment|printed circuit|contract electronics/, symbols: ['DIXON', 'SYRMA', 'KAYNES', 'PGEL', 'AMBER', 'CGPOWER', 'HONAUT', 'VOLTAS'] },
  { slug: 'cables-wires', name: 'Cables & Wires', priority: 23, match: /cables - electricals|cables & wires|wires & cables/, symbols: ['POLYCAB', 'KEI', 'FINOLEXIND', 'RRKABEL', 'LASERPOWER', 'DYCL', 'PARACABLES', 'AVANTEL'] },
  { slug: 'capital-goods', name: 'Capital Goods', priority: 24, match: /specialty industrial machinery|heavy electrical equipment|engineering & construction|compressors, pumps|electrical equipment & parts|industrial machinery|building products & equipment|metal fabrication/ },
  { slug: 'renewables', name: 'Renewables', priority: 25, match: /solar|utilities - renewable|renewable energy|green energy|wind energy/ },
  { slug: 'power', name: 'Power', priority: 26, match: /integrated power utilities|independent power producers|utilities - regulated electric|power distribution|power generation/ },
  { slug: 'gas-distribution', name: 'Gas Distribution', priority: 27, match: /utilities - regulated gas|gas distribution|gas transmission/ },
  { slug: 'oil-gas', name: 'Oil & Gas', priority: 28, match: /oil & gas refining|oil & gas integrated|oil & gas exploration|oil & gas production|refineries & marketing|thermal coal|consumable fuels/ },
  { slug: 'metals', name: 'Metals', priority: 29, match: /steel|iron & steel|aluminum|aluminium|zinc|copper|diversified metals|metal fabrication|minerals & mining/ },
  { slug: 'cement', name: 'Cement', priority: 30, match: /cement|building materials/ },
  { slug: 'paints', name: 'Paints', priority: 31, match: /paints?|coating/, symbols: ['ASIANPAINT', 'BERGEPAINT', 'KANSAINER', 'INDIGOPNTS', 'SIRCA', 'AKZONOBEL'] },
  { slug: 'agro-chemicals', name: 'Agro Chemicals', priority: 32, match: /agricultural inputs|agro chemical|fertiliz|pesticide/ },
  { slug: 'chemicals', name: 'Chemicals', priority: 33, match: /specialty chemicals|chemicals|petrochemical/ },
  { slug: 'textiles', name: 'Textiles', priority: 34, match: /textile manufacturing|apparel manufacturing|textile|garment|fabric/ },
  { slug: 'real-estate', name: 'Real Estate', priority: 35, match: /real estate - development|real estate - diversified|realty|residential, commercial projects/ },
  { slug: 'telecom', name: 'Telecom', priority: 36, match: /telecom services|communication equipment|telecommunications/ },
  { slug: 'media', name: 'Media', priority: 37, match: /media|broadcast|entertainment|multiplex|publishing/, symbols: ['PVRINOX', 'SUNTV', 'NAZARA', 'SAREGAMA', 'AMAGI', 'PFOCUS', 'ZEEL', 'NETWORK18', 'TV18BRDCST', 'HATHWAY'] },
  { slug: 'logistics', name: 'Logistics', priority: 38, match: /integrated freight & logistics|marine shipping|airline|airports & air services|logistics|shipping|courier|freight|transport infrastructure/ },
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

function loadJson<T>(name: string): T | null {
  try {
    return JSON.parse(readFileSync(join(PUB, name), 'utf8')) as T;
  } catch {
    return null;
  }
}

interface ChartSeries {
  ts: number[];
  close: number[];
}

async function yahooSpark(symbols: string[], range: string): Promise<Map<string, ChartSeries>> {
  const out = new Map<string, ChartSeries>();
  const BATCH = 18;
  for (let i = 0; i < symbols.length; i += BATCH) {
    const batch = symbols.slice(i, i + BATCH);
    const qs =
      '/v8/finance/spark?symbols=' +
      encodeURIComponent(batch.join(',')) +
      `&range=${range}&interval=1d&includePrePost=false`;
    for (const host of YAHOO) {
      try {
        const res = await fetch(host + qs, {
          headers: { 'User-Agent': UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) {
          if (res.status === 429) await SLEEP(2500);
          continue;
        }
        const body = (await res.json()) as Record<
          string,
          { timestamp?: number[]; close?: Array<number | null> }
        >;
        for (const [sym, series] of Object.entries(body ?? {})) {
          const ts = Array.isArray(series?.timestamp) ? series.timestamp : [];
          const close = Array.isArray(series?.close) ? series.close : [];
          const rows: { ts: number; c: number }[] = [];
          for (let j = 0; j < Math.min(ts.length, close.length); j++) {
            const c = close[j];
            if (typeof c === 'number' && c > 0 && Number.isFinite(c)) rows.push({ ts: ts[j], c });
          }
          if (rows.length > 20) {
            out.set(sym.toUpperCase(), {
              ts: rows.map((r) => r.ts),
              close: rows.map((r) => r.c),
            });
          }
        }
        break;
      } catch {
        // try the other host
      }
    }
    if ((i / BATCH) % 4 === 0) console.log(`sector-analysis: yahoo ${Math.min(i + BATCH, symbols.length)}/${symbols.length}`);
    await SLEEP(300);
  }
  return out;
}

function pctChange(series: number[], lookback: number): number | null {
  if (series.length <= lookback) return null;
  const a = series[series.length - 1 - lookback];
  const b = series[series.length - 1];
  if (!(a > 0) || !(b > 0)) return null;
  return ((b / a) - 1) * 100;
}

/** Use the longest window available instead of returning null for 1Y when
 *  the feed carries ~247 sessions rather than a full 252. */
function pctChangeClamped(series: number[], lookback: number): number | null {
  const n = Math.min(lookback, Math.max(0, series.length - 1));
  return n > 0 ? pctChange(series, n) : null;
}

function percentileScores(values: number[]): number[] {
  const n = values.length;
  if (!n) return [];
  const order = values
    .map((v, i) => ({ v, i }))
    .sort((a, b) => a.v - b.v);
  const scores = new Array<number>(n);
  for (let rank = 0; rank < n; rank++) {
    const p = n === 1 ? 0.5 : rank / (n - 1);
    scores[order[rank].i] = round((p - 0.5) * 200, 2);
  }
  return scores;
}

function rsi14(series: number[]): number | null {
  if (series.length < 16) return null;
  let gain = 0;
  let loss = 0;
  for (let i = series.length - 14; i < series.length; i++) {
    const d = series[i] - series[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  const avgGain = gain / 14;
  const avgLoss = loss / 14;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return round(100 - 100 / (1 + rs), 1);
}

function smaAt(series: number[], period: number, end = series.length): number | null {
  if (end < period) return null;
  let sum = 0;
  for (let i = end - period; i < end; i++) sum += series[i];
  return sum / period;
}

function emaAt(series: number[], period: number): number | null {
  if (series.length < period) return null;
  const k = 2 / (period + 1);
  let ema = series.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < series.length; i++) ema = series[i] * k + ema * (1 - k);
  return ema;
}

function percentile100(values: number[]): number[] {
  const n = values.length;
  if (!n) return [];
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<number>(n);
  for (let rank = 0; rank < n; rank++) out[order[rank].i] = n === 1 ? 50 : (rank / (n - 1)) * 100;
  return out;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

function maxDrawdown(equity: number[]): number {
  let peak = -Infinity;
  let dd = 0;
  for (const v of equity) {
    peak = Math.max(peak, v);
    if (peak > 0) dd = Math.min(dd, (v / peak - 1) * 100);
  }
  return round(dd, 2);
}

interface BasketMember {
  symbol: string;
  name: string;
  marketCap: number;
}

interface Basket {
  slug: string;
  name: string;
  members: BasketMember[];
}

function buildBaskets(analysis: AnalysisStock[], nse: Set<string>): Basket[] {
  const assigned = new Map<string, string>(); // symbol -> slug
  const baskets = BASKETS.map((b) => ({ slug: b.slug, name: b.name, members: [] as BasketMember[] }));

  const sorted = [...analysis]
    .filter((s) => s?.symbol && nse.has(s.symbol.toUpperCase()))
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
      const basket = baskets.find((b) => b.slug === def.slug)!;
      basket.members.push({
        symbol,
        name: String(s.name ?? symbol),
        marketCap: Number(s.marketCap ?? 0) || 0,
      });
      break;
    }
  }

  return baskets
    .filter((b) => b.members.length >= 3)
    .map((b) => ({ ...b, members: b.members.slice(0, 8) }));
}

interface MemberDetail {
  symbol: string;
  name: string;
  price: number;
  marketCap: number;
  weightPct: number;
  dayReturn: number | null;
  weeklyReturn: number | null;
  monthlyReturn: number | null;
  threeMonthReturn: number | null;
  yearReturn: number | null;
  rsi: number | null;
  adx: number | null;
  techScore: number;
  rating: string | null;
  score: number;
  rsScore: number;
  momentumPct: number | null;
  high52: number | null;
  fromHigh: number | null;
  ema20: boolean;
  ema50: boolean;
  ema200: boolean;
  trend: 'Strong uptrend' | 'Uptrend' | 'Sideways' | 'Downtrend';
  spark: number[];
  scoreSource: 'tradingview' | 'model';
}

interface SectorRow {
  slug: string;
  name: string;
  rsScore: number;
  momentumScore: number;
  rotationScore: number;
  quadrant: 'leading' | 'improving' | 'weakening' | 'lagging';
  weeklyReturn: number | null;
  monthlyReturn: number | null;
  threeMonthReturn: number | null;
  yearReturn: number | null;
  rsi: number | null;
  avgRsi: number | null;
  avgAdx: number | null;
  breadth: number;
  breadth200: number;
  positive1M: number;
  median1M: number | null;
  members: number;
  topStock: { symbol: string; name: string; return: number | null } | null;
  bestStock: { symbol: string; name: string; return: number | null } | null;
  worstStock: { symbol: string; name: string; return: number | null } | null;
  largest: { symbol: string; name: string; marketCap: number }[];
  spark: number[];
}

interface SnapshotSector {
  rs: number;
  mom: number;
  rot: number;
  q: string;
}

async function main(): Promise<void> {
  const analysis = loadJson<{ stocks?: Record<string, AnalysisStock> }>('analysis.json');
  const universe = loadJson<{ stocks?: UniverseStock[] }>('universe.json');
  const tech = loadJson<{ rows?: TechRow[] }>('tech-screen.json');
  if (!analysis?.stocks) throw new Error('analysis.json not found — run the fundamentals artifacts first');
  const techBySymbol = new Map((tech?.rows ?? []).map((r) => [r.symbol.toUpperCase(), r]));
  const pointNumber = (row: TechRow | undefined, label: string): number | null => {
    const point = row?.points?.find((p) => p.label.startsWith(label));
    const hit = point?.value?.match(/-?\d+(?:\.\d+)?/);
    return hit ? Number(hit[0]) : null;
  };
  const nse = new Set(
    (universe?.stocks ?? [])
      .filter((s) => s.exchange === 'NSE' || s.exchange == null)
      .map((s) => s.symbol.toUpperCase()),
  );
  const stockRows = Object.values(analysis.stocks);
  const baskets = buildBaskets(stockRows, nse);
  console.log(`sector-analysis: ${baskets.length} baskets, ${baskets.reduce((a, b) => a + b.members.length, 0)} members`);

  const symbols = [...new Set(baskets.flatMap((b) => b.members.map((m) => `${m.symbol}.NS`)))];
  const series = await yahooSpark(['^NSEI', ...symbols], '1y');
  const nifty = series.get('^NSEI');
  if (!nifty || nifty.close.length < 40) throw new Error('NIFTY history unavailable from Yahoo');
  const dates = nifty.ts.map((ts) => new Date(ts * 1000).toISOString().slice(0, 10));

  // Align each constituent to the NIFTY calendar, forward-filling a missing
  // close (a holiday in one name must not create a fake -100% day).
  const aligned = new Map<string, number[]>();
  for (const sym of symbols) {
    const s = series.get(sym.toUpperCase());
    if (!s) continue;
    const byDate = new Map<string, number>();
    for (let i = 0; i < s.ts.length; i++) {
      byDate.set(new Date(s.ts[i] * 1000).toISOString().slice(0, 10), s.close[i]);
    }
    const out: number[] = [];
    let last = 0;
    for (const d of dates) {
      const c = byDate.get(d);
      if (c != null) last = c;
      out.push(last);
    }
    if (out.filter((v) => v > 0).length > 60) aligned.set(sym.toUpperCase(), out);
  }

  const niftyClose = nifty.close;
  const sectorIndex = new Map<string, number[]>();
  const sectorMemberSeries = new Map<string, { symbol: string; name: string; marketCap: number; close: number[] }[]>();
  for (const basket of baskets) {
    const members = basket.members
      .map((m) => ({ ...m, close: aligned.get(`${m.symbol}.NS`) }))
      .filter((m): m is BasketMember & { close: number[] } => !!m.close && m.close.length === dates.length);
    if (members.length < 3) continue;
    const idx: number[] = [];
    let level = 100;
    for (let t = 0; t < dates.length; t++) {
      if (t === 0) {
        idx.push(level);
        continue;
      }
      let sum = 0;
      let n = 0;
      for (const m of members) {
        const a = m.close[t - 1];
        const b = m.close[t];
        if (a > 0 && b > 0) {
          sum += b / a - 1;
          n += 1;
        }
      }
      if (n > 0) level *= 1 + sum / n;
      idx.push(level);
    }
    sectorIndex.set(basket.slug, idx);
    sectorMemberSeries.set(basket.slug, members);
  }

  const relBlend = (slug: string, endIdx: number): number | null => {
    const idx = sectorIndex.get(slug);
    if (!idx) return null;
    const windows: [number, number][] = [
      [21, 0.4],
      [63, 0.3],
      [126, 0.2],
      [252, 0.1],
    ];
    let score = 0;
    let weight = 0;
    for (const [w, wt] of windows) {
      if (endIdx < w) continue;
      const sNow = idx[endIdx];
      const sPrev = idx[endIdx - w];
      const nNow = niftyClose[endIdx];
      const nPrev = niftyClose[endIdx - w];
      if (!(sPrev > 0) || !(nPrev > 0)) continue;
      const sr = (sNow / sPrev - 1) * 100;
      const nr = (nNow / nPrev - 1) * 100;
      score += (sr - nr) * wt;
      weight += wt;
    }
    return weight > 0 ? score / weight : null;
  };

  const scoreAt = (endIdx: number): Map<string, { rs: number; mom: number; rot: number; q: string }> => {
    const slugs = [...sectorIndex.keys()].filter((s) => idxAvailable(s, endIdx));
    const rels = slugs.map((s) => ({ s, v: relBlend(s, endIdx) ?? 0 }));
    const rsScores = percentileScores(rels.map((r) => r.v));
    const momRaw = slugs.map((s) => {
      const now = relBlend(s, endIdx) ?? 0;
      const prev = endIdx >= 42 ? relBlend(s, endIdx - 21) ?? now : now;
      return now - prev;
    });
    const momScores = percentileScores(momRaw);
    const out = new Map<string, { rs: number; mom: number; rot: number; q: string }>();
    for (let i = 0; i < slugs.length; i++) {
      const rs = rsScores[i];
      const mom = momScores[i];
      const rot = round(0.6 * rs + 0.4 * mom, 2);
      const q = rs >= 0 && mom >= 0 ? 'leading' : rs < 0 && mom >= 0 ? 'improving' : rs >= 0 && mom < 0 ? 'weakening' : 'lagging';
      out.set(slugs[i], { rs, mom, rot, q });
    }
    return out;
  };

  const idxAvailable = (slug: string, endIdx: number): boolean => {
    const idx = sectorIndex.get(slug);
    if (!idx || endIdx >= idx.length) return false;
    return idx.slice(Math.max(0, endIdx - 252), endIdx + 1).filter((v) => v > 0).length > 30;
  };

  const last = dates.length - 1;
  const current = scoreAt(last);
  const rows: SectorRow[] = [];
  const memberDetailsBySlug: Record<string, MemberDetail[]> = {};

  const stockRel = (close: number[]): number | null => {
    const windows: [number, number][] = [
      [21, 0.4],
      [63, 0.3],
      [126, 0.2],
      [252, 0.1],
    ];
    let score = 0;
    let weight = 0;
    for (const [w, wt] of windows) {
      if (close.length <= w) continue;
      const a = close[close.length - 1 - w];
      const b = close[close.length - 1];
      const na = niftyClose[niftyClose.length - 1 - w];
      const nb = niftyClose[niftyClose.length - 1];
      if (!(a > 0) || !(b > 0) || !(na > 0) || !(nb > 0)) continue;
      score += (((b / a) - 1) * 100 - ((nb / na) - 1) * 100) * wt;
      weight += wt;
    }
    return weight > 0 ? score / weight : null;
  };

  for (const basket of baskets) {
    const idx = sectorIndex.get(basket.slug);
    const sc = current.get(basket.slug);
    if (!idx || !sc) continue;
    const members = sectorMemberSeries.get(basket.slug) ?? [];
    if (!members.length) continue;

    const raw = members.map((m) => {
      const close = m.close;
      const price = close[close.length - 1];
      const ema20 = emaAt(close, 20);
      const ema50 = emaAt(close, 50);
      const ema200 = emaAt(close, 200);
      const rsi = rsi14(close);
      const techRow = techBySymbol.get(m.symbol);
      const adx = pointNumber(techRow, 'ADX');
      const techFromFeed = Number(techRow?.techScore);
      const e20 = ema20 ?? price;
      const e50 = ema50 ?? price;
      const e200 = ema200 ?? price;
      const above20 = price > e20;
      const above50 = price > e50;
      const above200 = price > e200;
      const modelTech = clamp(
        50 +
          (above20 ? 12 : -12) +
          (e20 > e50 ? 12 : -12) +
          (e50 > e200 ? 10 : -10) +
          ((rsi ?? 50) - 50) * 0.35,
        0,
        100,
      );
      const techScore = Number.isFinite(techFromFeed) ? techFromFeed : modelTech;
      const trend: MemberDetail['trend'] =
        above20 && e20 > e50 && e50 > e200
          ? 'Strong uptrend'
          : above50 && e50 > e200
            ? 'Uptrend'
            : !above50 && !above200
              ? 'Downtrend'
              : 'Sideways';
      const high52 = close.length >= 20 ? Math.max(...close.slice(-252)) : null;
      return {
        symbol: m.symbol,
        name: m.name,
        price: round(price, 2),
        marketCap: Number(m.marketCap ?? 0) || 0,
        dayReturn: close.length > 1 ? round((price / close[close.length - 2] - 1) * 100, 2) : null,
        weeklyReturn: pctChange(close, 5) != null ? round(pctChange(close, 5)!, 2) : null,
        monthlyReturn: pctChange(close, 21) != null ? round(pctChange(close, 21)!, 2) : null,
        threeMonthReturn: pctChange(close, 63) != null ? round(pctChange(close, 63)!, 2) : null,
        yearReturn: pctChangeClamped(close, 252) != null ? round(pctChangeClamped(close, 252)!, 2) : null,
        rsi,
        adx,
        techScore: round(techScore, 1),
        rating: techRow?.rating ?? null,
        high52: high52 != null ? round(high52, 2) : null,
        fromHigh: high52 != null && high52 > 0 ? round((price / high52 - 1) * 100, 2) : null,
        ema20: above20,
        ema50: above50,
        ema200: above200,
        trend,
        spark: close.slice(-60).map((v) => round(v, 2)),
        rel: stockRel(close),
        scoreSource: Number.isFinite(techFromFeed) ? ('tradingview' as const) : ('model' as const),
      };
    });

    const relValues = raw.map((m) => m.rel ?? 0);
    const rsScores = percentileScores(relValues);
    const ret1m = percentile100(raw.map((m) => m.monthlyReturn ?? -100));
    const ret3m = percentile100(raw.map((m) => m.threeMonthReturn ?? -100));
    const details: MemberDetail[] = raw
      .map((m, i) => ({
        ...m,
        rsScore: rsScores[i],
        weightPct: round(100 / raw.length, 1),
        score: round(
          0.45 * m.techScore +
            0.3 * ret1m[i] +
            0.15 * ret3m[i] +
            0.1 * ((rsScores[i] + 100) / 2),
          1,
        ),
        momentumPct: m.monthlyReturn,
      }))
      .sort((a, b) => b.score - a.score);
    memberDetailsBySlug[basket.slug] = details;

    const monthly = details.map((m) => m.monthlyReturn).filter((v): v is number => v != null);
    const rsiValues = details.map((m) => m.rsi).filter((v): v is number => v != null);
    const adxValues = details.map((m) => m.adx).filter((v): v is number => v != null);
    const breadthN = details.filter((m) => m.ema50).length;
    const breadth200 = details.filter((m) => m.ema200).length;
    const positive1M = monthly.filter((v) => v > 0).length;
    const best = [...details].sort((a, b) => (b.monthlyReturn ?? -999) - (a.monthlyReturn ?? -999))[0] ?? null;
    const worst = [...details].sort((a, b) => (a.monthlyReturn ?? 999) - (b.monthlyReturn ?? 999))[0] ?? null;
    const largest = [...details].sort((a, b) => b.marketCap - a.marketCap).slice(0, 3).map((m) => ({
      symbol: m.symbol,
      name: m.name,
      marketCap: m.marketCap,
    }));
    const spark = idx.slice(-60).map((v) => round(v, 2));
    rows.push({
      slug: basket.slug,
      name: basket.name,
      rsScore: sc.rs,
      momentumScore: sc.mom,
      rotationScore: sc.rot,
      quadrant: sc.q as SectorRow['quadrant'],
      weeklyReturn: pctChange(idx, 5) != null ? round(pctChange(idx, 5)!, 2) : null,
      monthlyReturn: pctChange(idx, 21) != null ? round(pctChange(idx, 21)!, 2) : null,
      threeMonthReturn: pctChange(idx, 63) != null ? round(pctChange(idx, 63)!, 2) : null,
      yearReturn: pctChangeClamped(idx, 252) != null ? round(pctChangeClamped(idx, 252)!, 2) : null,
      rsi: rsi14(idx),
      avgRsi: rsiValues.length ? round(rsiValues.reduce((a, b) => a + b, 0) / rsiValues.length, 1) : null,
      avgAdx: adxValues.length ? round(adxValues.reduce((a, b) => a + b, 0) / adxValues.length, 1) : null,
      breadth: Math.round((breadthN / Math.max(details.length, 1)) * 100),
      breadth200: Math.round((breadth200 / Math.max(details.length, 1)) * 100),
      positive1M: Math.round((positive1M / Math.max(monthly.length, 1)) * 100),
      median1M: monthly.length ? round(median(monthly)!, 2) : null,
      members: details.length,
      topStock: best
        ? { symbol: best.symbol, name: best.name, return: best.monthlyReturn }
        : null,
      bestStock: best
        ? { symbol: best.symbol, name: best.name, return: best.monthlyReturn }
        : null,
      worstStock: worst
        ? { symbol: worst.symbol, name: worst.name, return: worst.monthlyReturn }
        : null,
      largest,
      spark,
    });
  }
  rows.sort((a, b) => b.rotationScore - a.rotationScore);

  // ---- history snapshots for the trail + bot gate -------------------------
  const historyDates: string[] = [];
  const snapshots: Record<string, Record<string, SnapshotSector>> = {};
  for (let t = Math.max(60, dates.length - 120); t < dates.length; t++) {
    const snap = scoreAt(t);
    if (!snap.size) continue;
    const d = dates[t];
    historyDates.push(d);
    snapshots[d] = Object.fromEntries(
      [...snap.entries()].map(([slug, v]) => [slug, { rs: v.rs, mom: v.mom, rot: v.rot, q: v.q }]),
    );
  }

  // ---- edge test: forward returns by quadrant ----------------------------
  // Sector rotation is a 1–3 month signal, not a 1-day one. Grade it on a
  // 21-session forward window and rebalance the overlay every 5 sessions —
  // the same cadence a swing book would actually trade.
  const HORIZON = 21;
  const ROTATION_HOLDS = 5;
  const byQ: Record<string, { n: number; sum: number; hit: number; excess: number }> = {
    leading: { n: 0, sum: 0, hit: 0, excess: 0 },
    improving: { n: 0, sum: 0, hit: 0, excess: 0 },
    weakening: { n: 0, sum: 0, hit: 0, excess: 0 },
    lagging: { n: 0, sum: 0, hit: 0, excess: 0 },
  };
  const transition: Record<string, { n: number; toLeading: number; positive: number }> = {
    leading: { n: 0, toLeading: 0, positive: 0 },
    improving: { n: 0, toLeading: 0, positive: 0 },
    weakening: { n: 0, toLeading: 0, positive: 0 },
    lagging: { n: 0, toLeading: 0, positive: 0 },
  };
  const overlayBlocks: number[] = [];
  const benchBlocks: number[] = [];
  let overlayWins = 0;
  let overlayDays = 0;
  let hotSectorCount = 0;
  for (let t = Math.max(60, dates.length - 200); t + HORIZON < dates.length; t++) {
    if (!idxAvailable('it', t)) continue;
    const snap = scoreAt(t);
    const benchFwd = (niftyClose[t + HORIZON] / niftyClose[t] - 1) * 100;
    const nextSnap = t + 10 < dates.length ? scoreAt(t + 10) : null;
    for (const [slug, s] of snap) {
      const idx = sectorIndex.get(slug)!;
      const fwd = (idx[t + HORIZON] / idx[t] - 1) * 100;
      const bucket = byQ[s.q];
      bucket.n += 1;
      bucket.sum += fwd;
      if (fwd > 0) bucket.hit += 1;
      bucket.excess += fwd - benchFwd;
      const tr = transition[s.q];
      tr.n += 1;
      if (fwd > 0) tr.positive += 1;
      if (nextSnap?.get(slug)?.q === 'leading') tr.toLeading += 1;
    }
    // HOLD leading + improving sectors for 5 sessions, then re-score.
    if ((t - Math.max(60, dates.length - 200)) % ROTATION_HOLDS === 0) {
      const hot = [...snap.entries()].filter(([, s]) => s.q === 'leading' || s.q === 'improving').map(([slug]) => slug);
      const end = Math.min(t + ROTATION_HOLDS, dates.length - 1);
      if (hot.length && end > t) {
        let sum = 0;
        for (const slug of hot) {
          const idx = sectorIndex.get(slug)!;
          sum += (idx[end] / idx[t] - 1) * 100;
        }
        const r = sum / hot.length;
        const b = (niftyClose[end] / niftyClose[t] - 1) * 100;
        overlayBlocks.push(r);
        benchBlocks.push(b);
        overlayDays += ROTATION_HOLDS;
        hotSectorCount += hot.length;
        if (r > b) overlayWins += 1;
      }
    }
  }
  const byQuadrant = Object.entries(byQ).map(([quadrant, b]) => ({
    quadrant,
    samples: b.n,
    avgForwardReturn: b.n ? round(b.sum / b.n, 2) : 0,
    hitRate: b.n ? round((b.hit / b.n) * 100, 1) : 0,
    avgExcess: b.n ? round(b.excess / b.n, 2) : 0,
  }));
  const transitions = Object.entries(transition).map(([quadrant, t]) => ({
    quadrant,
    samples: t.n,
    becameLeading: t.n ? round((t.toLeading / t.n) * 100, 1) : 0,
    positiveForward: t.n ? round((t.positive / t.n) * 100, 1) : 0,
  }));
  const compound = (rets: number[]): number => rets.reduce((a, r) => a * (1 + r / 100), 1) * 100 - 100;
  const equity = (rets: number[]): number[] => {
    const out: number[] = [];
    let v = 100;
    for (const r of rets) {
      v *= 1 + r / 100;
      out.push(v);
    }
    return out;
  };
  const overlay = {
    days: overlayDays,
    rebalance: `${ROTATION_HOLDS} sessions`,
    holdsLeadingAndImproving: true,
    blocks: overlayBlocks.length,
    avgSectorsHeld: overlayBlocks.length ? round(hotSectorCount / overlayBlocks.length, 1) : 0,
    totalReturn: round(compound(overlayBlocks), 2),
    benchmarkReturn: round(compound(benchBlocks), 2),
    excess: round(compound(overlayBlocks) - compound(benchBlocks), 2),
    winRate: overlayBlocks.length ? round((overlayWins / overlayBlocks.length) * 100, 1) : 0,
    maxDrawdown: maxDrawdown(equity(overlayBlocks)),
    benchmarkMaxDrawdown: maxDrawdown(equity(benchBlocks)),
  };

  // ---- what the bot's own ledger says, split by the regime of that day ----
  let brain: {
    trades: number;
    byQuadrant: { quadrant: string; trades: number; wins: number; winRate: number; avgRet: number; net: number }[];
    before: { trades: number; wins: number; winRate: number; net: number };
    after: { trades: number; wins: number; winRate: number; net: number };
    uplift: { net: number; winRatePts: number; losingTradesRemoved: number };
    verdict: string;
  } = {
    trades: 0,
    byQuadrant: [],
    before: { trades: 0, wins: 0, winRate: 0, net: 0 },
    after: { trades: 0, wins: 0, winRate: 0, net: 0 },
    uplift: { net: 0, winRatePts: 0, losingTradesRemoved: 0 },
    verdict: 'No stored paper ledger yet.',
  };
  try {
    const daily = loadJson<{ days?: Array<{ date: string; ledger?: Array<{ symbol: string; side: string; pnl: number; retPct?: number | null }> }> }>('paper/daily.json');
    const symbolSector = new Map<string, string>();
    for (const basket of baskets) for (const m of basket.members) symbolSector.set(m.symbol, basket.slug);
    const agg: Record<string, { trades: number; wins: number; sumRet: number; net: number }> = {};
    let coldLosses = 0;
    for (const day of daily?.days ?? []) {
      const snap = snapshots[day.date];
      if (!snap) continue;
      for (const t of day.ledger ?? []) {
        if (t.side !== 'SELL') continue;
        const slug = symbolSector.get(t.symbol.toUpperCase());
        const q = slug ? snap[slug]?.q : undefined;
        if (!q) continue;
        const a = agg[q] ?? { trades: 0, wins: 0, sumRet: 0, net: 0 };
        a.trades += 1;
        if (t.pnl >= 0) a.wins += 1;
        a.net = round(a.net + (t.pnl ?? 0), 2);
        if (t.retPct != null && Number.isFinite(t.retPct)) a.sumRet += t.retPct;
        agg[q] = a;
        if ((q === 'weakening' || q === 'lagging') && t.pnl < 0) coldLosses += 1;
      }
    }
    const order = ['leading', 'improving', 'weakening', 'lagging'];
    const by = order
      .filter((q) => agg[q])
      .map((q) => {
        const a = agg[q]!;
        return {
          quadrant: q,
          trades: a.trades,
          wins: a.wins,
          winRate: a.trades ? round((a.wins / a.trades) * 100, 1) : 0,
          avgRet: a.trades ? round(a.sumRet / a.trades, 2) : 0,
          net: a.net,
        };
      });
    const hot = by.filter((b) => b.quadrant === 'leading' || b.quadrant === 'improving');
    const cold = by.filter((b) => b.quadrant === 'weakening' || b.quadrant === 'lagging');
    const hotRet = hot.length ? hot.reduce((a, b) => a + b.avgRet * b.trades, 0) / Math.max(1, hot.reduce((a, b) => a + b.trades, 0)) : 0;
    const coldRet = cold.length ? cold.reduce((a, b) => a + b.avgRet * b.trades, 0) / Math.max(1, cold.reduce((a, b) => a + b.trades, 0)) : 0;
    const verdict =
      hot.length && cold.length
        ? hotRet - coldRet > 0
          ? `Trades in leading/improving sectors averaged ${hotRet >= 0 ? '+' : ''}${hotRet.toFixed(2)}%/trade vs ${coldRet >= 0 ? '+' : ''}${coldRet.toFixed(2)}% in weakening/lagging — the sector overlay would have helped.`
          : `Leading/improving trades averaged ${hotRet >= 0 ? '+' : ''}${hotRet.toFixed(2)}%/trade vs ${coldRet >= 0 ? '+' : ''}${coldRet.toFixed(2)}% elsewhere — in this sample the filter did not help.`
        : 'Not enough labelled paper trades yet to judge the overlay.';
    const total = by.reduce((a, b) => ({ trades: a.trades + b.trades, wins: a.wins + b.wins, net: round(a.net + b.net, 2) }), { trades: 0, wins: 0, net: 0 });
    const hotTot = hot.reduce((a, b) => ({ trades: a.trades + b.trades, wins: a.wins + b.wins, net: round(a.net + b.net, 2) }), { trades: 0, wins: 0, net: 0 });
    const beforeWr = total.trades ? round((total.wins / total.trades) * 100, 1) : 0;
    const afterWr = hotTot.trades ? round((hotTot.wins / hotTot.trades) * 100, 1) : 0;
    brain = {
      trades: total.trades,
      byQuadrant: by,
      before: { trades: total.trades, wins: total.wins, winRate: beforeWr, net: total.net },
      after: { trades: hotTot.trades, wins: hotTot.wins, winRate: afterWr, net: hotTot.net },
      uplift: {
        net: round(hotTot.net - total.net, 2),
        winRatePts: round(afterWr - beforeWr, 1),
        losingTradesRemoved: coldLosses,
      },
      verdict,
    };
  } catch {
    // ledger optional
  }

  const counts = {
    leading: rows.filter((r) => r.quadrant === 'leading').length,
    improving: rows.filter((r) => r.quadrant === 'improving').length,
    weakening: rows.filter((r) => r.quadrant === 'weakening').length,
    lagging: rows.filter((r) => r.quadrant === 'lagging').length,
  };
  const above50 = [...aligned.values()].filter((c) => {
    const sma = smaAt(c, 50);
    return sma != null && c[c.length - 1] > sma;
  }).length;
  const lastChange = ((niftyClose[last] / niftyClose[last - 1] - 1) * 100);
  const symbolSectors: Record<string, string> = {};
  for (const basket of baskets) for (const m of basket.members) symbolSectors[m.symbol] = basket.slug;

  // Normalised sector-vs-NIFTY series for the detail chart. Same 120-session
  // window as the rotation history so every panel tells one consistent story.
  const seriesStart = Math.max(60, dates.length - 120);
  const seriesDates = dates.slice(seriesStart);
  const normalise = (values: number[]): number[] => {
    const base = values[0] || 1;
    return values.map((v) => round((v / base) * 100, 2));
  };
  const sectorSeries = Object.fromEntries(
    [...sectorIndex.entries()].map(([slug, values]) => [slug, normalise(values.slice(seriesStart))]),
  );
  const benchmarkSeries = normalise(niftyClose.slice(seriesStart));

  const payload = {
    asOf: dates[last],
    generatedAt: new Date().toISOString(),
    source: 'Yahoo Finance daily closes (unauthenticated) · own sector baskets',
    method: {
      rs: 'Blended excess return vs NIFTY 50 over 1M (40%), 3M (30%), 6M (20%), 1Y (10%), percentile-ranked to -100..100.',
      momentum: '21-session change in the same relative-strength blend, percentile-ranked to -100..100.',
      rotation: '0.6 × RS + 0.4 × momentum. Quadrants are the signs of RS and momentum.',
      horizon: `${HORIZON} sessions for the edge test.`,
    },
    benchmark: {
      symbol: '^NSEI',
      name: 'NIFTY 50',
      price: round(niftyClose[last], 2),
      changePct: round(lastChange, 2),
      dates: seriesDates,
      close: niftyClose.slice(seriesStart).map((v) => round(v, 2)),
    },
    header: {
      marketBreadth: Math.round((above50 / Math.max(1, aligned.size)) * 100),
      sectors: rows.length,
      quadrants: counts,
      averageMomentum: round(rows.reduce((a, r) => a + r.momentumScore, 0) / Math.max(1, rows.length), 2),
      averageRotation: round(rows.reduce((a, r) => a + r.rotationScore, 0) / Math.max(1, rows.length), 2),
      strongestSector: rows[0]?.name ?? null,
      weakestSector: rows[rows.length - 1]?.name ?? null,
      lastUpdated: new Date().toISOString(),
    },
    sectors: rows,
    members: Object.fromEntries(
      baskets.map((b) => [b.slug, b.members.map((m) => ({ symbol: m.symbol, name: m.name }))]),
    ),
    memberDetails: memberDetailsBySlug,
    history: { dates: historyDates, snapshots },
    series: { dates: seriesDates, benchmark: benchmarkSeries, sectors: sectorSeries },
    symbolSectors,
    edge: { horizon: HORIZON, byQuadrant, transitions, overlay, brain },
  };

  mkdirSync(PUB, { recursive: true });
  writeFileSync(OUT, JSON.stringify(payload));
  console.log(
    `sector-analysis: ${rows.length} sectors · leaders=${rows
      .filter((r) => r.quadrant === 'leading')
      .slice(0, 4)
      .map((r) => r.name)
      .join(', ')} · edge overlay ${overlay.excess >= 0 ? '+' : ''}${overlay.excess}% vs NIFTY · -> ${OUT}`,
  );
  console.log(
    `sector-analysis: sector ${HORIZON}d forward by quadrant ` +
      byQuadrant.map((b) => `${b.quadrant}=${b.avgForwardReturn}%/${b.hitRate}%`).join(' '),
  );
}

main().catch((e) => {
  console.error('sector-analysis failed:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
