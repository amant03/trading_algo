/**
 * Shareholding + pledge collector.
 *
 * Source of truth:
 *   - Screener.in consolidated page -> promoter / FII / DII / government / public
 *     / number of shareholders. Screener is the authority for fundamentals and
 *     ownership in this project.
 *   - Finology ticker -> promoter pledge %.
 *
 * Both fetches are unauthenticated, cookie-free and incognito-equivalent. No
 * browser profile or logged-in session is used.
 *
 * The collector is incremental: it refreshes the largest symbols whose entry is
 * missing or older than SHAREHOLDING_STALE_DAYS, then merges into the existing
 * artifact so a failed symbol never drops good data.
 */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface ScreenerRatios {
  marketCapCr: number | null;
  pe: number | null;
  bookValue: number | null;
  dividendYield: number | null;
  roce: number | null;
  roe: number | null;
  high: number | null;
  low: number | null;
}

/** One quarter of an ownership series. The artifact keeps the last few
 *  quarters so the dashboard can show *change*, not just the latest level. */
export interface HoldingPoint {
  date: string;
  label: string;
  value: number | null;
}

export interface ShareholdingRow {
  symbol: string;
  asOf: string;
  asOfDate: string | null;
  promoter: number | null;
  fii: number | null;
  dii: number | null;
  government: number | null;
  public: number | null;
  shareholders: number | null;
  pledge: number | null;
  pledgeAsOf: string | null;
  /** Quarterly FII / DII series, oldest -> newest. Optional for entries
   *  written before the series was added to the collector. */
  fiiSeries?: HoldingPoint[];
  diiSeries?: HoldingPoint[];
  ratios: ScreenerRatios | null;
  fetchedAt: string;
  sources: { shareholding: string; pledge: string };
}

export interface ShareholdingArtifact {
  generatedAt: string;
  sources: { shareholding: string; pledge: string };
  count: number;
  data: Record<string, ShareholdingRow>;
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function stripTags(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function toNumber(value: string | undefined): number | null {
  if (!value) return null;
  const cleaned = value.replace(/%/g, '').replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned.toLowerCase() === 'na') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function tableAfter(html: string, marker: string): string {
  const index = html.indexOf(marker);
  if (index < 0) return '';
  const after = html.slice(index);
  const match = after.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  return match ? match[0] : '';
}

export function parseScreenerShareholding(
  html: string,
): Omit<
  ShareholdingRow,
  'symbol' | 'fetchedAt' | 'sources' | 'pledge' | 'pledgeAsOf' | 'ratios'
> | null {
  const quarterly = html.slice(html.lastIndexOf('id="quarterly-shp"'));
  const table = quarterly.match(/<table[^>]*class="[^"]*data-table[^"]*"[^>]*>([\s\S]*?)<\/table>/i)?.[0];
  if (!table) return null;

  const head = table.match(/<thead>([\s\S]*?)<\/thead>/i)?.[1] ?? '';
  const dates = [...head.matchAll(/<th[^>]*data-date-key="([^"]+)"[^>]*>([\s\S]*?)<\/th>/gi)].map((match) => ({
    date: match[1],
    label: stripTags(match[2]),
  }));
  const latest = dates.length ? dates[dates.length - 1] : null;

  const body = table.match(/<tbody>([\s\S]*?)<\/tbody>/i)?.[1] ?? '';
  const rows = new Map<string, string[]>();
  for (const rowMatch of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...rowMatch[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => stripTags(cell[1]));
    if (cells.length < 2) continue;
    const label = cells[0].replace(/\s*\+\s*$/, '').trim().toLowerCase();
    rows.set(label, cells.slice(1));
  }

  const last = (label: string): string | undefined => {
    const values = rows.get(label);
    return values && values.length ? values[values.length - 1] : undefined;
  };

  // Keep the most recent eight quarters (two years) of FII and DII levels.
  // Two quarters are enough for a change; eight give the stock page a trend.
  const series = (label: string): HoldingPoint[] => {
    const values = rows.get(label);
    if (!values || !dates.length) return [];
    return dates
      .map((quarter, index) => ({
        date: quarter.date,
        label: quarter.label,
        value: toNumber(values[index]),
      }))
      .filter((point) => point.value !== null)
      .slice(-8);
  };

  const promoter = toNumber(last('promoters'));
  const fii = toNumber(last('fiis'));
  const dii = toNumber(last('diis'));
  const government = toNumber(last('government'));
  const publicHolding = toNumber(last('public'));
  const shareholders = toNumber(last('no. of shareholders'));

  if (promoter === null && fii === null && dii === null && publicHolding === null) return null;

  return {
    asOf: latest?.label ?? '',
    asOfDate: latest?.date ?? null,
    promoter,
    fii,
    dii,
    government,
    public: publicHolding,
    shareholders,
    fiiSeries: series('fiis'),
    diiSeries: series('diis'),
  };
}

/** Top-strip ratios from the Screener company page. Screener is the authority
 *  for fundamentals, so these values reconcile conflicts in analysis.json. */
export function parseScreenerRatios(html: string): ScreenerRatios | null {
  const start = html.indexOf('id="top-ratios"');
  if (start < 0) return null;
  const end = html.indexOf('</ul>', start);
  const section = html.slice(start, end > 0 ? end : start + 8000);
  const items = [...section.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((match) => stripTags(match[1]));

  const after = (label: string): string => {
    const item = items.find((text) => text.toLowerCase().startsWith(label.toLowerCase()));
    return item ? item.slice(label.length).trim() : '';
  };
  const firstNumber = (text: string): number | null => {
    const match = text.match(/-?[\d,]+(?:\.\d+)?/);
    return match ? toNumber(match[0]) : null;
  };

  const highLow = after('High / Low').match(/([\d,]+(?:\.\d+)?)\s*\/\s*([\d,]+(?:\.\d+)?)/);
  const ratios: ScreenerRatios = {
    marketCapCr: firstNumber(after('Market Cap')),
    pe: firstNumber(after('Stock P/E')),
    bookValue: firstNumber(after('Book Value')),
    dividendYield: firstNumber(after('Dividend Yield')),
    roce: firstNumber(after('ROCE')),
    roe: firstNumber(after('ROE')),
    high: highLow ? toNumber(highLow[1]) : null,
    low: highLow ? toNumber(highLow[2]) : null,
  };

  const hasAny = Object.values(ratios).some((value) => value !== null);
  return hasAny ? ratios : null;
}

export function parseFinologyPledge(html: string): { pledge: number | null; asOf: string | null } {
  const table = tableAfter(html, 'Promoter Pledging %');
  if (!table) return { pledge: null, asOf: null };

  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  let pledgeIndex = 2;
  let dataStart = 0;
  if (rows.length) {
    const headers = [...rows[0][1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((match) =>
      stripTags(match[1]).toLowerCase(),
    );
    const index = headers.findIndex((header) => header.includes('pledge'));
    if (index >= 0) pledgeIndex = index;
    dataStart = headers.some((header) => header.includes('date')) ? 1 : 0;
  }

  for (let i = dataStart; i < rows.length; i += 1) {
    const cells = [...rows[i][1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((match) => stripTags(match[1]));
    if (cells.length <= pledgeIndex) continue;
    const pledge = toNumber(cells[pledgeIndex]);
    if (pledge !== null) return { pledge, asOf: cells[0] || null };
  }
  return { pledge: null, asOf: null };
}

async function fetchHtml(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
    });
    if (res.ok) return res.text();
  } catch {
    // Fall back to curl below. Node's TLS fingerprint is blocked by some
    // Cloudflare-protected sources even though a plain curl request is not.
  }

  // Cookie-free curl fallback (incognito-equivalent: no profile, no session).
  const { stdout } = await execFileAsync(
    'curl',
    [
      '-sS',
      '-L',
      '--connect-timeout',
      '5',
      '--max-time',
      '10',
      '-A',
      UA,
      '-H',
      'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      '-H',
      'Accept-Language: en-US,en;q=0.9',
      url,
    ],
    { maxBuffer: 12 * 1024 * 1024 },
  );
  if (!stdout) throw new Error('empty response from curl');
  return stdout;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Run `worker` over `items` with a fixed concurrency. Keeps rate limits
 *  polite while avoiding the 20-minute sequential stall on CI runners. */
async function mapWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  const runners = Array.from({ length: Math.max(1, Math.min(limit, queue.length)) }, async () => {
    while (queue.length) {
      const item = queue.shift();
      if (item !== undefined) await worker(item);
    }
  });
  await Promise.all(runners);
}

function readArtifact(path: string): ShareholdingArtifact {
  if (!existsSync(path)) {
    return {
      generatedAt: new Date(0).toISOString(),
      sources: { shareholding: 'https://www.screener.in', pledge: 'https://ticker.finology.in' },
      count: 0,
      data: {},
    };
  }
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as ShareholdingArtifact;
    if (parsed?.data && typeof parsed.data === 'object') return parsed;
  } catch {
    // fall through to a fresh artifact
  }
  return {
    generatedAt: new Date(0).toISOString(),
    sources: { shareholding: 'https://www.screener.in', pledge: 'https://ticker.finology.in' },
    count: 0,
    data: {},
  };
}

interface AnalysisStock {
  symbol: string;
  marketCap?: number | null;
}

function selectSymbols(artifact: ShareholdingArtifact): string[] {
  const explicit = process.env.SHAREHOLDING_SYMBOLS?.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (explicit && explicit.length) return explicit;

  const batch = Number(process.env.SHAREHOLDING_BATCH ?? 80);
  const staleDays = Number(process.env.SHAREHOLDING_STALE_DAYS ?? 30);
  const cutoff = Date.now() - staleDays * 86_400_000;
  const analysisPath = join(process.cwd(), 'frontend', 'public', 'analysis.json');
  if (!existsSync(analysisPath)) return [];

  const analysis = JSON.parse(readFileSync(analysisPath, 'utf8')) as { stocks?: Record<string, AnalysisStock> };
  return Object.values(analysis.stocks ?? {})
    .map((stock) => stock.symbol)
    .filter((symbol) => {
      const existing = artifact.data[symbol];
      if (!existing) return true;
      const fetched = Date.parse(existing.fetchedAt);
      return !Number.isFinite(fetched) || fetched < cutoff;
    })
    .sort((a, b) => {
      const capA = analysis.stocks?.[a]?.marketCap ?? 0;
      const capB = analysis.stocks?.[b]?.marketCap ?? 0;
      return capB - capA;
    })
    .slice(0, Number.isFinite(batch) && batch > 0 ? batch : 80);
}

async function main(): Promise<void> {
  const publicDir = join(process.cwd(), 'frontend', 'public');
  const outPath = join(publicDir, 'shareholding.json');
  const artifact = readArtifact(outPath);
  const symbols = selectSymbols(artifact);

  if (!symbols.length) {
    console.log('shareholding: nothing to refresh');
    return;
  }

  const concurrency = Math.max(1, Math.min(6, Number(process.env.SHAREHOLDING_CONCURRENCY ?? 3)));
  console.log(`shareholding: refreshing ${symbols.length} symbols (concurrency ${concurrency})`);
  let updated = 0;
  let failed = 0;

  await mapWithConcurrency(symbols, concurrency, async (symbol) => {
    const screenerUrl = `https://www.screener.in/company/${encodeURIComponent(symbol)}/consolidated/`;
    const finologyUrl = `https://ticker.finology.in/company/${encodeURIComponent(symbol)}`;
    try {
      // Screener and Finology are different hosts; fetch them in parallel to
      // keep the 60-symbol nightly batch inside the job timeout.
      const [screenerResult, finologyResult] = await Promise.allSettled([
        fetchHtml(screenerUrl),
        fetchHtml(finologyUrl),
      ]);
      if (screenerResult.status !== 'fulfilled') throw new Error(screenerResult.reason?.message ?? 'screener failed');
      const html = screenerResult.value;
      const parsed = parseScreenerShareholding(html);
      if (!parsed) throw new Error('shareholding table not found');

      let pledge: number | null = null;
      let pledgeAsOf: string | null = null;
      if (finologyResult.status === 'fulfilled') {
        const parsedPledge = parseFinologyPledge(finologyResult.value);
        pledge = parsedPledge.pledge;
        pledgeAsOf = parsedPledge.asOf;
      } else {
        console.warn(`shareholding: ${symbol} pledge unavailable (${(finologyResult.reason as Error)?.message ?? 'failed'})`);
      }

      artifact.data[symbol] = {
        symbol,
        ...parsed,
        pledge,
        pledgeAsOf,
        ratios: parseScreenerRatios(html),
        fetchedAt: new Date().toISOString(),
        sources: { shareholding: screenerUrl, pledge: finologyUrl },
      };
      updated += 1;
      console.log(
        `shareholding: ${symbol} promoter=${parsed.promoter ?? '?'} fii=${parsed.fii ?? '?'} dii=${parsed.dii ?? '?'} pledge=${pledge ?? '?'} (${parsed.asOf})`,
      );
    } catch (error) {
      failed += 1;
      console.warn(`shareholding: ${symbol} failed (${(error as Error).message})`);
    }
    await sleep(Number(process.env.SHAREHOLDING_GAP_MS ?? 200));
  });

  artifact.generatedAt = new Date().toISOString();
  artifact.count = Object.keys(artifact.data).length;
  const tmp = `${outPath}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, outPath);
  console.log(`shareholding: updated=${updated} failed=${failed} total=${artifact.count}`);
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
