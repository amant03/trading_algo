// Import a stock into full platform coverage.
//
// Queues a GitHub Actions `Import Symbol` run: the small automator fetches real
// Yahoo fundamentals + Screener.in competitors + Google News for the symbol and
// persists them to the automation-data branch, so every visitor sees full
// coverage without waiting for the nightly batch.
//
// GET /api/import?symbol=INFY&key=<IMPORT_KEY>
//
// The workflow runs with a workflow-scoped PAT, so nothing is dispatched
// unless three gates pass:
//   1. Shared secret — `key` must match the IMPORT_KEY env var (Vercel env).
//      No IMPORT_KEY configured ⇒ 503 "import disabled" (fail closed).
//   2. Per-IP cooldowns — one dispatch per symbol per 10 minutes, at most 5
//      dispatches per IP per hour (in-memory; best-effort per instance).
//   3. In-flight dedupe — a symbol already dispatching is never queued twice,
//      so double-clicks and crawlers collapse into a single run.
//
// Uses the REPO_PAT env var (classic PAT with `workflow` scope) that is set on
// the Vercel production environment for this deployment.

import { createHash, timingSafeEqual } from 'node:crypto';

const SYM_RE = /^[A-Z][A-Z0-9&-]{0,19}$/;

const COOLDOWN_MS = 10 * 60_000; // per-IP, per-symbol re-request cooldown
const HOURLY_WINDOW_MS = 60 * 60_000;
const HOURLY_MAX = 5; // dispatches per IP per hour
const MAX_TRACKED = 500; // prune the Maps once they grow past this

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

/** `${ip}|${symbol}` -> epoch ms of the last dispatch attempt. */
const cooldowns = new Map<string, number>();
/** ip -> epoch ms of recent dispatch attempts (window: last hour). */
const budgets = new Map<string, number[]>();
/** symbols with a dispatch currently in flight on this instance. */
const inFlight = new Set<string>();

function jsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
    'Access-Control-Allow-Origin': '*',
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders() });
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for') ?? '';
  const first = forwarded.split(',')[0]?.trim();
  if (first) return first;
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/** Hash both sides so the comparison is constant-time and reveals no length. */
function keyMatches(supplied: string, expected: string): boolean {
  const digest = (s: string): Buffer => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(supplied), digest(expected));
}

function sweep(now: number): void {
  for (const [k, at] of cooldowns) if (now - at >= COOLDOWN_MS) cooldowns.delete(k);
  for (const [ip, ts] of budgets) {
    const live = ts.filter((t) => now - t < HOURLY_WINDOW_MS);
    if (live.length) budgets.set(ip, live);
    else budgets.delete(ip);
  }
}

/**
 * Sliding-window gate: 1 dispatch per symbol per IP per 10 min, max 5 per IP
 * per hour. Check-and-record run together (single-threaded JS) *before* the
 * dispatch is attempted, so failed attempts still burn budget — this is an
 * abuse brake, not a success counter. Returns a user-facing reason when the
 * request is rejected, `null` when it may proceed (and records the attempt).
 */
function rateGate(ip: string, symbol: string, now: number): string | null {
  if (cooldowns.size > MAX_TRACKED || budgets.size > MAX_TRACKED) sweep(now);

  const last = cooldowns.get(`${ip}|${symbol}`);
  if (last !== undefined && now - last < COOLDOWN_MS) {
    const waitMin = Math.max(1, Math.ceil((COOLDOWN_MS - (now - last)) / 60_000));
    return `Import for ${symbol} was already requested — try again in ~${waitMin} min.`;
  }

  const recent = (budgets.get(ip) ?? []).filter((t) => now - t < HOURLY_WINDOW_MS);
  if (recent.length >= HOURLY_MAX) {
    const waitMin = Math.max(1, Math.ceil((HOURLY_WINDOW_MS - (now - recent[0])) / 60_000));
    return `Rate limit: at most ${HOURLY_MAX} imports per hour from this address — try again in ~${waitMin} min.`;
  }

  recent.push(now);
  budgets.set(ip, recent);
  cooldowns.set(`${ip}|${symbol}`, now);
  return null;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);

  // Gate 1 — shared secret. An unset IMPORT_KEY means the feature is switched
  // off: fail closed instead of dispatching workflows unauthenticated.
  const expectedKey = env?.IMPORT_KEY;
  if (!expectedKey) {
    return json({ error: 'import disabled' }, 503);
  }
  const suppliedKey = url.searchParams.get('key') ?? '';
  if (!suppliedKey || !keyMatches(suppliedKey, expectedKey)) {
    return json({ error: 'invalid or missing import key' }, 403);
  }

  const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();

  if (!SYM_RE.test(symbol)) {
    return json({ error: 'missing or invalid symbol' }, 400);
  }

  const pat = env?.REPO_PAT;
  if (!pat) {
    return json({ error: 'import service not configured (REPO_PAT missing)' }, 500);
  }

  // Gate 3 — in-flight dedupe (checked before the cooldown so a double-click
  // on a running import still gets a friendly "already queued", not a 429).
  if (inFlight.has(symbol)) {
    return json({
      queued: true,
      symbol,
      deduped: true,
      note: 'Import already in progress — coverage lands on automation-data in ~2 minutes.',
    });
  }

  // Gate 2 — per-IP cooldowns. No await between the check above and the
  // add() below, so two concurrent requests can't both dispatch.
  const blocked = rateGate(clientIp(request), symbol, Date.now());
  if (blocked) {
    return json({ error: blocked }, 429);
  }
  inFlight.add(symbol);

  try {
    const res = await fetch('https://api.github.com/repos/amant03/trading_algo/actions/workflows/import-symbol.yml/dispatches', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${pat}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'tradealgo-vercel',
      },
      body: JSON.stringify({ ref: 'main', inputs: { symbol } }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status >= 400) {
      const body = await res.text().catch(() => '');
      return json({ error: `GitHub dispatch failed (${res.status})`, detail: body.slice(0, 200) }, 502);
    }
    return json({
      queued: true,
      symbol,
      note: 'Import workflow dispatched — coverage lands on automation-data in ~2 minutes.',
    });
  } catch (e) {
    return json({ error: `dispatch error: ${e instanceof Error ? e.message : 'unknown'}` }, 502);
  } finally {
    inFlight.delete(symbol);
  }
}
