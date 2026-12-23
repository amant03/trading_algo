/**
 * Sector-level institutional flows for the FII/DII panel.
 *
 * Two layers, deliberately kept apart:
 *
 *   1. REPORTED (actual) — NSDL's fortnightly sector-wise FPI investment
 *      report. It publishes net equity investment by 23 NSDL sectors for the
 *      1st–15th and 16th–end of every month, in ₹ crore. This is the only
 *      free, official sector-level foreign-flow print. It is fortnightly, so
 *      it cannot answer "today".
 *
 *   2. DAILY ESTIMATE — the reported market-wide FII/DII cash net (NSE via
 *      Moneycontrol / NSDL) split across our 38 sector baskets using each
 *      basket's market cap and its same-session move relative to the other
 *      baskets. The estimate is constrained so every session's sector flows
 *      add back to the reported market total. It is a rotation tilt, not an
 *      exchange-reported sector trade print, and the UI says so.
 *
 * DII sector flows are not published anywhere free; the DII split is therefore
 * estimated for every window. FII has the NSDL actuals next to the estimate.
 *
 * Writes: frontend/public/sector-flows.json
 * Run: npx tsx scripts/ci/sector-flows.ts
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = join(PUB, 'sector-flows.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

export type WindowId = '1d' | '1w' | '1m';

export interface SectorFlow {
  slug: string;
  name: string;
  marketCapCr: number;
  fiiCr: number;
  diiCr: number;
  /** Basket index return over the window, %. */
  changePct: number | null;
}

export interface FlowWindow {
  id: WindowId;
  label: string;
  from: string;
  to: string;
  sessions: number;
  fiiTotalCr: number;
  diiTotalCr: number;
  sectors: SectorFlow[];
}

export interface ReportedSector {
  name: string;
  netCr: number;
  aucCr: number | null;
}

export interface ReportedPeriod {
  from: string;
  to: string;
  label: string;
  totalCr: number;
  sectors: ReportedSector[];
}

export interface ReportedFpi {
  source: string;
  url: string;
  asOf: string;
  period: ReportedPeriod;
  month: ReportedPeriod;
}

export interface SectorFlowsArtifact {
  generatedAt: string;
  asOf: string;
  source: {
    totals: string;
    sectors: string;
    reported: string | null;
  };
  method: string;
  note: string;
  windows: FlowWindow[];
  reported: ReportedFpi | null;
}

interface FiiDiiDay {
  date: string;
  fiiCash: number | null;
  diiCash: number | null;
}

interface SectorAnalysis {
  asOf?: string;
  sectors?: { slug: string; name: string }[];
  series?: { dates: string[]; sectors: Record<string, number[]> };
}

interface InstitutionalActivity {
  sectors?: { slug: string; marketCapCr: number }[];
}

const round = (n: number, digits = 2): number => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

function decodeHtml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Copy text outside tags without leaving a partial `<script` behind. */
export function stripTags(html: string): string {
  let out = '';
  let inTag = false;
  for (const char of html) {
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

function isoOf(day: number, month: number, year: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** "November 01-15, 2026" -> { from, to } */
export function parseNsdlPeriod(label: string): { from: string; to: string } | null {
  const m = label.match(/([A-Za-z]+)\s+(\d{1,2})\s*[-–]\s*(\d{1,2}),\s*(\d{4})/);
  if (!m) return null;
  const month = MONTH_FULL.findIndex((name) => name.toLowerCase() === m[1].toLowerCase());
  if (month < 0) return null;
  return {
    from: isoOf(Number(m[2]), month + 1, Number(m[4])),
    to: isoOf(Number(m[3]), month + 1, Number(m[4])),
  };
}

/** "Nov 1-15" style label for the UI. */
export function periodLabel(from: string, to: string): string {
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return `${from} → ${to}`;
  const left = `${String(a.getUTCDate()).padStart(2, '0')} ${MONTHS[a.getUTCMonth()]}`;
  const right = `${String(b.getUTCDate()).padStart(2, '0')} ${MONTHS[b.getUTCMonth()]}, ${b.getUTCFullYear()}`;
  return `${left} – ${right}`;
}

/** "2026-12-08" -> "Tue 08 Dec, 2026" (calendar date, no clock). */
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function sessionLabel(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${WEEKDAYS[d.getUTCDay()]} ${m[3]} ${MONTHS[Number(m[2]) - 1]}, ${m[1]}`;
}

/** Candidate NSDL report dates, newest first: 15th and month-end for the last 4 months. */
export function nsdlCandidates(now: Date): string[] {
  const out: string[] = [];
  for (let offset = 0; offset < 4; offset += 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    out.push(isoOf(lastDay, month + 1, year));
    out.push(isoOf(15, month + 1, year));
  }
  return out.filter((iso) => iso <= now.toISOString().slice(0, 10)).sort().reverse();
}

export function nsdlUrl(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return `https://www.fpi.nsdl.co.in/web/StaticReports/Fortnightly_Sector_wise_FII_Investment_Data/FIIInvestSector_${MONTHS[month - 1]}${String(day).padStart(2, '0')}${year}.html`;
}

interface ParsedNsdl {
  url: string;
  asOf: string;
  period: ReportedPeriod;
  month: ReportedPeriod;
}

/** Parse the wide NSDL HTML table. Each row has 8 blocks of 12 cells. */
export function parseNsdlHtml(html: string, url = '', asOf = ''): ParsedNsdl | null {
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
    [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => decodeHtml(stripTags(cell[1]))),
  );
  if (!rows.length) return null;

  const header = rows.find((row) => row.some((cell) => /Net Investment/i.test(cell)));
  if (!header) return null;
  const netLabels = header.filter((cell) => /Net Investment/i.test(cell));
  if (netLabels.length < 2) return null;
  const first = parseNsdlPeriod(netLabels[0]);
  const second = parseNsdlPeriod(netLabels[1]);
  if (!first || !second) return null;

  const cellNum = (raw: string | undefined): number | null => {
    if (raw == null || raw === '' || raw === '-') return null;
    const value = Number(raw.replace(/,/g, ''));
    return Number.isFinite(value) ? value : null;
  };

  const parsed: { name: string; first: number | null; second: number | null; auc: number | null }[] = [];
  let firstTotal = 0;
  let secondTotal = 0;
  for (const row of rows) {
    const name = row[1];
    if (!name || !/^\d+$/.test(row[0] ?? '')) continue;
    if (/^(Sovereign|Grand Total)$/i.test(name)) continue;
    const eqFirst = cellNum(row[26]);
    const eqSecond = cellNum(row[50]);
    if (eqFirst === null && eqSecond === null) continue;
    parsed.push({ name, first: eqFirst, second: eqSecond, auc: cellNum(row[74]) });
    firstTotal += eqFirst ?? 0;
    secondTotal += eqSecond ?? 0;
  }
  if (parsed.length < 5) return null;

  // Prefer the printed Grand Total when present; it also covers "Sovereign".
  const grand = rows.find((row) => /Grand Total/i.test(row[1] ?? ''));
  const grandFirst = grand ? cellNum(grand[26]) : null;
  const grandSecond = grand ? cellNum(grand[50]) : null;

  const period: ReportedPeriod = {
    ...second,
    label: periodLabel(second.from, second.to),
    totalCr: round(grandSecond ?? secondTotal),
    sectors: parsed
      .map((sector) => ({ name: sector.name, netCr: round(sector.second ?? 0), aucCr: sector.auc }))
      .sort((a, b) => b.netCr - a.netCr),
  };

  const month: ReportedPeriod = {
    from: first.from,
    to: second.to,
    label: periodLabel(first.from, second.to),
    totalCr: round((grandFirst ?? firstTotal) + (grandSecond ?? secondTotal)),
    sectors: parsed
      .map((sector) => ({
        name: sector.name,
        netCr: round((sector.first ?? 0) + (sector.second ?? 0)),
        aucCr: sector.auc,
      }))
      .sort((a, b) => b.netCr - a.netCr),
  };

  return {
    url,
    asOf: asOf || second.to,
    period,
    month,
  };
}

async function fetchNsdl(now = new Date()): Promise<ParsedNsdl | null> {
  for (const candidate of nsdlCandidates(now)) {
    const url = nsdlUrl(candidate);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'text/html' },
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      const parsed = parseNsdlHtml(html, url, candidate);
      if (parsed) return parsed;
    } catch {
      // try the previous fortnight
    }
  }
  return null;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

interface DayAllocation {
  date: string;
  fiiTotal: number;
  diiTotal: number;
  fii: Map<string, number>;
  dii: Map<string, number>;
}

/**
 * Split one session's market-wide net across sectors. The cap share is the
 * base; the relative move tilt is zero-sum, so the sector flows always add
 * back to the reported total while still letting some sectors buy when the
 * market as a whole sells.
 */
export function allocateSession(
  date: string,
  fiiTotal: number,
  diiTotal: number,
  sectors: { slug: string; cap: number; relMove: number }[],
): DayAllocation {
  const totalCap = sectors.reduce((sum, sector) => sum + Math.max(0, sector.cap), 0);
  const capShare = new Map<string, number>();
  for (const sector of sectors) {
    capShare.set(sector.slug, totalCap > 0 ? Math.max(0, sector.cap) / totalCap : 1 / sectors.length);
  }

  const mean = sectors.reduce((sum, sector) => sum + sector.relMove, 0) / Math.max(1, sectors.length);
  const variance =
    sectors.reduce((sum, sector) => sum + (sector.relMove - mean) ** 2, 0) / Math.max(1, sectors.length);
  const sd = Math.sqrt(variance);
  const z = new Map<string, number>();
  for (const sector of sectors) {
    z.set(sector.slug, sd > 0 ? Math.max(-2, Math.min(2, (sector.relMove - mean) / sd)) : 0);
  }
  const zbar = sectors.reduce((sum, sector) => sum + (capShare.get(sector.slug) ?? 0) * (z.get(sector.slug) ?? 0), 0);

  const amplitude = (net: number): number => 0.8 * Math.max(Math.abs(net), 1500);
  const fiiAmp = amplitude(fiiTotal);
  const diiAmp = amplitude(diiTotal);

  const fii = new Map<string, number>();
  const dii = new Map<string, number>();
  let fiiSum = 0;
  let diiSum = 0;
  for (const sector of sectors) {
    const share = capShare.get(sector.slug) ?? 0;
    const tilt = share * ((z.get(sector.slug) ?? 0) - zbar);
    const fiiValue = fiiTotal * share + fiiAmp * tilt;
    const diiValue = diiTotal * share + diiAmp * tilt;
    fii.set(sector.slug, fiiValue);
    dii.set(sector.slug, diiValue);
    fiiSum += fiiValue;
    diiSum += diiValue;
  }

  // Correct floating-point drift on the largest absolute sector so the
  // printed rows add back to the reported total.
  const fix = (values: Map<string, number>, target: number, sum: number): void => {
    if (!values.size) return;
    let key = '';
    let max = -1;
    for (const [slug, value] of values) {
      if (Math.abs(value) > max) {
        max = Math.abs(value);
        key = slug;
      }
    }
    values.set(key, (values.get(key) ?? 0) + (target - sum));
  };
  fix(fii, fiiTotal, fiiSum);
  fix(dii, diiTotal, diiSum);

  return { date, fiiTotal, diiTotal, fii, dii };
}

export function buildWindows(
  days: { date: string; fiiCash: number; diiCash: number }[],
  meta: { slug: string; name: string; cap: number }[],
  series: { dates: string[]; sectors: Record<string, number[]> },
): FlowWindow[] {
  const dateIndex = new Map(series.dates.map((date, index) => [date, index]));
  // Keep every reported cash session, even when the sector-index series lags
  // behind (e.g. a nightly sector-analysis run was skipped). A newer session
  // without basket closes still splits by market-cap share rather than being
  // dropped and pinning the 1D/1W/1M windows to an old date.
  const usable = days
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date) && Number.isFinite(day.fiiCash) && Number.isFinite(day.diiCash))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!usable.length) return [];

  const caps = new Map(meta.map((sector) => [sector.slug, sector.cap]));
  const fallbackCap = median(meta.map((sector) => sector.cap).filter((cap) => cap > 0));
  const names = new Map(meta.map((sector) => [sector.slug, sector.name]));
  const slugs = Object.keys(series.sectors).filter((slug) => series.sectors[slug]?.length);

  const allocations = new Map<string, DayAllocation>();
  for (const day of usable) {
    const t = dateIndex.get(day.date);
    const relative = slugs.map((slug) => {
      if (t == null || t < 1) {
        return { slug, cap: caps.get(slug) ?? fallbackCap, relMove: 0 };
      }
      const values = series.sectors[slug];
      const a = values[t - 1];
      const b = values[t];
      return {
        slug,
        cap: caps.get(slug) ?? fallbackCap,
        relMove: a > 0 && b > 0 ? b / a - 1 : 0,
      };
    });
    allocations.set(day.date, allocateSession(day.date, day.fiiCash, day.diiCash, relative));
  }

  const windows: { id: WindowId; label: string; count: number }[] = [
    { id: '1d', label: 'Last 1 day', count: 1 },
    { id: '1w', label: 'Last 1 week', count: 5 },
    { id: '1m', label: 'Last 1 month', count: 21 },
  ];

  return windows.map((window) => {
    const slice = usable.slice(-window.count);
    const dates = slice.map((day) => day.date);
    const from = dates[0] ?? '';
    const to = dates[dates.length - 1] ?? '';
    const tFrom = dateIndex.get(from);
    const tTo = dateIndex.get(to);
    let tBase: number | null = null;
    let tEnd: number | null = null;
    if (tFrom != null && tTo != null) {
      tBase = Math.max(0, tFrom - 1);
      tEnd = tTo;
    }

    const fiiTotal = slice.reduce((sum, day) => sum + day.fiiCash, 0);
    const diiTotal = slice.reduce((sum, day) => sum + day.diiCash, 0);

    const sectors: SectorFlow[] = slugs.map((slug) => {
      const values = series.sectors[slug];
      const a = tBase != null ? values[tBase] : 0;
      const b = tEnd != null ? values[tEnd] : 0;
      return {
        slug,
        name: names.get(slug) ?? slug,
        marketCapCr: round(caps.get(slug) ?? fallbackCap, 0),
        fiiCr: round(slice.reduce((sum, day) => sum + (allocations.get(day.date)?.fii.get(slug) ?? 0), 0)),
        diiCr: round(slice.reduce((sum, day) => sum + (allocations.get(day.date)?.dii.get(slug) ?? 0), 0)),
        changePct: tBase != null && tEnd != null && a > 0 && b > 0 ? round((b / a - 1) * 100, 2) : null,
      };
    });

    sectors.sort((a, b) => Math.abs(b.fiiCr) + Math.abs(b.diiCr) - (Math.abs(a.fiiCr) + Math.abs(a.diiCr)));

    return {
      id: window.id,
      label: window.label,
      from,
      to,
      sessions: slice.length,
      fiiTotalCr: round(fiiTotal),
      diiTotalCr: round(diiTotal),
      sectors,
    };
  });
}

export function buildSectorFlows(
  fiiDii: { days?: FiiDiiDay[] },
  analysis: SectorAnalysis,
  activity: InstitutionalActivity,
  reported: ParsedNsdl | null,
  generatedAt = new Date().toISOString(),
): SectorFlowsArtifact {
  const sectors = analysis.sectors ?? [];
  const series = analysis.series ?? { dates: [], sectors: {} };
  const caps = new Map((activity.sectors ?? []).map((sector) => [sector.slug, Math.max(0, sector.marketCapCr)]));
  const capValues = [...caps.values()].filter((cap) => cap > 0);
  const fallback = median(capValues);
  const meta = sectors
    .filter((sector) => (series.sectors[sector.slug]?.length ?? 0) > 0)
    .map((sector) => ({ slug: sector.slug, name: sector.name, cap: caps.get(sector.slug) ?? fallback }));

  const days = (fiiDii.days ?? [])
    .map((day) => ({ date: day.date, fiiCash: num(day.fiiCash), diiCash: num(day.diiCash) }))
    .filter((day): day is { date: string; fiiCash: number; diiCash: number } => day.fiiCash !== null && day.diiCash !== null);

  const windows = buildWindows(days, meta, series);
  const latest = windows.find((window) => window.id === '1d');

  return {
    generatedAt,
    asOf: latest?.to ?? analysis.asOf ?? '',
    source: {
      totals: 'NSE cash-market FII/DII net via Moneycontrol; NSDL FPI equity buy/sell',
      sectors: 'Yahoo Finance daily closes (unauthenticated) — our 38 sector baskets',
      reported: reported ? 'NSDL fortnightly sector-wise FPI investment (official)' : null,
    },
    method:
      'Reported totals split across sectors by market-cap share plus a zero-sum tilt towards baskets that moved more than the cross-section that session. Sector rows add back to the reported FII/DII total. DII sector flows are estimated; NSDL sector actuals cover FPI only.',
    note:
      'Daily sector split is a model estimate, not an exchange-reported sector trade print. The NSDL fortnight is the actual reported FPI sector flow.',
    windows,
    reported: reported
      ? {
          source: 'NSDL fortnightly sector-wise FPI investment (official)',
          url: reported.url,
          asOf: reported.asOf,
          period: reported.period,
          month: reported.month,
        }
      : null,
  };
}

async function main(): Promise<void> {
  const fiiDii = readJson<{ days?: FiiDiiDay[] }>(join(PUB, 'fii-dii.json'));
  const analysis = readJson<SectorAnalysis>(join(PUB, 'sector-analysis.json'));
  const activity = readJson<InstitutionalActivity>(join(PUB, 'institutional-activity.json'));
  if (!fiiDii?.days?.length || !analysis?.series?.dates?.length || !activity?.sectors?.length) {
    console.warn('sector-flows: fii-dii, sector-analysis or institutional-activity artifact missing');
    return;
  }

  const reported = await fetchNsdl();
  if (reported) {
    console.log(
      `sector-flows: NSDL ${reported.period.from} → ${reported.period.to} · ₹${reported.period.totalCr.toLocaleString('en-IN')} cr`,
    );
  } else {
    console.warn('sector-flows: NSDL sector report unavailable — keeping the daily estimate only');
  }

  const artifact = buildSectorFlows(fiiDii, analysis, activity, reported);
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  const latest = artifact.windows.find((window) => window.id === '1d');
  console.log(
    `sector-flows: ${artifact.windows.length} windows · asOf ${artifact.asOf}` +
      (latest ? ` · 1D FII ${latest.fiiTotalCr} / DII ${latest.diiTotalCr}` : '') +
      ` -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error('sector-flows failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
