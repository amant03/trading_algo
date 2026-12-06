/**
 * Company-profile collector.
 *
 * Fetches the public company page for every covered symbol and keeps the
 * profile that drives the Overview About card. Many pages leave the short
 * "Brief about" block empty but still publish a full company-profile article,
 * so the shared parser accepts the standard business overview, the article,
 * or the opening description.
 *
 * Symbols with no usable profile are recorded in `missing` so the next run
 * can focus on them. Fetches are unauthenticated, cookie-free and paced under
 * the free reader's rate limit.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFinologyNote } from '../../frontend/api/macro.ts';

interface ProfileEntry {
  symbol: string;
  html: string;
  summaryHtml: string;
  briefHtml: string;
  sourceUrl: string;
  asOf: string;
  fetchedAt: string;
}

interface ProfileArtifact {
  generatedAt: string;
  sources: { profile: string };
  count: number;
  missing: string[];
  checked: Record<string, string>;
  data: Record<string, ProfileEntry>;
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const BASE = 'https://ticker.finology.in/company/';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readerMarkdown(symbol: string): Promise<string | null> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(`https://r.jina.ai/${BASE}${encodeURIComponent(symbol)}`, {
        headers: { 'User-Agent': UA, Accept: 'text/plain' },
        signal: AbortSignal.timeout(25_000),
      });
      if (res.status === 429) {
        await sleep(4_000 + attempt * 4_000);
        continue;
      }
      if (!res.ok) return null;
      const markdown = await res.text();
      return markdown.length > 1_000 ? markdown : null;
    } catch {
      await sleep(2_000);
    }
  }
  return null;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const size = Math.max(1, Math.min(limit, items.length));
  const workers = Array.from({ length: size }, async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      out[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return out;
}

function readArtifact(path: string): ProfileArtifact {
  if (existsSync(path)) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8')) as ProfileArtifact;
      if (parsed?.data && typeof parsed.data === 'object') {
        return {
          generatedAt: parsed.generatedAt ?? new Date(0).toISOString(),
          sources: parsed.sources ?? { profile: 'https://ticker.finology.in' },
          count: parsed.count ?? Object.keys(parsed.data).length,
          missing: Array.isArray(parsed.missing) ? parsed.missing : [],
          checked: parsed.checked && typeof parsed.checked === 'object' ? parsed.checked : {},
          data: parsed.data,
        };
      }
    } catch {
      // fall through to a fresh artifact
    }
  }
  return {
    generatedAt: new Date(0).toISOString(),
    sources: { profile: 'https://ticker.finology.in' },
    count: 0,
    missing: [],
    checked: {},
    data: {},
  };
}

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

interface AnalysisLike {
  stocks?: Record<string, { symbol?: string; marketCap?: number | null }>;
}

interface UniverseLike {
  liquid?: string[];
}

function selectSymbols(artifact: ProfileArtifact): string[] {
  const explicit = process.env.FINOLOGY_PROFILES_SYMBOLS?.split(',')
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean);
  if (explicit && explicit.length) return explicit;

  const batch = Number(process.env.FINOLOGY_PROFILES_BATCH ?? 300);
  const staleDays = Number(process.env.FINOLOGY_PROFILES_STALE_DAYS ?? 14);
  const cutoff = Date.now() - staleDays * 86_400_000;

  const rank = new Map<string, number>();
  const analysis = readJson<AnalysisLike>(join(process.cwd(), 'frontend', 'public', 'analysis.json'));
  for (const stock of Object.values(analysis?.stocks ?? {})) {
    const symbol = String(stock.symbol ?? '').trim().toUpperCase();
    if (!symbol) continue;
    rank.set(symbol, Number(stock.marketCap ?? 0) || 0);
  }

  const universe = readJson<UniverseLike>(join(process.cwd(), 'frontend', 'public', 'universe.json'));
  for (const raw of universe?.liquid ?? []) {
    const symbol = String(raw).trim().toUpperCase();
    if (symbol && !rank.has(symbol)) rank.set(symbol, 0);
  }

  return [...rank.entries()]
    .filter(([symbol]) => {
      const last = artifact.data[symbol]?.fetchedAt ?? artifact.checked[symbol];
      if (!last) return true;
      const at = Date.parse(last);
      return !Number.isFinite(at) || at < cutoff;
    })
    .sort((a, b) => b[1] - a[1])
    .map(([symbol]) => symbol)
    .slice(0, Number.isFinite(batch) && batch > 0 ? batch : 300);
}

async function main(): Promise<void> {
  const publicDir = join(process.cwd(), 'frontend', 'public');
  const outPath = join(publicDir, 'company-profiles.json');
  const artifact = readArtifact(outPath);
  const symbols = selectSymbols(artifact);

  if (!symbols.length) {
    console.log('finology-profiles: nothing to refresh');
    return;
  }

  const concurrency = Number(process.env.FINOLOGY_PROFILES_CONCURRENCY ?? 1);
  const gapMs = Number(process.env.FINOLOGY_PROFILES_GAP_MS ?? 3000);
  console.log(`finology-profiles: refreshing ${symbols.length} symbols (concurrency ${concurrency})`);

  let updated = 0;
  let empty = 0;
  const missing = new Set(artifact.missing);

  await mapLimit(symbols, concurrency, async (symbol) => {
    const checkedAt = new Date().toISOString();
    try {
      const markdown = await readerMarkdown(symbol);
      const note = markdown ? buildFinologyNote(symbol, markdown) : null;
      artifact.checked[symbol] = checkedAt;
      if (!note) {
        empty += 1;
        if (!artifact.data[symbol]) missing.add(symbol);
        console.log(`finology-profiles: ${symbol} empty`);
      } else {
        artifact.data[symbol] = {
          symbol,
          html: note.html,
          summaryHtml: note.summaryHtml,
          briefHtml: note.briefHtml,
          sourceUrl: `https://ticker.finology.in/company/${symbol}`,
          asOf: note.asOf,
          fetchedAt: checkedAt,
        };
        missing.delete(symbol);
        updated += 1;
        console.log(`finology-profiles: ${symbol} ok about=${note.summaryHtml.replace(/<[^>]+>/g, '').length}`);
      }
    } catch (error) {
      empty += 1;
      if (!artifact.data[symbol]) missing.add(symbol);
      console.warn(`finology-profiles: ${symbol} failed (${(error as Error).message})`);
    }
    await sleep(Number.isFinite(gapMs) && gapMs > 0 ? gapMs : 3000);
  });

  artifact.generatedAt = new Date().toISOString();
  artifact.count = Object.keys(artifact.data).length;
  artifact.missing = [...missing].sort();
  const tmp = `${outPath}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, outPath);
  console.log(
    `finology-profiles: updated=${updated} empty=${empty} total=${artifact.count} missing=${artifact.missing.length} size=${(
      JSON.stringify(artifact).length / 1024
    ).toFixed(0)} KB`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
