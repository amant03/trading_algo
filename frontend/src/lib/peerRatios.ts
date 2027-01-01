// Extra peer-comparison ratios the Screener table does not ship for anonymous
// visitors. Values come from the stock analysis we already store. A typed
// ratio is added only when it maps to one of these — never invented.

import type { StockAnalysis } from '../types';
import type { PeerColumn } from './peerTable';
import { analysisForView, resolveBasisForAnalysis } from './consolidation';

export type RatioFormat = 'inr' | 'cr' | 'x' | 'pct' | 'num';

/** Authoritative holdings from the Screener shareholding pattern
 *  (shareholding.json), keyed by the ratio ids that consume them. */
export interface HoldingOverride {
  promoter?: number | null;
  fii?: number | null;
}

export interface RatioDef {
  id: string;
  label: string;
  unit: string | null;
  hint: string;
  /** Normalised phrases that should select this ratio. */
  aliases: string[];
  format: RatioFormat;
  read: (a: StockAnalysis, holdings?: HoldingOverride) => number | null;
}

export function normRatio(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[%/]+/g, ' ')
    .replace(/[^a-z0-9.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pick(...vals: (number | null | undefined)[]): number | null {
  for (const v of vals) if (v != null && Number.isFinite(v)) return v;
  return null;
}

function selectedView(a: StockAnalysis) {
  const f = a.financials;
  if (!f) return null;
  const selected = resolveBasisForAnalysis(a).selected;
  return f.views[selected] ?? f.views[f.defaultView] ?? null;
}

function scoped(a: StockAnalysis): StockAnalysis {
  const selected = resolveBasisForAnalysis(a).selected;
  return analysisForView(a, selected) ?? a;
}

function derived(a: StockAnalysis) {
  return selectedView(a)?.derived ?? null;
}

function snap(a: StockAnalysis) {
  return selectedView(a)?.snapshot ?? null;
}

/** Latest free-cash-flow figure, in rupees. Screener prints the cash-flow table
 *  in crores — the unit comes from the parsed row (`RatioUnit`), never from the
 *  value's magnitude; an unknown unit refuses to convert instead of guessing
 *  1e7× (C15). */
function freeCashFlowRs(a: StockAnalysis): number | null {
  const cf = selectedView(a)?.cf ?? null;
  const row = cf?.rows.find((r) => /free cash flow/i.test(r.label));
  if (!row) return null;
  for (let i = row.values.length - 1; i >= 0; i -= 1) {
    const v = row.values[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (row.unit === 'cr') return v * 1e7; // ₹ crore → rupees
    if (row.unit === 'rs') return v; // already rupees
    return null; // unit unknown — refuse to convert rather than guess
  }
  return null;
}

export const RATIO_DEFS: RatioDef[] = [
  {
    id: 'cmp',
    label: 'CMP',
    unit: 'Rs.',
    hint: 'Current price',
    aliases: ['cmp', 'current price', 'price', 'ltp'],
    format: 'inr',
    read: (a) => pick(snap(a)?.price, a.price),
  },
  {
    id: 'pe',
    label: 'P/E',
    unit: null,
    hint: 'Price to earning',
    aliases: ['p e', 'pe', 'price to earning', 'price to earnings', 'stock p e'],
    format: 'x',
    read: (a) => pick(scoped(a).metrics.pe, snap(a)?.pe),
  },
  {
    id: 'peg',
    label: 'PEG',
    unit: null,
    hint: 'P/E divided by earnings growth',
    aliases: ['peg', 'peg ratio'],
    format: 'x',
    read: (a) => pick(scoped(a).metrics.peg, derived(a)?.peg),
  },
  {
    id: 'pb',
    label: 'CMP / BV',
    unit: null,
    hint: 'Price to book',
    aliases: ['cmp bv', 'p b', 'pb', 'price to book', 'price to book value', 'cmp book'],
    format: 'x',
    read: (a) => pick(scoped(a).metrics.pb, snap(a)?.pb),
  },
  {
    id: 'mcap',
    label: 'Mar Cap',
    unit: 'Rs.Cr.',
    hint: 'Market capitalization',
    aliases: ['mar cap', 'market cap', 'mcap', 'market capitalization'],
    format: 'cr',
    // read() contract: always RUPEES. The Screener strip prints crores —
    // normalize here so formatRatio('cr') can convert without guessing units.
    read: (a) => {
      const direct = a.marketCap;
      if (direct != null && Number.isFinite(direct)) return direct;
      const sm = snap(a)?.marketCap;
      return sm != null && Number.isFinite(sm) ? sm * 1e7 : null;
    },
  },
  {
    id: 'roe',
    label: 'ROE',
    unit: null,
    hint: 'Return on equity',
    aliases: ['roe', 'return on equity'],
    format: 'pct',
    read: (a) => pick(scoped(a).metrics.roe, derived(a)?.roe, snap(a)?.roe),
  },
  {
    id: 'roce',
    label: 'ROCE',
    unit: null,
    hint: 'Return on capital employed',
    aliases: ['roce', 'return on capital employed'],
    format: 'pct',
    read: (a) => pick(scoped(a).metrics.roce, derived(a)?.roce, snap(a)?.roce),
  },
  {
    id: 'roa',
    label: 'ROA',
    unit: null,
    hint: 'Return on assets',
    aliases: ['roa', 'roa 12m', 'return on assets'],
    format: 'pct',
    read: (a) => pick(scoped(a).metrics.roa, derived(a)?.roa),
  },
  {
    id: 'eps',
    label: 'EPS',
    unit: 'Rs.',
    hint: 'Earnings per share',
    aliases: ['eps', 'eps 12m', 'earnings per share'],
    format: 'num',
    read: (a) => pick(scoped(a).metrics.eps, derived(a)?.eps),
  },
  {
    id: 'div',
    label: 'Div Yld',
    unit: null,
    hint: 'Dividend yield',
    aliases: ['div yld', 'dividend yield', 'div yield', 'dividend'],
    format: 'pct',
    read: (a) => pick(scoped(a).metrics.dividendYield, snap(a)?.dividendYield),
  },
  {
    id: 'de',
    label: 'Debt / Eq',
    unit: null,
    hint: 'Debt to equity',
    aliases: ['debt eq', 'debt to equity', 'd e', 'de ratio'],
    format: 'x',
    read: (a) => pick(scoped(a).metrics.debtToEquity, derived(a)?.debtToEquity),
  },
  {
    id: 'sales',
    label: 'Sales growth',
    unit: null,
    hint: 'Revenue growth',
    aliases: ['sales growth', 'revenue growth', 'sales var'],
    format: 'pct',
    read: (a) => pick(scoped(a).metrics.revenueGrowth, derived(a)?.revenueGrowth),
  },
  {
    id: 'profit',
    label: 'Profit growth',
    unit: null,
    hint: 'Earnings growth',
    aliases: ['profit growth', 'earnings growth', 'profit var', 'pat growth'],
    format: 'pct',
    read: (a) => pick(scoped(a).metrics.earningsGrowth, derived(a)?.earningsGrowth, scoped(a).metrics.growth),
  },
  {
    id: 'fcf',
    label: 'CMP / FCF',
    unit: null,
    hint: 'Market cap divided by latest free cash flow',
    aliases: ['cmp fcf', 'price to fcf', 'price to free cash flow', 'mcap fcf'],
    format: 'x',
    read: (a) => {
      const fcf = freeCashFlowRs(a);
      const mcap = pick(a.marketCap, snap(a)?.marketCap);
      if (fcf == null || mcap == null || fcf === 0) return null;
      return mcap / fcf;
    },
  },
  {
    id: 'npm',
    label: 'Net margin',
    unit: null,
    hint: 'Net profit margin',
    aliases: ['net margin', 'npm', 'pat margin', 'net profit margin'],
    format: 'pct',
    read: (a) => pick(scoped(a).metrics.netMargin, derived(a)?.netMargin),
  },
  {
    id: 'opm',
    label: 'OPM',
    unit: null,
    hint: 'Operating margin',
    aliases: ['opm', 'operating margin', 'operating profit margin'],
    format: 'pct',
    read: (a) => pick(scoped(a).metrics.operatingMargin, derived(a)?.operatingMargin),
  },
  {
    id: 'current',
    label: 'Current ratio',
    unit: null,
    hint: 'Current assets to current liabilities',
    aliases: ['current ratio'],
    format: 'x',
    read: (a) => pick(scoped(a).metrics.currentRatio, derived(a)?.currentRatio),
  },
  {
    id: 'quick',
    label: 'Quick ratio',
    unit: null,
    hint: 'Quick ratio',
    aliases: ['quick ratio'],
    format: 'x',
    read: (a) => pick(scoped(a).metrics.quickRatio, derived(a)?.quickRatio),
  },
  {
    id: 'book',
    label: 'Book value',
    unit: 'Rs.',
    hint: 'Book value per share',
    aliases: ['book value', 'bv', 'book value per share'],
    format: 'num',
    read: (a) => pick(scoped(a).metrics.bookValue, snap(a)?.bookValue),
  },
  {
    id: 'promoter',
    label: 'Promoter holding',
    unit: null,
    hint: 'Promoter shareholding',
    aliases: ['promoter holding', 'promoter', 'promoters'],
    format: 'pct',
    // The shareholding pattern (Screener) wins over the quote-feed insiders
    // proxy, which is 0/missing for names like Lupin (pattern: 46.84%).
    // A zero from either source is "not reported", never a fabricated 0% —
    // same convention as buildEntry and the FII row below.
    read: (a, holdings) => {
      const v = pick(holdings?.promoter, scoped(a).metrics.promoterHolding);
      return v != null && v > 0 ? v : null;
    },
  },
  {
    id: 'fii',
    label: 'FII holding',
    unit: null,
    hint: 'Foreign institutional holding. A zero from the quote feed is omitted, and the change in holding is not available.',
    aliases: ['fii holding', 'fii', 'fii hold', 'foreign institutional'],
    format: 'pct',
    read: (a, holdings) => {
      const v = pick(holdings?.fii, scoped(a).metrics.fiiHolding);
      return v != null && v > 0 ? v : null;
    },
  },
  {
    id: 'interest',
    label: 'Interest cover',
    unit: null,
    hint: 'Interest coverage',
    aliases: ['interest cover', 'interest coverage'],
    format: 'x',
    read: (a) => pick(derived(a)?.interestCoverage),
  },
  {
    id: 'beta',
    label: 'Beta',
    unit: null,
    hint: 'Beta',
    aliases: ['beta'],
    format: 'x',
    read: (a) => pick(scoped(a).metrics.beta),
  },
  {
    id: 'ps',
    label: 'P/S',
    unit: null,
    hint: 'Price to sales',
    aliases: ['p s', 'ps', 'price to sales'],
    format: 'x',
    read: (a) => pick(scoped(a).metrics.ps),
  },
];

const BY_ID = new Map(RATIO_DEFS.map((d) => [d.id, d]));
const BY_ALIAS = new Map<string, RatioDef>();
for (const def of RATIO_DEFS) {
  for (const alias of def.aliases) BY_ALIAS.set(normRatio(alias), def);
  BY_ALIAS.set(normRatio(def.label), def);
}

export function ratioById(id: string): RatioDef | undefined {
  return BY_ID.get(id);
}

/** The catalog ratio a Screener column already shows, so we don't print it twice. */
export function ratioRepresentedBy(col: PeerColumn): string | null {
  return BY_ALIAS.get(normRatio(col.label))?.id ?? null;
}

export function resolveRatio(query: string): RatioDef | null {
  const n = normRatio(query);
  if (!n) return null;
  const exact = BY_ALIAS.get(n);
  if (exact) return exact;
  // "add roe" / "roe %" still land on the ratio. Prefer the longest alias that is the whole query or a leading token.
  let best: RatioDef | null = null;
  let bestLen = 0;
  for (const [alias, def] of BY_ALIAS) {
    if (alias.length < 2) continue;
    if (n === alias || n.startsWith(`${alias} `) || n.endsWith(` ${alias}`)) {
      if (alias.length > bestLen) {
        best = def;
        bestLen = alias.length;
      }
    }
  }
  return best;
}

/** Holding-change queries must not be answered with the holding level. */
export function ratioQueryNote(query: string): string | null {
  const n = normRatio(query);
  if (!n) return null;
  if (/(chg|change)/.test(n) && /\bfii\b/.test(n)) {
    return 'Change in FII holding is not in this feed. FII holding can be added.';
  }
  if (/(chg|change)/.test(n) && /\bdii\b/.test(n)) {
    return 'Change in DII holding is not in this feed.';
  }
  return null;
}

export function formatRatio(v: number | null, format: RatioFormat): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (format === 'pct') {
    const digits = Math.abs(v) >= 100 ? 0 : 1;
    return `${v.toFixed(digits)}%`;
  }
  if (format === 'cr') {
    // Contract: 'cr' formats a RUPEES-denominated value into ₹ crore (every
    // 'cr' RatioDef.read returns rupees — see the mcap def). No magnitude-based
    // unit inference (the old `>= 1e7 ? v / 1e7 : v` guess, C15).
    return Math.round(v / 1e7).toLocaleString('en-IN');
  }
  if (format === 'inr') {
    const digits = Math.abs(v) >= 100 ? 0 : 2;
    return v.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  if (format === 'num') {
    const digits = Math.abs(v) >= 100 ? 0 : 2;
    return v.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  const digits = Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
  return v.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function medianOf(values: number[]): number | null {
  const xs = values.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}

/** Where a known ratio should sit relative to the Screener columns. */
export const RATIO_ORDER = ['cmp', 'pe', 'peg', 'pb', 'mcap', 'roe', 'roce', 'roa', 'eps', 'div', 'de', 'sales', 'profit'];

/** On until the visitor turns them off. Screener columns replace the ones they already print. */
export const DEFAULT_EXTRAS = [...RATIO_ORDER];

export interface ShownColumn {
  id: string;
  label: string;
  unit: string | null;
  hint: string | null;
  group: 'key-insights' | 'standard' | 'extra';
  screenerIndex: number | null;
  ratioId: string | null;
}

export function layoutPeerColumns(
  columns: PeerColumn[],
  extraIds: string[],
  hidden: ReadonlySet<string>,
  insights: boolean,
): ShownColumn[] {
  const taken = new Set<number>();
  const out: ShownColumn[] = [];

  const pushScreener = (index: number) => {
    const col = columns[index];
    if (!col || taken.has(index) || hidden.has(col.id)) return;
    if (col.group === 'key-insights' && !insights) return;
    taken.add(index);
    out.push({
      id: col.id,
      label: col.label,
      unit: col.unit,
      hint: col.hint,
      group: col.group,
      screenerIndex: index,
      ratioId: ratioRepresentedBy(col),
    });
  };

  const pushExtra = (id: string) => {
    if (hidden.has(id) || out.some((c) => c.id === id || c.ratioId === id)) return;
    if (columns.some((c) => ratioRepresentedBy(c) === id)) return;
    const def = ratioById(id);
    if (!def) return;
    out.push({
      id: def.id,
      label: def.label,
      unit: def.unit,
      hint: def.hint,
      group: 'extra',
      screenerIndex: null,
      ratioId: def.id,
    });
  };

  columns.forEach((col, i) => {
    if (col.group === 'key-insights') pushScreener(i);
  });

  const represented = new Map<string, number>();
  columns.forEach((col, i) => {
    const id = ratioRepresentedBy(col);
    if (id && !represented.has(id)) represented.set(id, i);
  });

  for (const id of RATIO_ORDER) {
    const index = represented.get(id);
    if (index != null) pushScreener(index);
    else if (extraIds.includes(id)) pushExtra(id);
  }
  columns.forEach((col, i) => {
    if (col.group !== 'key-insights') pushScreener(i);
  });
  for (const id of extraIds) pushExtra(id);
  return out;
}
