/**
 * One text scale for the Overview Key ratios card. Finology returns the same
 * fields with mixed casing, units and precision (`CASH`, `0.55 %`,
 * `₹ 316564.02 Cr.`), and sector pages swap in extra labels (`CASA %`, `CAR %`).
 * Normalise every row here so all stocks render the same labels and figures.
 */

export interface RatioEssentialRow {
  label: string;
  value: string;
  basis?: string;
}

export type RatioValueKind =
  | 'crore'
  | 'shares'
  | 'rupee'
  | 'percent'
  | 'signedPercent'
  | 'number';

const BLANK_VALUE = /^(?:—|-|--|na|n\/a|₹|rs\.?)$/i;
const EXPLICIT_BASIS = /\([^)]*(?:ttm|fy\s*\d|yoy|quarter|annual|month|latest|avg)[^)]*\)/i;

const LABEL_BY_KEY: Record<string, string> = {
  'market cap': 'Market cap',
  'enterprise value': 'Enterprise value',
  'no of shares': 'No. of shares',
  'p e': 'P/E',
  'p b': 'P/B',
  'face value': 'Face value',
  'dividend yield': 'Dividend yield',
  'book value': 'Book value',
  cash: 'Cash',
  debt: 'Debt',
  'promoter holding': 'Promoter holding',
  eps: 'EPS',
  'sales growth': 'Sales growth',
  'profit growth': 'Profit growth',
  'eps growth': 'EPS growth',
  roe: 'ROE',
  roce: 'ROCE',
  roa: 'ROA',
  'revenue in india': 'Revenue in India',
  'revenue outside india': 'Revenue outside India',
  'graham number': 'Graham number',
  'debt to equity': 'Debt to equity',
  rsi: 'RSI',
  advances: 'Advances',
  'operating revenue': 'Operating revenue',
  'net profit': 'Net profit',
  'net interest income': 'Net interest income',
  casa: 'CASA',
  'cost to income': 'Cost to income',
  car: 'CAR',
};

const CRORE_KEYS = new Set([
  'market cap',
  'enterprise value',
  'cash',
  'debt',
  'advances',
  'operating revenue',
  'net profit',
  'net interest income',
]);
const SHARE_KEYS = new Set(['no of shares']);
const RUPEE_KEYS = new Set(['face value', 'book value', 'eps']);
const SIGNED_PERCENT_KEYS = new Set([
  'sales growth',
  'profit growth',
  'income growth',
  'revenue growth',
  'earnings growth',
  'eps growth',
]);
const PERCENT_KEYS = new Set([
  'dividend yield',
  'promoter holding',
  'roe',
  'roce',
  'roa',
  'casa',
  'cost to income',
  'car',
]);

const BASIS_ALIASES: Record<string, string> = {
  current: 'Current',
  latest: 'Latest',
  'latest fy': 'Latest FY',
  'latest quarter': 'Latest quarter',
  'latest reported': 'Latest reported',
  ttm: 'TTM',
  'ttm book value': 'TTM',
  '1y yoy': '1Y YoY',
  'quarterly yoy': 'Quarterly YoY',
  'annual yoy': 'Annual YoY',
  '14d daily': '14D daily',
  'not disclosed': 'Not disclosed',
};

/** Alias-aware key shared by row overrides and de-duplication. */
export function ratioMetricKey(label: string): string {
  const key = label
    .toLowerCase()
    .replace(/%/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (key === 'div yield' || key === 'dividend yield') return 'dividend yield';
  if (key === 'd e' || key === 'debt equity' || key === 'debt to equity') return 'debt to equity';
  if (key === 'pe') return 'p e';
  if (key === 'pb') return 'p b';
  return key;
}

export function canonicalRatioLabel(label: string): string {
  const key = ratioMetricKey(label);
  return LABEL_BY_KEY[key] ?? label.replace(/\s+/g, ' ').trim();
}

export function normalizeBasisText(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  let text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  const graham = /^(.+?)\s+EPS\s*[×x*]\s*BV$/i.exec(text);
  if (graham) text = graham[1].trim();
  const alias = BASIS_ALIASES[text.toLowerCase()];
  if (alias) return alias;
  const fy = /^fy\s*(\d{2})$/i.exec(text);
  if (fy) return `FY${fy[1]}`;
  const fyYoy = /^fy\s*(\d{2})\s*yoy$/i.exec(text);
  if (fyYoy) return `FY${fyYoy[1]} YoY`;
  return text
    .replace(/\byoy\b/gi, 'YoY')
    .replace(/\bttm\b/gi, 'TTM')
    .replace(/\bfy\s*(\d{2})\b/gi, 'FY$1');
}

export function isBlankRatioValue(raw: string): boolean {
  const text = raw.replace(/\s+/g, ' ').trim();
  return !text || BLANK_VALUE.test(text);
}

function parseRawNumber(raw: string): number | null {
  const cleaned = raw
    .replace(/\u00a0|\u202f/g, ' ')
    .replace(/[₹,]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*(?:cr\.?|days?|%)$/i, '')
    .trim()
    .replace(/^([+-])\s+(?=\d)/, '$1');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function fixed(value: number, digits: number): string {
  return Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatRatioNumber(
  value: number | null | undefined,
  digits = 2,
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value < 0 ? '-' : ''}${fixed(value, digits)}`;
}

export function formatRatioPercent(
  value: number | null | undefined,
  opts: { signed?: boolean; digits?: number } = {},
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const digits = opts.digits ?? 2;
  const sign = value < 0 ? '-' : opts.signed && value > 0 ? '+' : '';
  return `${sign}${fixed(value, digits)}%`;
}

export function formatRatioRupee(
  value: number | null | undefined,
  digits = 2,
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value < 0 ? '-' : ''}₹${fixed(value, digits)}`;
}

export function formatRatioCrore(
  value: number | null | undefined,
  opts: { currency?: boolean; digits?: number } = {},
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const digits = opts.digits ?? 2;
  const currency = opts.currency === false ? '' : '₹';
  return `${value < 0 ? '-' : ''}${currency}${fixed(value, digits)} Cr`;
}

function valueKind(key: string, raw: string): RatioValueKind {
  if (CRORE_KEYS.has(key)) return 'crore';
  if (SHARE_KEYS.has(key)) return 'shares';
  if (RUPEE_KEYS.has(key)) return 'rupee';
  if (SIGNED_PERCENT_KEYS.has(key)) return 'signedPercent';
  if (PERCENT_KEYS.has(key)) return 'percent';
  if (/%/.test(raw)) return 'percent';
  if (/₹.*Cr/i.test(raw)) return 'crore';
  if (/Cr/i.test(raw)) return 'shares';
  if (/₹/.test(raw)) return 'rupee';
  return 'number';
}

export function formatEssentialValue(label: string, raw: string): string {
  const key = ratioMetricKey(label);
  const value = parseRawNumber(raw);
  if (value == null) return '—';
  switch (valueKind(key, raw)) {
    case 'crore':
      return formatRatioCrore(value);
    case 'shares':
      return formatRatioCrore(value, { currency: false });
    case 'rupee':
      return formatRatioRupee(value);
    case 'percent':
      return formatRatioPercent(value);
    case 'signedPercent':
      return formatRatioPercent(value, { signed: true });
    default:
      return formatRatioNumber(value);
  }
}

/** Period/source basis for Finology Company Essentials labels. */
export function finologyRatioBasis(label: string, growthBasis = '1Y YoY'): string {
  const key = ratioMetricKey(label);
  if (/^(sales|profit|income) growth$|^(revenue|earnings) growth$/.test(key)) return growthBasis;
  if (key === 'eps growth') return growthBasis;
  if (key === 'p e' || /^price to earning/.test(key)) return 'TTM';
  if (key === 'p b' || /^price to book/.test(key)) return 'TTM';
  if (/dividend|div yield/.test(key)) return 'TTM';
  if (key === 'eps' || /earnings per share/.test(key)) return 'TTM';
  if (/^(roe|roce|roa)$/.test(key)) return 'TTM';
  if (/^book value/.test(key)) return 'TTM';
  if (/promoter/.test(key)) return 'Latest quarter';
  if (/debt.*equity|\bd e\b/.test(key)) return 'Latest FY';
  if (/^(debt|borrowings?)$/.test(key)) return 'Latest FY';
  if (/market cap|current price/.test(key)) return 'Current';
  if (/enterprise value|no of shares|face value/.test(key)) return 'Latest';
  if (/^(cash|advances|operating revenue|net profit|net interest income)$/.test(key)) return 'Latest FY';
  return 'Latest';
}

export function normalizeEssentialRow(
  rawLabel: string,
  rawValue: string,
  growthBasis = '1Y YoY',
): RatioEssentialRow | null {
  const cleanLabel = rawLabel.replace(/\s+/g, ' ').trim();
  if (!cleanLabel || isBlankRatioValue(rawValue)) return null;

  let baseLabel = cleanLabel;
  let explicitBasis: string | undefined;
  const paren = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(cleanLabel);
  if (paren && EXPLICIT_BASIS.test(cleanLabel)) {
    baseLabel = paren[1].trim();
    explicitBasis = paren[2].trim();
  }

  const key = ratioMetricKey(baseLabel);
  const label = LABEL_BY_KEY[key] ?? baseLabel;
  const basis = normalizeBasisText(
    explicitBasis ?? finologyRatioBasis(key, growthBasis),
  );
  return {
    label,
    value: formatEssentialValue(baseLabel, rawValue),
    ...(basis ? { basis } : {}),
  };
}
