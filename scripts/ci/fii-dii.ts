// FII/DII activity — daily institutional flows from official + credible
// compiled sources (no keys needed):
//   * NSDL (official FPI monitor): daily equity buy/sell/net, ₹ cr + $m
//     https://www.fpi.nsdl.co.in/web/Reports/Latest.aspx
//   * Moneycontrol (compiled from NSE): FII/DII cash-market net + FII
//     index/stock futures & options, embedded in page __NEXT_DATA__
// NSE's own API/CSV endpoints are bot-blocked (verified 2026-09); the two
// sources above are the working, attributable pair.
//
// Writes: frontend/public/fii-dii.json (last 30 sessions, carried forward)
//   { generatedAt, sources, days: [{ date, fDate, fiiCash, diiCash,
//     fiiIdxFut, fiiIdxOpt, fiiStkFut, fiiStkOpt, fpiEquityBuy,
//     fpiEquitySell, fpiEquityNet, fpiEquityNetUsd }] }  (₹ cr unless noted)
//
// Run: npx tsx scripts/ci/fii-dii.ts

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

const PUB = join(process.cwd(), 'frontend', 'public');
const OUT = join(PUB, 'fii-dii.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

/** Unique query per run so a CDN edge copy can never pin the source pages. */
function bust(url: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}_=${Date.now()}`;
}

const SOURCE_HEADERS = {
  'User-Agent': UA,
  Accept: 'text/html',
  'Cache-Control': 'no-cache, no-store',
  Pragma: 'no-cache',
};

interface FlowDay {
  date: string; // YYYY-MM-DD
  fDate: string;
  fiiCash: number | null;
  diiCash: number | null;
  fiiIdxFut: number | null;
  fiiIdxOpt: number | null;
  fiiStkFut: number | null;
  fiiStkOpt: number | null;
  fpiEquityBuy: number | null;
  fpiEquitySell: number | null;
  fpiEquityNet: number | null;
  fpiEquityNetUsd: number | null;
}

const mcNum = (v: unknown): number | null => {
  if (typeof v !== 'number') {
    if (typeof v !== 'string') return null;
    const n = Number(v.replace(/,/g, ''));
    return isFinite(n) ? n : null;
  }
  return isFinite(v) ? v : null;
};

const nsdlNum = (s: string): number | null => {
  const t = s.trim();
  const neg = /^\(.*\)$/.test(t);
  const n = Number(t.replace(/[(),]/g, ''));
  return isFinite(n) ? (neg ? -n : n) : null;
};

const isoOf = (d: string): string => {
  // "25-Sep-2026" -> "2026-09-25"
  const m = d.match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/);
  if (!m) return d;
  const months: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  return `${m[3]}-${months[m[2].toLowerCase()] ?? '01'}-${m[1]}`;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "2026-12-08" -> "Tue 08 Dec, 2026". Calendar date, not a clock time. */
export function sessionLabel(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? 'Sun';
  return `${weekday} ${String(day).padStart(2, '0')} ${MONTHS[month - 1] ?? 'Jan'}, ${year}`;
}

function isSessionLabel(value: string): boolean {
  return /^[A-Za-z]{3} \d{2} [A-Za-z]{3}, \d{4}$/.test(value);
}

async function fetchNsdl(): Promise<{ date: string; buy: number | null; sell: number | null; net: number | null; netUsd: number | null }[]> {
  const out: { date: string; buy: number | null; sell: number | null; net: number | null; netUsd: number | null }[] = [];
  try {
    const res = await fetch(bust('https://www.fpi.nsdl.co.in/web/Reports/Latest.aspx'), {
      headers: SOURCE_HEADERS,
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return out;
    const t = await res.text();
    const cells = [...t.matchAll(/<td[^>]*>([^<>]{1,60})<\/td>/g)].map((m) => m[1].trim()).filter(Boolean);
    for (let i = 0; i < cells.length; i++) {
      if (!/^\d{2}-[A-Za-z]{3}-\d{4}$/.test(cells[i])) continue;
      const date = isoOf(cells[i]);
      // Find "Equity" + "Stock Exchange" within the next few cells.
      for (let j = i + 1; j < Math.min(i + 6, cells.length); j++) {
        if (cells[j] === 'Equity' && cells[j + 1] === 'Stock Exchange') {
          out.push({
            date,
            buy: nsdlNum(cells[j + 2] ?? ''),
            sell: nsdlNum(cells[j + 3] ?? ''),
            net: nsdlNum(cells[j + 4] ?? ''),
            netUsd: nsdlNum(cells[j + 5] ?? ''),
          });
          break;
        }
      }
    }
  } catch {
    // NSDL unreachable — Moneycontrol leg still covers FII/DII cash
  }
  return out;
}

interface McRow {
  date?: string;
  fDate?: string;
  fiiCM?: string | number;
  diiCM?: string | number;
  fiiIdxFut?: string | number;
  fiiIdxOpt?: string | number;
  fiiStkFut?: string | number;
  fiiStkOpt?: string | number;
}

async function fetchEmbeddedRows(url: string): Promise<Record<string, unknown>[]> {
  try {
    const res = await fetch(bust(url), {
      headers: SOURCE_HEADERS,
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return [];
    const t = await res.text();
    const m = t.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s);
    if (!m) return [];
    const j = JSON.parse(m[1]) as Record<string, unknown>;
    const stack: unknown[] = [j?.props];
    while (stack.length) {
      const cur = stack.pop() as Record<string, unknown> | null;
      if (!cur || typeof cur !== 'object') continue;
      for (const [k, v] of Object.entries(cur)) {
        if ((k === 'fiiDiiData' || k === 'fiiDiiChartData') && Array.isArray(v) && v.length) return v as Record<string, unknown>[];
        if (v && typeof v === 'object') stack.push(v);
      }
    }
  } catch {
    // That Moneycontrol page is unreachable — the other leg may still have rows.
  }
  return [];
}

/** Cash + F&O from the legacy activity page. */
async function fetchMoneycontrol(): Promise<McRow[]> {
  return fetchEmbeddedRows('https://www.moneycontrol.com/stocks/marketstats/fii_dii_activity/index.php') as Promise<McRow[]>;
}

/** Cash nets from the current FII/DII cash page. This is often a day ahead of the F&O table. */
async function fetchMoneycontrolCash(): Promise<Record<string, unknown>[]> {
  return fetchEmbeddedRows('https://www.moneycontrol.com/markets/fii-dii-data/cash/');
}

function blankDay(date: string, fDate?: string): FlowDay {
  return {
    date,
    fDate: fDate && isSessionLabel(fDate) ? fDate : sessionLabel(date),
    fiiCash: null,
    diiCash: null,
    fiiIdxFut: null,
    fiiIdxOpt: null,
    fiiStkFut: null,
    fiiStkOpt: null,
    fpiEquityBuy: null,
    fpiEquitySell: null,
    fpiEquityNet: null,
    fpiEquityNetUsd: null,
  };
}

function labelOf(date: string, fDate: unknown): string {
  return typeof fDate === 'string' && isSessionLabel(fDate) ? fDate : sessionLabel(date);
}

async function main(): Promise<void> {
  const [nsdl, mc, cash] = await Promise.all([fetchNsdl(), fetchMoneycontrol(), fetchMoneycontrolCash()]);
  console.log(`fii-dii: NSDL ${nsdl.length} days · Moneycontrol ${mc.length} rows · cash page ${cash.length} rows`);
  if (!nsdl.length && !mc.length && !cash.length) {
    if (existsSync(OUT)) {
      // Do not restamp a carried-forward file as freshly generated when every
      // source failed — otherwise staleness is invisible to data-health.
      console.warn('fii-dii: all sources returned no rows — keeping previous artifact');
      return;
    }
    throw new Error('all FII/DII sources returned no rows');
  }

  const byDate = new Map<string, FlowDay>();
  // Carry previous sessions forward (both feeds are short-window).
  try {
    if (existsSync(OUT)) {
      const prev = JSON.parse(readFileSync(OUT, 'utf8')) as { days?: FlowDay[] };
      for (const d of prev.days ?? []) {
        if (d?.date) byDate.set(d.date, d);
      }
    }
  } catch {
    // start fresh
  }
  for (const r of mc) {
    if (!r.date) continue;
    const cur = byDate.get(r.date) ?? blankDay(r.date, r.fDate);
    cur.fDate = labelOf(r.date, r.fDate ?? cur.fDate);
    cur.fiiCash = mcNum(r.fiiCM) ?? cur.fiiCash;
    cur.diiCash = mcNum(r.diiCM) ?? cur.diiCash;
    cur.fiiIdxFut = mcNum(r.fiiIdxFut) ?? cur.fiiIdxFut;
    cur.fiiIdxOpt = mcNum(r.fiiIdxOpt) ?? cur.fiiIdxOpt;
    cur.fiiStkFut = mcNum(r.fiiStkFut) ?? cur.fiiStkFut;
    cur.fiiStkOpt = mcNum(r.fiiStkOpt) ?? cur.fiiStkOpt;
    byDate.set(r.date, cur);
  }
  for (const r of cash) {
    const date = typeof r.date === 'string' ? r.date : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const cur = byDate.get(date) ?? blankDay(date, typeof r.fDate === 'string' ? r.fDate : undefined);
    cur.fDate = isSessionLabel(cur.fDate) ? cur.fDate : labelOf(date, r.fDate);
    const fiiNet = mcNum(r.fiiNet);
    const diiNet = mcNum(r.diiNet);
    if (fiiNet !== null) cur.fiiCash = fiiNet;
    if (diiNet !== null) cur.diiCash = diiNet;
    byDate.set(date, cur);
  }
  for (const r of nsdl) {
    const cur = byDate.get(r.date) ?? blankDay(r.date);
    cur.fpiEquityBuy = r.buy ?? cur.fpiEquityBuy;
    cur.fpiEquitySell = r.sell ?? cur.fpiEquitySell;
    cur.fpiEquityNet = r.net ?? cur.fpiEquityNet;
    cur.fpiEquityNetUsd = r.netUsd ?? cur.fpiEquityNetUsd;
    cur.fDate = isSessionLabel(cur.fDate) ? cur.fDate : sessionLabel(r.date);
    byDate.set(r.date, cur);
  }

  const days = [...byDate.values()]
    .filter((d) => d.fiiCash != null || d.diiCash != null || d.fpiEquityNet != null)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(-30);

  mkdirSync(PUB, { recursive: true });
  writeFileSync(
    OUT,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      sources: { nsdl: 'NSDL FPI Monitor (official)', moneycontrol: 'Moneycontrol FII/DII activity (compiled from NSE)' },
      currency: 'INR cr',
      days,
    }),
  );
  const latest = [...days].reverse().find((day) => day.fiiCash != null || day.diiCash != null) ?? days[days.length - 1];
  console.log(
    `fii-dii: ${days.length} sessions -> ${OUT}` +
      (latest ? ` · latest cash ${latest.date}: FII ${latest.fiiCash ?? '—'} / DII ${latest.diiCash ?? '—'}` : ''),
  );
}

main().catch((e) => {
  console.error('fii-dii failed:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
