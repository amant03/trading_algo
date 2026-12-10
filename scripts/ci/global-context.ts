/**
 * Global context for the insights pages.
 *
 * Three honest layers:
 *   1. A market-based uncertainty meter from CBOE VIX, India VIX, USD/INR,
 *      Brent and Nifty realised volatility. Daily, percentile-ranked over 1Y.
 *   2. Official India growth numbers from the IMF DataMapper and the World
 *      Bank API.
 *   3. Public publisher headlines that mention global banks/institutions and
 *      India. X posts are NOT fetched: X has no unauthenticated public API,
 *      so the UI says publisher headlines only.
 *
 * Writes: frontend/public/global-context.json
 * Run: npx tsx scripts/ci/global-context.ts
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = join(PUB, 'global-context.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const YAHOO = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

export interface UncertaintyComponent {
  key: string;
  label: string;
  value: number;
  unit: string;
  percentile: number;
  asOf: string;
  source: string;
}

export interface GlobalForecast {
  institution: string;
  metric: string;
  value: number;
  year: string;
  asOf: string;
  url: string;
  note: string;
}

export interface GlobalHeadline {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  horizon: 'short' | 'long' | 'both';
  institutions: string[];
}

export interface GlobalContext {
  generatedAt: string;
  uncertainty: {
    score: number;
    label: string;
    asOf: string;
    note: string;
    components: UncertaintyComponent[];
  };
  market: {
    short: string;
    long: string;
    nifty: { weekPct: number | null; monthPct: number | null; yearPct: number | null; above50: boolean; above200: boolean };
  };
  forecasts: GlobalForecast[];
  headlines: GlobalHeadline[];
  sources: { uncertainty: string; forecasts: string[]; headlines: string };
  note: string;
}

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const pct = (a: number, b: number): number | null => (a > 0 && b > 0 ? round((b / a - 1) * 100, 2) : null);

function percentile(values: number[], latest: number): number {
  if (!values.length) return 50;
  const below = values.filter((value) => value <= latest).length;
  return round((below / values.length) * 100, 0);
}

function realizedVol(close: number[], window = 21): number[] {
  const out: number[] = [];
  for (let index = window; index < close.length; index += 1) {
    const returns: number[] = [];
    for (let j = index - window + 1; j <= index; j += 1) {
      const a = close[j - 1];
      const b = close[j];
      if (a > 0 && b > 0) returns.push(Math.log(b / a));
    }
    if (returns.length < window - 2) continue;
    const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
    const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, returns.length - 1);
    out.push(Math.sqrt(variance) * Math.sqrt(252) * 100);
  }
  return out;
}

interface YahooSeries {
  timestamp: number[];
  close: number[];
}

async function yahooSpark(symbol: string): Promise<YahooSeries | null> {
  for (const host of YAHOO) {
    try {
      const url = `${host}/v8/finance/spark?symbols=${encodeURIComponent(symbol)}&range=1y&interval=1d`;
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) continue;
      const body = (await res.json()) as Record<string, { timestamp?: number[]; close?: number[] }>;
      const series = body[symbol];
      if (!series?.timestamp?.length || !series?.close?.length) continue;
      return { timestamp: series.timestamp, close: series.close };
    } catch {
      // try the next Yahoo host
    }
  }
  return null;
}

function isoOf(ts: number): string {
  return new Date(ts * 1000).toISOString().slice(0, 10);
}

function labelFor(score: number): string {
  if (score <= 25) return 'Calm';
  if (score <= 45) return 'Normal';
  if (score <= 65) return 'Elevated';
  if (score <= 80) return 'High';
  return 'Extreme';
}

export function buildUncertainty(
  series: Record<string, YahooSeries | null>,
): { score: number; label: string; asOf: string; components: UncertaintyComponent[] } {
  const components: UncertaintyComponent[] = [];
  const addLevel = (key: string, label: string, symbol: string, source: string, unit = '') => {
    const data = series[symbol];
    if (!data?.close?.length) return;
    const close = data.close.filter((value) => Number.isFinite(value) && value > 0);
    const latest = close[close.length - 1];
    if (!latest) return;
    components.push({
      key,
      label,
      value: round(latest, 2),
      unit,
      percentile: percentile(close, latest),
      asOf: isoOf(data.timestamp[data.timestamp.length - 1]),
      source,
    });
  };
  const addVol = (key: string, label: string, symbol: string, source: string) => {
    const data = series[symbol];
    if (!data?.close?.length) return;
    const close = data.close.filter((value) => Number.isFinite(value) && value > 0);
    const vols = realizedVol(close);
    if (vols.length < 20) return;
    const latest = vols[vols.length - 1];
    components.push({
      key,
      label,
      value: round(latest, 1),
      unit: '% vol',
      percentile: percentile(vols, latest),
      asOf: isoOf(data.timestamp[data.timestamp.length - 1]),
      source,
    });
  };

  addLevel('vix', 'CBOE VIX', '^VIX', 'CBOE via Yahoo Finance');
  addLevel('india_vix', 'India VIX', '^INDIAVIX', 'NSE via Yahoo Finance');
  addVol('usdinr_vol', 'USD/INR 21d vol', 'INR=X', 'Yahoo Finance');
  addVol('brent_vol', 'Brent 21d vol', 'BZ=F', 'Yahoo Finance');
  addVol('nifty_vol', 'Nifty 21d vol', '^NSEI', 'NSE via Yahoo Finance');

  const score = components.length
    ? round(components.reduce((sum, component) => sum + component.percentile, 0) / components.length, 0)
    : 50;
  const asOf = components.map((component) => component.asOf).sort().at(-1) ?? '';
  return { score, label: labelFor(score), asOf, components };
}

function stripTags(text: string): string {
  let out = '';
  let inTag = false;
  for (const char of text) {
    if (char === '<') {
      inTag = true;
      continue;
    }
    if (char === '>') {
      inTag = false;
      out += ' ';
      continue;
    }
    if (!inTag) out += char;
  }
  return out;
}

function decodeEntities(value: string): string {
  const cdata = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return stripTags(cdata)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface RawHeadline {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
}

async function fetchRss(query: string): Promise<RawHeadline[]> {
  try {
    const url =
      'https://news.google.com/rss/search?q=' +
      encodeURIComponent(query) +
      '&hl=en-IN&gl=IN&ceid=IN:en';
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/rss+xml' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return (xml.match(/<item>[\s\S]*?<\/item>/g) ?? []).map((item) => {
      const title = decodeEntities(item.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
      const link = decodeEntities(item.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '');
      const source = decodeEntities(item.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] ?? 'Google News');
      const publishedAt = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]?.trim() ?? '';
      return { title, source, url: link, publishedAt };
    });
  } catch {
    return [];
  }
}

const INSTITUTIONS: { name: string; pattern: RegExp }[] = [
  { name: 'Goldman Sachs', pattern: /goldman/i },
  { name: 'Morgan Stanley', pattern: /morgan stanley/i },
  { name: 'JPMorgan', pattern: /jpmorgan|j\.p\. morgan/i },
  { name: 'UBS', pattern: /\bubs\b/i },
  { name: 'Nomura', pattern: /nomura/i },
  { name: 'Citi', pattern: /\bciti(group)?\b/i },
  { name: 'Bank of America', pattern: /bank of america|bofa/i },
  { name: 'HSBC', pattern: /\bhsbc\b/i },
  { name: 'Barclays', pattern: /barclays/i },
  { name: 'Deutsche Bank', pattern: /deutsche bank/i },
  { name: 'IMF', pattern: /\bimf\b|international monetary fund/i },
  { name: 'World Bank', pattern: /world bank/i },
  { name: 'OECD', pattern: /\boecd\b/i },
  { name: 'ADB', pattern: /\badb\b|asian development bank/i },
  { name: 'Federal Reserve', pattern: /federal reserve|\bfed\b/i },
];

function institutionsOf(title: string): string[] {
  return INSTITUTIONS.filter((entry) => entry.pattern.test(title)).map((entry) => entry.name);
}

function horizonOf(title: string): 'short' | 'long' | 'both' {
  const long = /gdp|forecast|projection|2030|2027|2028|2029|structural|long[- ]term|reform|growth outlook|investment cycle|demograph|manufactur|target/i.test(title);
  const short = /rally|flows?|fii|rupee|rate cut|rate hike|earnings|quarter|\bq[1-4]\b|week|today|sensex|nifty|volatil/i.test(title);
  if (long && !short) return 'long';
  if (short && !long) return 'short';
  return 'both';
}

const INDIA_RELEVANCE = /india|indian|nifty|sensex|rbi|rupee|sebi|\bbse\b|\bnse\b|modi/i;

export function buildHeadlines(raw: RawHeadline[]): GlobalHeadline[] {
  const seen = new Set<string>();
  const out: GlobalHeadline[] = [];
  for (const item of raw) {
    const title = item.title.replace(/\s+-\s+[^-]+$/, '').trim();
    if (!title || title.length < 18) continue;
    const institutions = institutionsOf(title);
    if (!INDIA_RELEVANCE.test(title) && !institutions.some((name) => ['IMF', 'World Bank', 'OECD', 'ADB'].includes(name))) {
      continue;
    }
    if (/obituary|dies|death|1966-2026/i.test(title)) continue;
    if (/ipo|startup|drhp|draft papers|tracker|stocks to watch|top gainers|top losers|buy or sell|technical pick/i.test(title)) continue;
    const key = title.toLowerCase().slice(0, 90);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      title,
      source: item.source,
      url: item.url,
      publishedAt: item.publishedAt,
      horizon: horizonOf(title),
      institutions,
    });
  }
  out.sort((a, b) => {
    if (a.institutions.length !== b.institutions.length) return b.institutions.length - a.institutions.length;
    return (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0);
  });
  return out.slice(0, 10);
}

async function imfForecast(): Promise<GlobalForecast | null> {
  try {
    const url = 'https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH/IND';
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const json = (await res.json()) as { values?: { NGDP_RPCH?: { IND?: Record<string, number> } } };
    const values = json.values?.NGDP_RPCH?.IND ?? {};
    const year = String(new Date().getFullYear());
    const value = values[year];
    if (typeof value !== 'number') return null;
    return {
      institution: 'IMF',
      metric: 'Real GDP growth, India',
      value: round(value, 1),
      year,
      asOf: year,
      url: 'https://www.imf.org/external/datamapper/NGDP_RPCH@WEO/IND',
      note: 'Latest WEO vintage via the IMF DataMapper API',
    };
  } catch {
    return null;
  }
}

async function worldBankActual(): Promise<GlobalForecast | null> {
  try {
    const url = 'https://api.worldbank.org/v2/country/IND/indicator/NY.GDP.MKTP.KD.ZG?format=json&per_page=20';
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const json = (await res.json()) as [unknown, { date: string; value: number | null }[]];
    const row = (json[1] ?? []).find((entry) => typeof entry.value === 'number');
    if (!row || row.value == null) return null;
    return {
      institution: 'World Bank',
      metric: 'Real GDP growth, India (actual)',
      value: round(row.value, 1),
      year: row.date,
      asOf: row.date,
      url: 'https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG?locations=IN',
      note: 'Latest published World Bank national-accounts estimate',
    };
  } catch {
    return null;
  }
}

function marketView(nifty: YahooSeries | null, score: number, label: string, forecasts: GlobalForecast[]): GlobalContext['market'] {
  const close = (nifty?.close ?? []).filter((value) => Number.isFinite(value) && value > 0);
  const latest = close.at(-1) ?? 0;
  const sma = (window: number): number => {
    const slice = close.slice(-window);
    return slice.length ? slice.reduce((sum, value) => sum + value, 0) / slice.length : 0;
  };
  const week = close.length > 5 ? pct(close[close.length - 6], latest) : null;
  const month = close.length > 21 ? pct(close[close.length - 22], latest) : null;
  const year = close.length > 200 ? pct(close[0], latest) : null;
  const above50 = latest > sma(50);
  const above200 = latest > sma(200);
  const imf = forecasts.find((forecast) => forecast.institution === 'IMF');
  const short = `Nifty is ${above50 ? 'above' : 'below'} its 50-day average and ${week == null ? 'flat' : `${week >= 0 ? 'up' : 'down'} ${Math.abs(week).toFixed(1)}%`} over the week. Global uncertainty reads ${label.toLowerCase()} at ${score}/100.`;
  const long = `Nifty is ${year == null ? 'tracking' : `${year >= 0 ? 'up' : 'down'} ${Math.abs(year).toFixed(1)}%`} over 12 months and ${above200 ? 'above' : 'below'} its 200-day average.${imf ? ` The IMF projects India GDP growth of ${imf.value}% in ${imf.year}.` : ''}`;
  return { short, long, nifty: { weekPct: week, monthPct: month, yearPct: year, above50, above200 } };
}

async function main(): Promise<void> {
  const symbols = ['^VIX', '^INDIAVIX', 'INR=X', 'BZ=F', '^NSEI'];
  const series: Record<string, YahooSeries | null> = {};
  await Promise.all(
    symbols.map(async (symbol) => {
      series[symbol] = await yahooSpark(symbol);
    }),
  );
  const uncertainty = buildUncertainty(series);

  const [imf, worldBank, raw1, raw2, raw3] = await Promise.all([
    imfForecast(),
    worldBankActual(),
    fetchRss('(Goldman Sachs OR Morgan Stanley OR JPMorgan OR UBS OR Nomura OR Citigroup) India markets when:14d'),
    fetchRss('India markets when:7d (site:reuters.com OR site:bloomberg.com OR site:ft.com OR site:cnbc.com OR site:wsj.com)'),
    fetchRss('India GDP forecast (IMF OR "World Bank" OR OECD OR ADB) when:30d'),
  ]);

  const forecasts = [imf, worldBank].filter((item): item is GlobalForecast => Boolean(item));
  const headlines = buildHeadlines([...raw1, ...raw2, ...raw3]);
  const market = marketView(series['^NSEI'] ?? null, uncertainty.score, uncertainty.label, forecasts);

  const artifact: GlobalContext = {
    generatedAt: new Date().toISOString(),
    uncertainty: {
      ...uncertainty,
      note: 'Percentile of the latest reading versus its own last year. 0 = calm, 100 = stressed. Market-based, not a policy-uncertainty index.',
    },
    market,
    forecasts,
    headlines,
    sources: {
      uncertainty: 'CBOE, NSE and Yahoo Finance daily closes',
      forecasts: forecasts.map((forecast) => forecast.url),
      headlines: 'Google News RSS from public publisher headlines',
    },
    note: 'Publisher headlines only. X posts are not fetched because X has no unauthenticated public API. Headlines are links, not paraphrased advice.',
  };

  writeFileSync(OUT, `${JSON.stringify(artifact)}\n`);
  console.log(
    `global-context: uncertainty ${artifact.uncertainty.score}/100 (${artifact.uncertainty.label}) · ${forecasts.length} forecasts · ${headlines.length} headlines -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('global-context failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
