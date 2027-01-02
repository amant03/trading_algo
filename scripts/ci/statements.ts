// Screener-style financial statements for every covered stock.
//
// Writes per-symbol files under frontend/public/statements/<SYMBOL>.json:
//   { symbol, defaultView, views: { consolidated|standalone: { pl, cf, quarters } } }
//
// Seeds from Screener statements already stored on analysis.json (P&L, cash
// flow, quarters), then refreshes covered symbols from Screener.in directly
// (HTML reader fallback when a datacenter IP is blocked). Any symbol whose
// statements are still missing is filled from Yahoo Finance fundamentals
// timeseries so the book covers the whole analysed universe.
//
// Run: npx tsx scripts/ci/statements.ts
//
// Env knobs:
//   STATEMENTS_OUT             output directory (default frontend/public/statements)
//   STATEMENTS_ANALYSIS        analysis.json path (default frontend/public/analysis.json)
//   STATEMENTS_BATCH           max symbols processed this run (default 2000)
//   STATEMENTS_REFRESH_DAYS    refresh entries older than this (default 2.5)
//   STATEMENTS_FORCE=1         refetch even fresh entries
//   STATEMENTS_SYMBOLS         comma-separated symbols
//   STATEMENTS_SCREENER=0      skip Screener fetches (Yahoo fallback only)
//   STATEMENTS_READER=0        disable r.jina.ai fallback
//   STATEMENTS_READER_GAP_MS   spacing between reader calls (default 3500)
//   STATEMENTS_YAHOO=0         skip Yahoo fallback
//   STATEMENTS_INCLUDE_UNIVERSE=1  also include universe symbols not in analysis

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyScreenerPage,
  parseScreenerViewFromHtml,
  screenerSymbolCandidates,
  unitFromLabel,
} from '../../frontend/src/lib/funda.ts';
import type { ConsolidationView, RatioUnit, ScreenerRow, ScreenerTable } from '../../frontend/src/types.ts';
import type { StatementsEntry, StatementsFile, StatementsView } from '../../frontend/src/lib/statementsModel.ts';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT_DIR = process.env.STATEMENTS_OUT || join(PUB, 'statements');
const MANIFEST_FILE = process.env.STATEMENTS_MANIFEST || join(PUB, 'statements-index.json');
const ANALYSIS_FILE = process.env.STATEMENTS_ANALYSIS || join(PUB, 'analysis.json');
const UNIVERSE_FILE = process.env.STATEMENTS_UNIVERSE || join(PUB, 'universe.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const SCREENER = 'https://www.screener.in';
const READER = 'https://r.jina.ai/';

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const numberEnv = (key: string, fallback: number): number => {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as T;
  } catch {
    return null;
  }
}

const round2 = (v: number | null): number | null =>
  v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100;

function row(
  label: string,
  unit: RatioUnit,
  values: (number | null)[],
): ScreenerRow {
  const key = label
    .toLowerCase()
    .replace(/\+$/g, '')
    .replace(/%/g, '')
    .replace(/in rs\.?/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return { label, key, unit, values };
}

function table(years: string[], rows: ScreenerRow[]): ScreenerTable | null {
  const kept = rows.filter((r) => r.values.some((v) => v != null));
  if (!years.length || !kept.length) return null;
  return { years, rows: kept };
}

function tableHasData(t: ScreenerTable | null | undefined): boolean {
  return Boolean(t?.years?.length && t.rows?.some((r) => r.values.some((v) => v != null)));
}

/** Older analysis snapshots mislabelled "Profit before tax" as a percent row. */
function normalizedTable(t: ScreenerTable | null | undefined): ScreenerTable | null {
  if (!tableHasData(t) || !t) return tableHasData(t) ? (t as ScreenerTable) : null;
  return {
    years: t.years,
    rows: t.rows.map((r) => ({ ...r, unit: unitFromLabel(r.label) })),
  };
}

function entryFile(entry: StatementsEntry): StatementsFile {
  return entry;
}

function writeEntry(entry: StatementsEntry): void {
  mkdirSync(OUT_DIR, { recursive: true });
  const name = `${encodeURIComponent(entry.symbol)}.json`;
  const path = join(OUT_DIR, name);
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(entryFile(entry))}\n`);
  renameSync(tmp, path);
}

function existingEntries(): Map<string, StatementsEntry> {
  const map = new Map<string, StatementsEntry>();
  if (!existsSync(OUT_DIR)) return map;
  for (const file of readdirSync(OUT_DIR)) {
    if (!file.endsWith('.json')) continue;
    try {
      const data = JSON.parse(readFileSync(join(OUT_DIR, file), 'utf8')) as StatementsFile;
      const sym = (data.symbol || file.replace(/\.json$/i, '')).trim().toUpperCase();
      if (!sym || !data.views) continue;
      map.set(sym, data);
    } catch {
      // ignore corrupt file
    }
  }
  return map;
}

interface AnalysisStock {
  symbol?: string;
  name?: string | null;
  price?: number | null;
  marketCap?: number | null;
  financials?: {
    name?: string | null;
    defaultView?: ConsolidationView;
    views?: Partial<Record<ConsolidationView, { pl?: ScreenerTable | null; cf?: ScreenerTable | null; quarters?: ScreenerTable | null }>>;
  } | null;
}

interface RunContext {
  sharesCr: number | null;
}

function sharesFromAnalysis(stock: AnalysisStock | undefined): number | null {
  const price = Number(stock?.price ?? 0);
  if (!(price > 0)) return null;
  const snapshot = stock?.financials?.views?.[stock.financials.defaultView ?? 'consolidated'] as
    | { snapshot?: { marketCap?: number | null } }
    | undefined;
  const mcapCr = Number(snapshot?.snapshot?.marketCap ?? 0) || Number(stock?.marketCap ?? 0) / 1e7;
  if (!(mcapCr > 0)) return null;
  return mcapCr / price;
}

function seedFromAnalysis(entry: StatementsEntry, stock: AnalysisStock | undefined): void {
  const fin = stock?.financials;
  if (!fin?.views) return;
  for (const key of ['consolidated', 'standalone'] as ConsolidationView[]) {
    const view = fin.views[key];
    if (!view) continue;
    const pl = normalizedTable(view.pl);
    const cf = normalizedTable(view.cf);
    const quarters = normalizedTable(view.quarters);
    if (!pl && !cf && !quarters) continue;
    const existing = entry.views[key];
    entry.views[key] = {
      pl: existing?.pl ?? pl,
      cf: existing?.cf ?? cf,
      quarters: existing?.quarters ?? quarters,
      annualSource: existing?.annualSource ?? (pl || cf ? 'Screener.in reported financials' : null),
      quarterlySource: existing?.quarterlySource ?? (quarters ? 'Screener.in reported financials' : null),
    };
  }
  if (fin.defaultView && entry.views[fin.defaultView]) entry.defaultView = fin.defaultView;
  if (!entry.name && (fin.name || stock?.name)) entry.name = fin.name ?? stock?.name ?? null;
}

// ---- Screener page client --------------------------------------------------

let readerChain: Promise<void> = Promise.resolve();
function paceReader(gapMs: number): Promise<void> {
  const run = readerChain.then(() => sleep(gapMs));
  readerChain = run.then(() => undefined, () => undefined);
  return run;
}

class ScreenerStatementsClient {
  private readerMode = false;
  private consecutiveBlocks = 0;

  constructor(
    private readonly timeoutMs: number,
    private readonly readerEnabled: boolean,
    private readonly readerGapMs: number,
    private readonly gapMs: number,
  ) {}

  get usesReader(): boolean {
    return this.readerMode;
  }

  private async fetchDirect(url: string): Promise<{ html: string | null; blocked: boolean }> {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', Referer: `${SCREENER}/` },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (res.ok) return { html: await res.text(), blocked: false };
      if (res.status === 403 || res.status === 429 || res.status === 503) return { html: null, blocked: true };
      return { html: null, blocked: false };
    } catch {
      return { html: null, blocked: false };
    }
  }

  private async fetchViaReader(url: string): Promise<string | null> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) await sleep(Math.min(20_000, 4_000 * attempt));
      await paceReader(this.readerGapMs);
      try {
        const res = await fetch(`${READER}${url}`, {
          headers: {
            'User-Agent': UA,
            Accept: 'text/html,application/xhtml+xml',
            'X-Return-Format': 'html',
            Referer: `${SCREENER}/`,
          },
          signal: AbortSignal.timeout(Math.max(this.timeoutMs, 40_000)),
        });
        if (res.status === 429 || res.status === 503) continue;
        if (!res.ok) return null;
        return await res.text();
      } catch {
        // retry below
      }
    }
    return null;
  }

  async fetch(symbol: string): Promise<{ kind: ConsolidationView; view: StatementsView; source: string } | null> {
    const candidates = screenerSymbolCandidates(symbol).flatMap((name) => [
      { url: `${SCREENER}/company/${encodeURIComponent(name)}/consolidated/`, hint: 'consolidated' as ConsolidationView },
      { url: `${SCREENER}/company/${encodeURIComponent(name)}/`, hint: 'standalone' as ConsolidationView },
    ]);
    for (const { url, hint } of candidates) {
      let html: string | null = null;
      if (!this.readerMode) {
        const direct = await this.fetchDirect(url);
        if (direct.html) {
          this.consecutiveBlocks = 0;
          html = direct.html;
        } else if (direct.blocked) {
          this.consecutiveBlocks += 1;
          if (this.readerEnabled) {
            this.readerMode = true;
            console.log('statements: Screener blocked from this network; switching to HTML reader proxy');
          }
        }
        if (this.gapMs > 0) await sleep(this.gapMs);
      }
      if (!html && this.readerEnabled && this.readerMode) html = await this.fetchViaReader(url);
      if (!html) continue;
      const kind = classifyScreenerPage(html) ?? hint;
      const parsed = parseScreenerViewFromHtml(html, kind);
      const view: StatementsView = {
        pl: normalizedTable(parsed.pl),
        cf: normalizedTable(parsed.cf),
        quarters: normalizedTable(parsed.quarters),
        annualSource: url,
        quarterlySource: url,
      };
      if (view.pl || view.cf || view.quarters) return { kind, view, source: url };
    }
    return null;
  }
}

// ---- Yahoo Finance fundamentals timeseries fallback -------------------------

const YAHOO_TYPES = [
  'quarterlyTotalRevenue',
  'quarterlyOperatingRevenue',
  'quarterlyCostOfRevenue',
  'quarterlyGrossProfit',
  'quarterlyOperatingExpense',
  'quarterlyOperatingIncome',
  'quarterlyTotalOperatingExpenses',
  'quarterlyOtherIncomeExpense',
  'quarterlyInterestExpense',
  'quarterlyInterestIncome',
  'quarterlyDepreciationAndAmortization',
  'quarterlyPretaxIncome',
  'quarterlyTaxProvision',
  'quarterlyNetIncomeCommonStockholders',
  'quarterlyNetIncome',
  'quarterlyDilutedEPS',
  'quarterlyBasicEPS',
  'quarterlyEBITDA',
  'quarterlyOperatingCashFlow',
  'quarterlyInvestingCashFlow',
  'quarterlyFinancingCashFlow',
  'quarterlyFreeCashFlow',
  'quarterlyCapitalExpenditure',
  'annualTotalRevenue',
  'annualOperatingRevenue',
  'annualCostOfRevenue',
  'annualGrossProfit',
  'annualOperatingExpense',
  'annualOperatingIncome',
  'annualOtherIncomeExpense',
  'annualInterestExpense',
  'annualDepreciationAndAmortization',
  'annualPretaxIncome',
  'annualTaxProvision',
  'annualNetIncome',
  'annualNetIncomeCommonStockholders',
  'annualDilutedEPS',
  'annualBasicEPS',
  'annualEBITDA',
  'annualOperatingCashFlow',
  'annualInvestingCashFlow',
  'annualFinancingCashFlow',
  'annualFreeCashFlow',
  'annualCapitalExpenditure',
  'annualChangeInCash',
  'annualCashDividendsPaid',
].join(',');

class YahooStatementsClient {
  private jar = '';
  private crumb = '';

  async init(): Promise<boolean> {
    try {
      const res = await fetch('https://fc.yahoo.com', {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(12_000),
      });
      const cookies = (res.headers.get('set-cookie') ?? '')
        .split(/,(?=\s*\w+=\w)/)
        .map((c) => c.split(';')[0].trim())
        .filter(Boolean);
      this.jar = cookies.join('; ');
      const crumbRes = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
        headers: { 'User-Agent': UA, Cookie: this.jar },
        signal: AbortSignal.timeout(12_000),
      });
      if (!crumbRes.ok) return false;
      this.crumb = (await crumbRes.text()).trim();
      return Boolean(this.crumb && this.crumb.length <= 64);
    } catch {
      return false;
    }
  }

  private async series(ticker: string): Promise<Map<string, Map<string, number>> | null> {
    const period1 = Math.floor(Date.now() / 1000) - 12 * 365 * 86_400;
    const period2 = Math.floor(Date.now() / 1000) + 86_400;
    const url =
      `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(ticker)}` +
      `?symbol=${encodeURIComponent(ticker)}&type=${YAHOO_TYPES}&period1=${period1}&period2=${period2}` +
      `&crumb=${encodeURIComponent(this.crumb)}`;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Cookie: this.jar },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        timeseries?: { result?: Array<Record<string, unknown> & { meta?: { type?: string[] } }> };
      };
      const out = new Map<string, Map<string, number>>();
      for (const item of json?.timeseries?.result ?? []) {
        if (!item || typeof item !== 'object') continue;
        const type = item.meta?.type?.[0];
        if (!type) continue;
        const arr = item[type];
        if (!Array.isArray(arr)) continue;
        const map = new Map<string, number>();
        for (const point of arr as Array<{ asOfDate?: string; reportedValue?: { raw?: number } }>) {
          const date = point?.asOfDate;
          const raw = point?.reportedValue?.raw;
          if (typeof date === 'string' && typeof raw === 'number' && Number.isFinite(raw)) map.set(date, raw);
        }
        if (map.size) out.set(type, map);
      }
      return out.size ? out : null;
    } catch {
      return null;
    }
  }

  async seriesFor(symbol: string): Promise<Map<string, Map<string, number>> | null> {
    const aliases: Record<string, string> = { TATAMOTORS: 'TMPV' };
    const bases = [symbol, ...(aliases[symbol] ? [aliases[symbol]] : [])];
    for (const base of bases) {
      for (const suffix of ['.NS', '.BO']) {
        const data = await this.series(`${base}${suffix}`);
        if (data) return data;
      }
    }
    return null;
  }
}

/** raw INR -> ₹ crore, rounded to two decimals for small caps. */
function toCr(raw: number | undefined | null): number | null {
  if (raw == null || !Number.isFinite(raw)) return null;
  return Math.round((raw / 1e7) * 100) / 100;
}

function datesOf(data: Map<string, Map<string, number>>, prefixes: string[]): string[] {
  const dates = new Set<string>();
  for (const [type, map] of data) {
    if (!prefixes.some((p) => type.startsWith(p))) continue;
    for (const date of map.keys()) dates.add(date);
  }
  return [...dates].sort();
}

function latestType(data: Map<string, Map<string, number>>, types: string[], date: string): number | null {
  for (const type of types) {
    const map = data.get(type);
    if (!map) continue;
    const raw = map.get(date);
    if (raw != null && Number.isFinite(raw)) return raw;
  }
  return null;
}

function pctOf(num: number | null, den: number | null): number | null {
  if (num == null || den == null || den === 0) return null;
  return round2((num / den) * 100);
}

function yoy(values: (number | null)[], lag: number): (number | null)[] {
  return values.map((cur, i) => {
    if (i < lag || cur == null) return null;
    const prev = values[i - lag];
    if (prev == null || prev === 0 || prev < 0) return null;
    return round2(((cur - prev) / prev) * 100);
  });
}

function derivedEps(netCr: number | null, ctx: RunContext): number | null {
  if (netCr == null || ctx.sharesCr == null || !(ctx.sharesCr > 0)) return null;
  return round2(netCr / ctx.sharesCr);
}

function buildPlRows(
  dates: string[],
  series: (typeAliases: string[], date: string) => number | null,
  ctx: RunContext,
  annual: boolean,
): ScreenerRow[] {
  const get = (aliases: string[], date: string): number | null => toCr(series(aliases, date));
  const getRaw = (aliases: string[], date: string): number | null => series(aliases, date);

  const sales = dates.map((d) =>
    get(annual ? ['annualOperatingRevenue', 'annualTotalRevenue'] : ['quarterlyOperatingRevenue', 'quarterlyTotalRevenue'], d),
  );
  const opProfit = dates.map((d) => get([annual ? 'annualOperatingIncome' : 'quarterlyOperatingIncome'], d));
  const interest = dates.map((d) => get([annual ? 'annualInterestExpense' : 'quarterlyInterestExpense'], d));
  const dep = dates.map((d) =>
    get([annual ? 'annualDepreciationAndAmortization' : 'quarterlyDepreciationAndAmortization'], d),
  );
  const pbt = dates.map((d) => get([annual ? 'annualPretaxIncome' : 'quarterlyPretaxIncome'], d));
  const taxRaw = dates.map((d) => getRaw([annual ? 'annualTaxProvision' : 'quarterlyTaxProvision'], d));
  const net = dates.map((d) =>
    get(
      annual
        ? ['annualNetIncomeCommonStockholders', 'annualNetIncome']
        : ['quarterlyNetIncomeCommonStockholders', 'quarterlyNetIncome'],
      d,
    ),
  );

  const growthLag = annual ? 1 : 4;
  const isBankLike = opProfit.every((v) => v == null) && sales.some((v) => v != null) && interest.some((v) => v != null);

  const otherIncome = dates.map((_, i) => {
    if (opProfit[i] == null || pbt[i] == null) return null;
    const val = pbt[i]! - opProfit[i]! + (interest[i] ?? 0) + (dep[i] ?? 0);
    return round2(val);
  });

  if (isBankLike) {
    const financingProfit = dates.map((_, i) =>
      sales[i] != null && interest[i] != null ? round2(sales[i]! - interest[i]!) : null,
    );
    const expenses = dates.map((_, i) =>
      financingProfit[i] != null && pbt[i] != null ? round2(financingProfit[i]! - pbt[i]!) : null,
    );
    const eps = dates.map((_, i) => derivedEps(net[i], ctx));
    return [
      row(annual ? 'Revenue +' : 'Revenue +', 'number', sales),
      row('Revenue growth', 'pct', yoy(sales, growthLag)),
      row('Interest', 'number', interest),
      row('Expenses', 'number', expenses),
      row('Financing Profit', 'number', financingProfit),
      row('Financing Margin %', 'pct', dates.map((_, i) => pctOf(financingProfit[i], sales[i]))),
      row('Depreciation', 'number', dep),
      row('Profit before tax', 'number', pbt),
      row('Tax %', 'pct', dates.map((_, i) => pctOf(toCr(taxRaw[i]), pbt[i]))),
      row('Net Profit', 'number', net),
      row('EPS in Rs', 'rs', eps),
    ];
  }

  const expenses = dates.map((_, i) => {
    if (sales[i] != null && opProfit[i] != null) return round2(sales[i]! - opProfit[i]!);
    const cost = get(annual ? ['annualCostOfRevenue'] : ['quarterlyCostOfRevenue'], dates[i]);
    const opex = get(annual ? ['annualOperatingExpense'] : ['quarterlyOperatingExpense'], dates[i]);
    if (cost != null || opex != null) return round2((cost ?? 0) + (opex ?? 0));
    if (pbt[i] != null && sales[i] != null) return round2(sales[i]! - pbt[i]! - (otherIncome[i] ?? 0) + (interest[i] ?? 0) + (dep[i] ?? 0));
    return null;
  });
  const eps = dates.map((_, i) => {
    const explicitRaw = series(
      annual ? ['annualDilutedEPS', 'annualBasicEPS'] : ['quarterlyDilutedEPS', 'quarterlyBasicEPS'],
      dates[i],
    );
    if (explicitRaw != null && Number.isFinite(explicitRaw)) return round2(explicitRaw);
    return derivedEps(net[i], ctx);
  });
  const dividendPayout = dates.map((d, i) => {
    if (!annual) return null;
    const div = toCr(getRaw(['annualCashDividendsPaid'], d));
    if (div == null || net[i] == null || net[i]! <= 0) return null;
    return round2((Math.abs(div) / net[i]!) * 100);
  });

  const rows: ScreenerRow[] = [
    row('Sales +', 'number', sales),
    row('Sales growth', 'pct', yoy(sales, growthLag)),
    row('Expenses', 'number', expenses),
    row('Operating Profit', 'number', opProfit),
    row('OPM %', 'pct', dates.map((_, i) => pctOf(opProfit[i], sales[i]))),
    row('Other Income', 'number', otherIncome),
    row('Interest', 'number', interest),
    row('Depreciation', 'number', dep),
    row('Profit before tax', 'number', pbt),
    row('Tax %', 'pct', dates.map((_, i) => pctOf(toCr(taxRaw[i]), pbt[i]))),
    row('Net Profit', 'number', net),
    row('EPS in Rs', 'rs', eps),
  ];
  if (annual) rows.push(row('Dividend Payout %', 'pct', dividendPayout));
  return rows;
}

function buildYahooAnnualCf(data: Map<string, Map<string, number>>): ScreenerTable | null {
  const dates = datesOf(data, ['annual']);
  if (!dates.length) return null;
  const get = (type: string, date: string): number | null => toCr(latestType(data, [type], date));
  const cfo = dates.map((d) => get('annualOperatingCashFlow', d));
  const cfi = dates.map((d) => get('annualInvestingCashFlow', d));
  const cff = dates.map((d) => get('annualFinancingCashFlow', d));
  const net = dates.map((d) => {
    const change = get('annualChangeInCash', d);
    if (change != null) return change;
    const i = dates.indexOf(d);
    if (cfo[i] != null || cfi[i] != null || cff[i] != null) {
      return round2((cfo[i] ?? 0) + (cfi[i] ?? 0) + (cff[i] ?? 0));
    }
    return null;
  });
  const fcf = dates.map((d, i) => {
    const direct = get('annualFreeCashFlow', d);
    if (direct != null) return direct;
    const capex = get('annualCapitalExpenditure', d);
    if (cfo[i] != null || capex != null) return round2((cfo[i] ?? 0) + (capex ?? 0));
    return null;
  });
  return table(dates, [
    row('Cash from Operating Activity', 'number', cfo),
    row('Cash from Investing Activity', 'number', cfi),
    row('Cash from Financing Activity', 'number', cff),
    row('Net Cash Flow', 'number', net),
    row('Free Cash Flow', 'cr', fcf),
  ]);
}

// We need the analysis context for EPS derivation, so wrap the builder.
function buildYahooStatements(
  data: Map<string, Map<string, number>>,
  ctx: RunContext,
): { pl: ScreenerTable | null; cf: ScreenerTable | null; quarters: ScreenerTable | null } {
  const annualDates = datesOf(data, ['annual']);
  const series = (aliases: string[], date: string) => latestType(data, aliases, date);
  const pl = annualDates.length ? table(annualDates, buildPlRows(annualDates, series, ctx, true)) : null;
  const cf = buildYahooAnnualCf(data);
  const qDates = datesOf(data, ['quarterly']);
  const quarters = qDates.length ? table(qDates, buildPlRows(qDates, series, ctx, false)) : null;
  return { pl, cf, quarters };
}

// ---- symbol scope -----------------------------------------------------------

function symbolScope(analysis: { stocks?: Record<string, AnalysisStock> } | null): {
  symbols: string[];
  stocks: Record<string, AnalysisStock>;
} {
  const stocks = analysis?.stocks ?? {};
  const analysisSymbols = Object.keys(stocks)
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean)
    .sort((a, b) => Number(stocks[b]?.marketCap ?? 0) - Number(stocks[a]?.marketCap ?? 0));
  const includeUniverse = Number(process.env.STATEMENTS_INCLUDE_UNIVERSE ?? '0') !== 0;
  let rest: string[] = [];
  if (includeUniverse) {
    const universe = readJson<{ stocks?: { symbol?: string; mktCap?: number | null }[] }>(UNIVERSE_FILE);
    const universeCap = new Map<string, number>();
    for (const item of universe?.stocks ?? []) {
      if (item?.symbol) universeCap.set(item.symbol.toUpperCase(), Number(item.mktCap ?? 0) || 0);
    }
    const seen = new Set(analysisSymbols);
    rest = [...universeCap.keys()]
      .filter((symbol) => !seen.has(symbol))
      .sort((a, b) => (universeCap.get(b) ?? 0) - (universeCap.get(a) ?? 0));
  }
  return { symbols: [...analysisSymbols, ...rest], stocks };
}

function entryIsFresh(entry: StatementsEntry | undefined, now: number, refreshMs: number, force: boolean): boolean {
  if (force || !entry) return false;
  const hasPl = Object.values(entry.views).some((v) => tableHasData(v?.pl));
  const hasCf = Object.values(entry.views).some((v) => tableHasData(v?.cf));
  const hasQ = Object.values(entry.views).some((v) => tableHasData(v?.quarters));
  if (!hasPl || !hasCf || !hasQ) return false;
  const fetched = Date.parse(entry.fetchedAt);
  return Number.isFinite(fetched) && now - fetched < refreshMs;
}

async function main(): Promise<void> {
  const batch = Math.max(0, Math.floor(numberEnv('STATEMENTS_BATCH', 2000)));
  const refreshDays = numberEnv('STATEMENTS_REFRESH_DAYS', 2.5);
  const refreshMs = Math.max(1, refreshDays) * 24 * 3_600_000;
  const force = process.env.STATEMENTS_FORCE === '1';
  const only = (process.env.STATEMENTS_SYMBOLS ?? '')
    .split(',')
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean);
  const screenerEnabled = process.env.STATEMENTS_SCREENER !== '0';
  const yahooEnabled = process.env.STATEMENTS_YAHOO !== '0';
  const readerEnabled = process.env.STATEMENTS_READER !== '0';
  const readerGapMs = numberEnv('STATEMENTS_READER_GAP_MS', 3500);
  const gapMs = numberEnv('STATEMENTS_GAP_MS', 250);
  const concurrency = Math.max(1, Math.floor(numberEnv('STATEMENTS_CONCURRENCY', 2)));
  const timeoutMs = Math.max(5_000, numberEnv('STATEMENTS_TIMEOUT_MS', 20_000));
  const nowIso = new Date().toISOString();

  const analysis = readJson<{ generatedAt?: string; stocks?: Record<string, AnalysisStock> }>(ANALYSIS_FILE);
  const { symbols, stocks } = symbolScope(analysis);
  const existing = existingEntries();
  const data = new Map<string, StatementsEntry>();

  // Seed every covered symbol from existing files + analysis financials.
  for (const symbol of symbols) {
    const prev = existing.get(symbol);
    const stock = stocks[symbol];
    const entry: StatementsEntry =
      prev ?? {
        symbol,
        name: stock?.name ?? null,
        defaultView: stock?.financials?.defaultView ?? 'consolidated',
        views: {},
        fetchedAt: nowIso,
        source: 'pending first fetch',
      };
    if (!entry.name && (stock?.name || stock?.financials?.name)) entry.name = stock?.financials?.name ?? stock?.name ?? null;
    seedFromAnalysis(entry, stock);
    data.set(symbol, entry);
  }

  // Include existing entries for symbols outside the current analysis scope.
  for (const [symbol, entry] of existing) {
    if (!data.has(symbol)) data.set(symbol, entry);
  }

  const universeSymbols = only.length ? only : symbols;
  const targets = universeSymbols
    .filter((symbol) => {
      if (!symbol) return false;
      return !entryIsFresh(data.get(symbol), Date.now(), refreshMs, force);
    })
    .slice(0, batch);

  console.log(
    `statements: coverage ${data.size} · targets ${targets.length}/${universeSymbols.length} · batch=${batch} ` +
      `refresh=${refreshDays}d screener=${screenerEnabled ? 'on' : 'off'} yahoo=${yahooEnabled ? 'on' : 'off'}`,
  );

  const screener = screenerEnabled ? new ScreenerStatementsClient(timeoutMs, readerEnabled, readerGapMs, gapMs) : null;
  const yahoo = yahooEnabled ? new YahooStatementsClient() : null;
  let yahooReady = false;
  if (yahoo) yahooReady = await yahoo.init();

  let cursor = 0;
  let fetchedScreener = 0;
  let fetchedYahoo = 0;
  let failed = 0;

  const worker = async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= targets.length) return;
      const symbol = targets[index];
      const entry = data.get(symbol);
      if (!entry) continue;
      const stock = stocks[symbol];
      if (!entry.name && (stock?.name || stock?.financials?.name)) entry.name = stock?.financials?.name ?? stock?.name ?? null;
      let touched = false;

      if (screener) {
        try {
          const result = await screener.fetch(symbol);
          if (result) {
            entry.views[result.kind] = result.view;
            entry.defaultView = result.kind;
            entry.source = 'Screener.in reported statements';
            entry.fetchedAt = new Date().toISOString();
            fetchedScreener += 1;
            touched = true;
            if (fetchedScreener % 25 === 0) {
              console.log(`statements: screener ${fetchedScreener}/${targets.length} (${symbol}, ${screener.usesReader ? 'reader' : 'direct'})`);
            }
          }
        } catch {
          // fall through to Yahoo
        }
      }

      const currentViews = Object.values(entry.views);
      const missingPl = !currentViews.some((v) => tableHasData(v?.pl));
      const missingCf = !currentViews.some((v) => tableHasData(v?.cf));
      const missingQ = !currentViews.some((v) => tableHasData(v?.quarters));
      if (yahoo && yahooReady && (missingPl || missingCf || missingQ)) {
        try {
          const tickerData = await yahoo.seriesFor(symbol);
          if (tickerData) {
            const built = buildYahooStatements(tickerData, { sharesCr: sharesFromAnalysis(stock) });
            const kind = stock?.financials?.defaultView ?? entry.defaultView ?? 'consolidated';
            const existingView = entry.views[kind] ?? {
              pl: null,
              cf: null,
              quarters: null,
            };
            entry.views[kind] = {
              ...existingView,
              pl: tableHasData(existingView.pl) ? existingView.pl : built.pl,
              cf: tableHasData(existingView.cf) ? existingView.cf : built.cf,
              quarters: tableHasData(existingView.quarters) ? existingView.quarters : built.quarters,
              annualSource:
                existingView.annualSource ??
                (built.pl || built.cf ? 'Yahoo Finance fundamentals timeseries' : null),
              quarterlySource:
                existingView.quarterlySource ??
                (built.quarters ? 'Yahoo Finance fundamentals timeseries' : null),
            };
            entry.defaultView = kind;
            entry.source = entry.source === 'Screener.in reported statements'
              ? 'Screener.in reported statements + Yahoo Finance fallback'
              : 'Yahoo Finance fundamentals timeseries';
            entry.fetchedAt = new Date().toISOString();
            entry.asOf = built.pl?.years?.slice(-1)[0] ?? entry.asOf;
            entry.quartersAsOf = built.quarters?.years?.slice(-1)[0] ?? entry.quartersAsOf;
            fetchedYahoo += 1;
            touched = true;
          }
        } catch {
          // keep whatever was available
        }
      }

      if (touched) {
        writeEntry(entry);
      } else {
        failed += 1;
        // Write an honest empty entry so the page knows this symbol was checked.
        if (!entry.fetchedAt || entry.source === 'pending first fetch') {
          entry.fetchedAt = new Date().toISOString();
          entry.source = 'No statements available yet';
          writeEntry(entry);
        }
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, targets.length)) }, () => worker()));

  // Persist any seeded entries that were not in this run's target slice yet.
  let written = 0;
  for (const [symbol, entry] of data) {
    const path = join(OUT_DIR, `${encodeURIComponent(symbol)}.json`);
    if (!existsSync(path)) {
      entry.fetchedAt ||= nowIso;
      writeEntry(entry);
      written += 1;
    }
  }

  const complete = [...data.values()].filter(
    (e) =>
      Object.values(e.views).some((v) => tableHasData(v?.pl)) &&
      Object.values(e.views).some((v) => tableHasData(v?.cf)) &&
      Object.values(e.views).some((v) => tableHasData(v?.quarters)),
  ).length;

  writeFileSync(
    MANIFEST_FILE,
    `${JSON.stringify({
      generatedAt: new Date().toISOString(),
      count: data.size,
      complete,
      source: 'Screener.in reported statements + Yahoo Finance fundamentals timeseries fallback',
    })}\n`,
  );

  console.log(
    `statements: screener=${fetchedScreener} yahoo=${fetchedYahoo} failed=${failed} written=${written} ` +
      `total=${data.size} complete(pl+cf+quarters)=${complete} -> ${OUT_DIR}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('statements failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
