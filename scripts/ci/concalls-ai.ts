// OpenRouter concall summarisation for companies StockAnalysis.com does not
// cover (or has no transcripts for).
//
// Reads the company's Screener.in concall transcripts (the same PDF links
// concalls.ts uses), asks OpenRouter for a structured summary in the exact
// section shape StockAnalysis's Full Summary uses, and merges the result into
// frontend/public/concalls.json + cc/{SYMBOL}.json with origin "openrouter"
// (or "ai" when the free no-key fallback provider answered).
//
// Env:
//   OPENROUTER_API_KEY   OpenRouter API key (preferred; read from .env too)
//   OPENROUTER_MODEL     model id (default openai/gpt-4o-mini; falls back to openrouter/free)
//   OR_ONLY              comma-separated symbols (targeted, bypass staleness)
//   OR_PER_RUN           max symbols this run (default 10)
//   OR_STALE_DAYS        re-check a symbol after this many days (default 14)
//   OR_QUARTERS          newest transcripts to summarise per symbol (default 2)
//   OR_CONCURRENCY       symbols in flight (default 1)
//   CONCALL_READER=1     use r.jina.ai for Screener/PDF fetches (GitHub runners)
//   OR_NO_FALLBACK=1     do not use the free Pollinations fallback without a key

import dns from 'dns';
dns.setDefaultResultOrder('ipv4first');
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { eventDateFromText, selectConcallDocs, transcriptSlice, type ConcallDoc } from './concall-mine.ts';
import {
  blankEntry,
  mergeCalls,
  mergeConcallEntries,
  type ConcallBriefLike,
  type ConcallEntryLike,
  type ConcallSectionLike,
} from './concall-merge.ts';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const ENGINE_VERSION = 10;
const PUBLIC = join(process.cwd(), 'frontend', 'public');
const OUT_FILE = join(PUBLIC, 'concalls.json');
const CC_DIR = join(PUBLIC, 'cc');
const UNIVERSE_FILE = join(PUBLIC, 'universe.json');
const ANALYSIS_FILE = join(PUBLIC, 'analysis.json');
const READER = 'https://r.jina.ai/';

function envNum(name: string, fallback: number): number {
  const raw = (process.env[name] ?? '').trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
const ONLY = (process.env.OR_ONLY ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const PER_RUN = Math.max(1, Math.floor(envNum('OR_PER_RUN', 10)));
const STALE_DAYS = Math.max(1, envNum('OR_STALE_DAYS', 14));
const QUARTERS = Math.max(1, Math.min(8, Math.floor(envNum('OR_QUARTERS', 2))));
const CONCURRENCY = Math.max(1, Math.min(4, Math.floor(envNum('OR_CONCURRENCY', 1))));
const MAX_CHARS = Math.max(4000, Math.floor(envNum('OR_MAX_CHARS', 12000)));
const NO_FALLBACK = process.env.OR_NO_FALLBACK === '1';
const USE_READER = process.env.CONCALL_READER === '1';
const FREE_CALL_GAP_MS = 46_000;
let lastFreeCallAt = 0;

interface Store {
  generatedAt: string;
  engineVersion: number;
  universe: number;
  coverage: number;
  data: Record<string, ConcallEntryLike>;
  /** Last time each symbol was checked/summarised by this job (root map). */
  aiChecked?: Record<string, string>;
  [key: string]: unknown;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readDotEnvValue(key: string): string {
  try {
    const p = join(process.cwd(), '.env');
    if (!existsSync(p)) return '';
    const line = readFileSync(p, 'utf8').split(/\r?\n/).find((l) => new RegExp(`^\\s*${key}\\s*=`).test(l));
    if (!line) return '';
    return line.replace(new RegExp(`^\\s*${key}\\s*=`), '').trim().replace(/^["']|["']$/g, '');
  } catch {
    return '';
  }
}

function openRouterKey(): string {
  return (process.env.OPENROUTER_API_KEY ?? '').trim() || readDotEnvValue('OPENROUTER_API_KEY');
}

interface Provider {
  kind: 'openrouter' | 'pollinations';
  url: string;
  model: string;
  key?: string;
  label: string;
}

function providers(): Provider[] {
  const out: Provider[] = [];
  const key = openRouterKey();
  if (key) {
    const model = (process.env.OPENROUTER_MODEL ?? '').trim() || 'openai/gpt-4o-mini';
    out.push({ kind: 'openrouter', url: 'https://openrouter.ai/api/v1/chat/completions', model, key, label: `OpenRouter · ${model}` });
    if (model !== 'openrouter/free') {
      out.push({ kind: 'openrouter', url: 'https://openrouter.ai/api/v1/chat/completions', model: 'openrouter/free', key, label: 'OpenRouter free' });
    }
  }
  if (!NO_FALLBACK) {
    out.push({ kind: 'pollinations', url: 'https://text.pollinations.ai/openai', model: (process.env.FREE_AI_MODEL || 'openai-fast').trim(), label: 'Free AI reader' });
  }
  return out;
}

async function chat(provider: Provider, system: string, user: string): Promise<{ text: string; via: string } | { retrySec: number } | { fatalKey: true } | null> {
  try {
    // The free Pollinations endpoint allows one reply every 45 seconds per
    // network; space calls proactively instead of burning retries on 402.
    if (provider.kind === 'pollinations' && lastFreeCallAt) {
      const wait = FREE_CALL_GAP_MS - (Date.now() - lastFreeCallAt);
      if (wait > 0) await sleep(wait);
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (provider.key) headers.Authorization = `Bearer ${provider.key}`;
    if (provider.kind === 'openrouter') {
      headers['HTTP-Referer'] = 'https://frontend-amantiwari201608gmailcoms-projects.vercel.app';
      headers['X-Title'] = 'TradeAlgo concall summariser';
    }
    const body = {
      model: provider.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user.slice(0, MAX_CHARS) },
      ],
      temperature: 0.15,
      max_tokens: provider.kind === 'pollinations' ? 3200 : 2400,
      stream: false,
    };
    const res = await fetch(provider.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(provider.kind === 'openrouter' ? 60000 : 75000),
    });
    if (provider.kind === 'pollinations') lastFreeCallAt = Date.now();
    if (res.status === 401 || res.status === 403) return provider.kind === 'openrouter' ? { fatalKey: true } : null;
    if (res.status === 402 || res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after'));
      let retrySec = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(90, Math.ceil(retryAfter)) : provider.kind === 'pollinations' ? 45 : 20;
      if (!Number.isFinite(retryAfter)) {
        try {
          const body = await res.text();
          const m = body.match(/retry after\s+(\d+)\s*s/i);
          if (m) retrySec = Math.min(90, Number(m[1]) + 1);
        } catch { /* keep default */ }
      }
      return { retrySec };
    }
    if (!res.ok) return null;
    const json = await res.json() as { choices?: { message?: { content?: unknown } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim().length < 20) return null;
    return { text: content, via: provider.label };
  } catch {
    return null;
  }
}

// ---- Screener fetching ------------------------------------------------------

async function fetchText(url: string, timeoutMs = 25000): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function screenerPage(symbol: string): Promise<string | null> {
  const enc = encodeURIComponent(symbol);
  if (!USE_READER) {
    for (const url of [
      `https://www.screener.in/company/${enc}/consolidated/`,
      `https://www.screener.in/company/${enc}/`,
    ]) {
      const html = await fetchText(url, 20000);
      if (html && (html.includes('documents concalls') || html.includes('Annual Report') || html.includes('>Announcements<'))) return html;
      if (html && /class="[^"]*documents\s+concalls/i.test(html)) return html;
    }
  }
  const via = await fetchText(`${READER}https://www.screener.in/company/${enc}/`, 45000);
  if (via && /documents concalls|\[Transcript\]|\[PPT\]|Earnings Call Transcript|Annual Report/i.test(via)) return via;
  return null;
}

function readerText(raw: string): string {
  const cut = raw.indexOf('Markdown Content:');
  return (cut >= 0 ? raw.slice(cut + 'Markdown Content:'.length) : raw).trim();
}

async function fetchTranscriptText(url: string): Promise<string | null> {
  if (!USE_READER) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(45000) });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 10 && buf.length < 12 * 1024 * 1024 && buf.subarray(0, 4).toString() === '%PDF') {
          const parsed = await pdfParse(buf);
          const text = String(parsed.text ?? '').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/[ \t]+/g, ' ').trim();
          if (text.length > 300) return text;
        }
      }
    } catch { /* fall through to reader */ }
  }
  await sleep(1500);
  const raw = await fetchText(`${READER}${url}`, 60000);
  if (!raw) return null;
  const text = readerText(raw).replace(/[ \t]+/g, ' ').trim();
  return text.length > 300 ? text : null;
}

// ---- AI summary parsing -----------------------------------------------------

const SYSTEM_PROMPT = `You are an equity research analyst. Summarise the earnings call transcript for an Indian listed company into a strict JSON object. Use ONLY facts stated in the transcript; never invent numbers, names or guidance. Prefer the company's own reported figures. Reply with JSON only (no markdown, no code fences).

JSON shape:
{
  "tone": "confident" | "cautious" | "mixed",
  "sections": [
    {"heading": "Executive summary", "points": ["..."]},
    {"heading": "Financial highlights", "points": ["..."]},
    {"heading": "Outlook and guidance", "points": ["..."]},
    {"heading": "Segment performance", "points": ["..."]},
    {"heading": "Key financial ratios and metrics", "points": ["..."]},
    {"heading": "Risk factors and uncertainties", "points": ["..."]},
    {"heading": "Significant events and developments", "points": ["..."]},
    {"heading": "Capital allocation and financing", "points": ["..."]},
    {"heading": "Market and industry conditions", "points": ["..."]}
  ]
}
Rules:
- Include only sections that have real content in the transcript; omit empty sections.
- Executive summary: 2-4 bullets of the key quarter takeaways.
- Financial highlights: 3-5 bullets with actual revenue/EBITDA/PAT/margin numbers and YoY/QoQ comparisons when stated.
- Outlook and guidance: management guidance, capex, targets, commissioning timelines (only if stated).
- Key financial ratios and metrics: margins, ARPU, volumes, order book, subscriber counts etc.
- Risk factors and uncertainties: risks, headwinds, declines, delays, litigation, regulatory issues mentioned.
- Keep every section to at most 3 bullets; merge related points.
- Each bullet: one clear sentence, under 22 words, no markdown formatting.
- tone: overall management tone on the call.
- Output must be complete valid JSON under 2500 tokens (close every array and object).`;

/** Complete sections survive a reply cut off mid-JSON by a free-model token
 *  cap: pull out every fully closed {heading, points} object and rebuild the
 *  object. Never invents content — only keeps complete sections. */
function salvageSections(cleaned: string): Record<string, unknown> | null {
  const tone = /"tone"\s*:\s*"(confident|cautious|mixed)"/i.exec(cleaned)?.[1]?.toLowerCase() ?? 'mixed';
  const sections: { heading: string; points: string[] }[] = [];
  const sectionRe = /\{\s*"heading"\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*"points"\s*:\s*\[([\s\S]*?)\]\s*\}/g;
  for (const match of cleaned.matchAll(sectionRe)) {
    let heading = '';
    try {
      heading = JSON.parse(`"${match[1]}"`) as string;
    } catch {
      heading = match[1];
    }
    const points: string[] = [];
    for (const pm of match[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
      try {
        const point = JSON.parse(`"${pm[1]}"`) as string;
        if (point.trim().length >= 8) points.push(point);
      } catch { /* skip malformed string */ }
    }
    if (heading && points.length) sections.push({ heading, points });
  }
  if (!sections.length) return null;
  return { tone, sections };
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0) return null;
  if (end > start) {
    const candidates = [cleaned.slice(start, end + 1), cleaned.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1')];
    for (const c of candidates) {
      try {
        const parsed = JSON.parse(c) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
      } catch { /* try next */ }
    }
  }
  const salvaged = salvageSections(cleaned.slice(start));
  return salvaged;
}

function cleanPoint(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/^\s*[-•*\d.)]+\s*/, '').replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim().slice(0, 420);
}

function normalizeSections(parsed: Record<string, unknown>): ConcallSectionLike[] {
  const out: ConcallSectionLike[] = [];
  const rawSections = Array.isArray(parsed.sections) ? parsed.sections : [];
  for (const raw of rawSections.slice(0, 14)) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as { heading?: unknown; points?: unknown };
    const heading = typeof row.heading === 'string' ? row.heading.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
    if (!heading) continue;
    const pointsRaw = Array.isArray(row.points) ? row.points : typeof row.points === 'string' ? [row.points] : [];
    const points = pointsRaw.map(cleanPoint).filter((p) => p.length >= 8).slice(0, 8);
    if (!points.length) continue;
    out.push({ heading, points });
  }
  // Fallback for a model that answered with top-level keys instead of sections.
  if (!out.length) {
    const exec = Array.isArray(parsed.executiveSummary) ? parsed.executiveSummary.map(cleanPoint).filter(Boolean) : [];
    const summary = typeof parsed.summary === 'string' ? cleanPoint(parsed.summary) : '';
    const points = exec.length ? exec : summary ? [summary] : [];
    if (points.length) out.push({ heading: 'Executive summary', points: points.slice(0, 6) });
  }
  return out;
}

function toneFromText(points: string[]): 'confident' | 'cautious' | 'mixed' {
  const blob = points.join(' ').toLowerCase();
  const cautious = (blob.match(/\b(declin\w*|fell|fall\w*|drop\w*|weak\w*|pressure\w*|risk\w*|uncertain\w*|headwind\w*|slow\w*|delay\w*|shortage\w*|lower|muted|soft\w*)\b/g) ?? []).length;
  const confident = (blob.match(/\b(record\w*|growth|grew|grow\w*|strong\w*|improv\w*|expand\w*|highest|robust|rise|rose|up\s+\d+%|double\w*|margin expansion|healthy)\b/g) ?? []).length;
  if (cautious >= 2 && confident >= 2) return 'mixed';
  if (cautious > confident) return 'cautious';
  if (confident > cautious) return 'confident';
  return 'mixed';
}

function quarterFromCallDate(iso: string | null, period: string | null): string | null {
  let year = 0;
  let month = 0;
  if (iso && /^\d{4}-\d{2}/.test(iso)) {
    year = Number(iso.slice(0, 4));
    month = Number(iso.slice(5, 7));
  } else if (period) {
    const m = period.match(/([A-Za-z]{3})[a-z]*\s+(\d{4})/);
    if (m) {
      const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
      month = months.indexOf(m[1].toLowerCase()) + 1;
      year = Number(m[2]);
    }
  }
  if (!year || !month) return null;
  // Indian result calendar: Jul-Aug calls report the Jun quarter (Q1),
  // Oct-Nov report Sep (Q2), Jan-Feb report Dec (Q3), Apr-May report Mar (Q4).
  let q: number;
  let fyFull: number;
  if (month >= 4 && month <= 5) { q = 4; fyFull = year; }
  else if (month >= 6 && month <= 8) { q = 1; fyFull = year + 1; }
  else if (month >= 9 && month <= 11) { q = 2; fyFull = year + 1; }
  else if (month === 12) { q = 3; fyFull = year + 1; }
  else if (month <= 2) { q = 3; fyFull = year; }
  else { q = 4; fyFull = year - 1; }
  return `Q${q} FY${String(fyFull % 100).padStart(2, '0')}`;
}

function titleSections(raw: unknown): ConcallSectionLike[] {
  if (!raw || typeof raw !== 'object') return [];
  const parsed = raw as Record<string, unknown>;
  const sections = normalizeSections(parsed);
  return sections;
}

function buildCall(
  doc: ConcallDoc,
  transcript: string,
  providerLabel: string,
  isOpenRouter: boolean,
  nowIso: string,
  parsed: Record<string, unknown>,
): ConcallBriefLike | null {
  const sections = titleSections(parsed);
  if (!sections.length) return null;
  const find = (re: RegExp) => sections.find((s) => re.test(s.heading));
  const exec = find(/executive\s+summary/i) ?? sections[0];
  const fin = find(/financial\s+highlights/i);
  const outlookSec = find(/outlook|guidance/i);
  const risksSec = find(/risk|uncertaint/i);
  const allPoints = sections.flatMap((s) => s.points);
  const summary = exec.points.join(' ').slice(0, 1200);
  if (summary.trim().length < 40) return null;
  const eventDate = eventDateFromText(transcript);
  const period = doc.period ?? null;
  const quarter = quarterFromCallDate(eventDate, period);
  const parsedTone = typeof parsed.tone === 'string' && ['confident', 'cautious', 'mixed'].includes(parsed.tone) ? parsed.tone : toneFromText(allPoints);
  const outlook = outlookSec?.points ?? [];
  const risks = risksSec?.points ?? [];
  const financials = fin?.points ?? [];
  return {
    period,
    url: doc.url,
    eventDate,
    summary,
    highlights: (fin?.points ?? exec.points).slice(0, 10),
    ...(financials.length ? { financials } : {}),
    ...(outlook.length ? { outlook } : {}),
    ...(risks.length ? { risks } : {}),
    sections,
    swot: {
      willDo: outlook.slice(0, 6),
      willEndure: [],
      strengths: [],
      weaknesses: [],
      opportunities: [],
      threats: risks.slice(0, 6),
    },
    tone: parsedTone as ConcallBriefLike['tone'],
    kind: doc.kind === 'ppt' ? 'presentation' : 'transcript',
    pptUrl: doc.pptUrl ?? null,
    recUrl: doc.recUrl ?? null,
    source: isOpenRouter ? 'openrouter' : 'ai',
    origin: isOpenRouter ? 'openrouter' : 'ai',
    sourceLabel: isOpenRouter ? `OpenRouter summary (${providerLabel.replace(/^OpenRouter(?: · )?/, '') || 'AI'})` : `Free AI summary (${providerLabel})`,
    quarter,
    updatedAt: nowIso,
  };
}

/** Call the provider chain; honestly disables OpenRouter after an auth failure. */
async function aiSummarise(
  symbol: string,
  period: string | null,
  transcript: string,
  state: { orDisabled: boolean; failures: Record<string, number> },
): Promise<{ parsed: Record<string, unknown>; label: string; isOpenRouter: boolean } | null> {
  // The free Pollinations endpoint rejects prompts over 16,000 characters
  // including system messages; keep the transcript excerpt inside that budget
  // and use the miner's opening + high-signal slice instead of the PDF cover.
  const maxChars = Math.max(3500, Math.min(MAX_CHARS, 15_400 - SYSTEM_PROMPT.length));
  const excerpt = transcriptSlice(transcript, maxChars);
  const user = `Company NSE symbol: ${symbol}\nCall period: ${period ?? 'unknown'}\n\nTranscript (excerpt):\n${excerpt}`;
  for (const provider of providers()) {
    if (provider.kind === 'openrouter' && state.orDisabled) continue;
    for (let attempt = 0; attempt < 3; attempt++) {
      const out = await chat(provider, SYSTEM_PROMPT, user);
      if (out && 'text' in out) {
        const parsed = extractJsonObject(out.text);
        if (parsed) return { parsed, label: out.via, isOpenRouter: provider.kind === 'openrouter' };
        state.failures['bad-json'] = (state.failures['bad-json'] ?? 0) + 1;
        continue;
      }
      if (out && 'fatalKey' in out) {
        state.orDisabled = true;
        state.failures['openrouter-auth'] = (state.failures['openrouter-auth'] ?? 0) + 1;
        break;
      }
      if (out && 'retrySec' in out) {
        state.failures[provider.kind] = (state.failures[provider.kind] ?? 0) + 1;
        await sleep(Math.min(75, out.retrySec + 2) * 1000);
        continue;
      }
      state.failures[provider.kind] = (state.failures[provider.kind] ?? 0) + 1;
      await sleep(1200 * (attempt + 1));
    }
  }
  return null;
}

// ---- store ------------------------------------------------------------------

function loadStore(): Store {
  if (!existsSync(OUT_FILE)) {
    return { generatedAt: new Date().toISOString(), engineVersion: ENGINE_VERSION, universe: 0, coverage: 0, data: {}, aiChecked: {} };
  }
  try {
    const raw = JSON.parse(readFileSync(OUT_FILE, 'utf8')) as Store;
    if (!raw?.data) throw new Error('missing data');
    if (!raw.aiChecked) raw.aiChecked = {};
    return raw;
  } catch {
    return { generatedAt: new Date().toISOString(), engineVersion: ENGINE_VERSION, universe: 0, coverage: 0, data: {}, aiChecked: {} };
  }
}

function saveStore(store: Store): void {
  store.generatedAt = new Date().toISOString();
  store.engineVersion = ENGINE_VERSION;
  store.coverage = Object.values(store.data).filter((d) => Boolean(d?.latest)).length;
  mkdirSync(PUBLIC, { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(store));
}

function writeCc(store: Store, symbol: string): void {
  const entry = store.data[symbol];
  if (!entry) return;
  mkdirSync(CC_DIR, { recursive: true });
  writeFileSync(join(CC_DIR, `${encodeURIComponent(symbol)}.json`), JSON.stringify({ generatedAt: store.generatedAt, ...entry }));
}

function withLatest(entry: ConcallEntryLike): void {
  const calls = entry.calls ?? [];
  const usable = (c: ConcallBriefLike) => Boolean(c.summary && c.summary.trim().length >= 40);
  const latest = calls.find(usable) ?? calls.find((c) => Boolean(c.summary && c.summary.trim())) ?? null;
  const prior = latest ? calls.find((c) => c !== latest) ?? null : null;
  entry.calls = calls;
  entry.latest = latest;
  entry.prior = prior;
  if (latest && usable(latest)) entry.readAt = entry.readAt ?? new Date().toISOString();
}

// ---- main -------------------------------------------------------------------

interface StockMeta {
  symbol: string;
  name: string;
  marketCap: number;
}

function loadStocks(): StockMeta[] {
  const map = new Map<string, StockMeta>();
  if (existsSync(UNIVERSE_FILE)) {
    try {
      const raw = JSON.parse(readFileSync(UNIVERSE_FILE, 'utf8')) as { stocks?: { symbol?: string; name?: string; mktCap?: number }[] };
      for (const s of raw.stocks ?? []) {
        if (!s.symbol) continue;
        map.set(s.symbol.toUpperCase(), { symbol: s.symbol.toUpperCase(), name: s.name ?? s.symbol, marketCap: (Number(s.mktCap) || 0) * 1e7 });
      }
    } catch { /* ignore */ }
  }
  if (existsSync(ANALYSIS_FILE)) {
    try {
      const analysis = JSON.parse(readFileSync(ANALYSIS_FILE, 'utf8')) as {
        stocks?: Record<string, { symbol?: string; name?: string | null; marketCap?: number | null }>;
      };
      for (const [sym, s] of Object.entries(analysis.stocks ?? {})) {
        const key = (s.symbol ?? sym).toUpperCase();
        const cur = map.get(key) ?? { symbol: key, name: s.name ?? key, marketCap: 0 };
        if (s.name) cur.name = s.name;
        if (s.marketCap && s.marketCap > cur.marketCap) cur.marketCap = s.marketCap;
        map.set(key, cur);
      }
    } catch { /* ignore */ }
  }
  return [...map.values()];
}

function isStockAnalysisOwned(entry?: ConcallEntryLike): boolean {
  if (!entry) return false;
  if (entry.origin === 'stockanalysis') return true;
  return (entry.calls ?? []).some((c) => c.source === 'stockanalysis' || c.origin === 'stockanalysis');
}

function isAiCall(c: ConcallBriefLike): boolean {
  return c.source === 'openrouter' || c.origin === 'openrouter' || c.source === 'ai' || c.origin === 'ai';
}

async function main(): Promise<void> {
  const store = loadStore();
  const aiChecked = store.aiChecked ?? (store.aiChecked = {});
  const stocks = loadStocks();
  const staleBefore = Date.now() - STALE_DAYS * 86_400_000;
  const providerList = providers();
  const hasOr = providerList.some((p) => p.kind === 'openrouter');
  console.log(`concalls-ai: providers [${providerList.map((p) => p.label).join(', ')}]${hasOr ? '' : ' (no OPENROUTER_API_KEY — using free fallback only)'}`);

  const sorted = [...stocks].sort((a, b) => (b.marketCap !== a.marketCap ? b.marketCap - a.marketCap : a.symbol.localeCompare(b.symbol)));
  const hasLegacyUnstructured = (entry?: ConcallEntryLike): boolean =>
    (entry?.calls ?? []).some((c) =>
      Boolean(c.summary)
      && !(c.sections?.length)
      && !isAiCall(c)
      && c.origin !== 'stockanalysis'
      && c.source !== 'stockanalysis');
  const queue: StockMeta[] = [];
  for (const s of sorted) {
    if (ONLY.length && !ONLY.includes(s.symbol)) continue;
    const entry = store.data[s.symbol];
    if (!ONLY.length && isStockAnalysisOwned(entry)) continue;
    const checked = Date.parse(aiChecked[s.symbol] ?? '');
    const stale = !Number.isFinite(checked) || checked < staleBefore;
    if (!ONLY.length && !stale) continue;
    queue.push(s);
  }
  // Upgrade stocks that already have old unstructured Screener extracts first
  // (BHARTIARTL, ITC, ...), then the remaining largest names.
  queue.sort((a, b) => {
    const la = hasLegacyUnstructured(store.data[a.symbol]) ? 0 : 1;
    const lb = hasLegacyUnstructured(store.data[b.symbol]) ? 0 : 1;
    if (la !== lb) return la - lb;
    if (b.marketCap !== a.marketCap) return b.marketCap - a.marketCap;
    return a.symbol.localeCompare(b.symbol);
  });
  const selected = ONLY.length ? queue : queue.slice(0, PER_RUN);
  console.log(`concalls-ai: ${stocks.length} stocks · ${queue.length} without StockAnalysis/stale · processing ${selected.length} (quarters ${QUARTERS}, concurrency ${CONCURRENCY})`);

  let aiCalls = 0;
  let failed = 0;
  let done = 0;
  let lastSave = Date.now();
  let cursor = 0;
  let dirty = false;
  const state = { orDisabled: false, failures: {} as Record<string, number> };

  async function worker(): Promise<void> {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= selected.length) return;
      const stock = selected[idx];
      const prev = store.data[stock.symbol] ?? null;
      const nowIso = new Date().toISOString();
      try {
        const html = await screenerPage(stock.symbol);
        const allDocs = html ? selectConcallDocs(html) : [];
        const transcriptDocs = allDocs.filter((d) => d.kind === 'transcript');
        const docs = (transcriptDocs.length ? transcriptDocs : allDocs.filter((d) => d.kind === 'ppt')).slice(0, QUARTERS);
        const created: ConcallBriefLike[] = [];
        const hadUnsummarized = docs.some((doc) => !prev?.calls?.some((c) => isAiCall(c) && (c.url === doc.url || (doc.period && c.period === doc.period))));
        if (docs.length) {
          for (const doc of docs) {
            const existing = prev?.calls?.some((c) => isAiCall(c) && (c.url === doc.url || (doc.period && c.period === doc.period)));
            if (existing) continue;
            const text = await fetchTranscriptText(doc.url);
            if (!text) { failed += 1; continue; }
            const out = await aiSummarise(stock.symbol, doc.period ?? null, text, state);
            if (!out) { failed += 1; continue; }
            const call = buildCall(doc, text, out.label, out.isOpenRouter, new Date().toISOString(), out.parsed);
            if (!call) { failed += 1; continue; }
            created.push(call);
            aiCalls += 1;
          }
        }
        // Mark checked only when the symbol needed nothing (no transcripts, or
        // all already summarised) or at least one summary was written. A
        // provider outage must not park top symbols for OR_STALE_DAYS.
        if (created.length || !hadUnsummarized) {
          aiChecked[stock.symbol] = nowIso;
          dirty = true;
        }
        if (created.length) {
          const mergedCalls = mergeCalls(prev?.calls, created);
          const base = prev ?? blankEntry(stock.symbol, stock.name, ENGINE_VERSION, nowIso);
          const origin = created.some((c) => c.origin === 'openrouter') ? 'openrouter' : 'ai';
          const next = mergeConcallEntries(base, {
            symbol: stock.symbol,
            name: prev?.name || stock.name,
            checkedAt: nowIso,
            readAt: nowIso,
            engineVersion: ENGINE_VERSION,
            calls: mergedCalls,
            origin,
            aiCheckedAt: nowIso,
          });
          withLatest(next);
          store.data[stock.symbol] = next;
          store.generatedAt = nowIso;
          writeCc(store, stock.symbol);
        }
        console.log(`concalls-ai: ${stock.symbol} docs ${docs.length} · ${created.length ? created.map((c) => `${c.period ?? '?'} (${c.quarter ?? '—'})`).join(', ') : 'nothing new'}`);
      } catch (err) {
        failed += 1;
        console.log(`concalls-ai: ${stock.symbol} FAILED ${err instanceof Error ? err.message.slice(0, 100) : err}`);
      }
      done += 1;
      if (dirty && (done % 4 === 0 || Date.now() - lastSave > 45_000)) {
        saveStore(store);
        lastSave = Date.now();
        dirty = false;
        console.log(`concalls-ai: ${done}/${selected.length} · ${aiCalls} AI summaries · ${failed} failed · coverage ${store.coverage}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(selected.length, 1)) }, () => worker()));
  store.universe = Math.max(store.universe || 0, stocks.length || Object.keys(store.data).length);
  store.coverage = Object.values(store.data).filter((d) => Boolean(d?.latest)).length;
  if (dirty) saveStore(store);
  const failSummary = Object.entries(state.failures).map(([k, n]) => `${k}=${n}`).join(' ');
  console.log(`concalls-ai: done · ${done} stocks · ${aiCalls} summaries · ${failed} failed · coverage ${store.coverage}/${store.universe}${failSummary ? ` · provider failures: ${failSummary}` : ''}`);
}

main().catch((err) => {
  console.error('concalls-ai failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
