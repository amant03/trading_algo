import { fetchWithTimeout } from '../api';
import type { AiBrief, CompareResult, CompareSide } from './concallAi';

const READ_KEY = 'cc-read:v1:';
const memory = new Map<string, AiBrief>();
const inflight = new Map<string, Promise<ReadOutcome>>();

export type ReadOutcome =
  | { ok: true; brief: AiBrief }
  | { ok: false; reason: 'cool' | 'fail'; retrySec?: number };

export type CompareOutcome =
  | { ok: true; value: CompareResult }
  | { ok: false; reason: 'cool' | 'fail'; retrySec?: number };

let tail: Promise<void> = Promise.resolve();

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job, job);
  tail = run.then(() => undefined, () => undefined);
  return run;
}

function stored(url: string): AiBrief | null {
  const hit = memory.get(url);
  if (hit) return hit;
  try {
    const raw = sessionStorage.getItem(READ_KEY + url);
    if (!raw) return null;
    const brief = JSON.parse(raw) as AiBrief;
    if (!brief?.summary || !brief.swot) return null;
    memory.set(url, brief);
    return brief;
  } catch {
    return null;
  }
}

function save(url: string, brief: AiBrief): void {
  memory.set(url, brief);
  try {
    sessionStorage.setItem(READ_KEY + url, JSON.stringify(brief));
  } catch { /* private mode or a full store */ }
}

async function post<T>(mode: 'read' | 'compare', body: unknown): Promise<{ status: number; json: (T & { retrySec?: number }) | null }> {
  try {
    const res = await fetchWithTimeout(`/api/macro?concallAi=${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, 28000);
    const json = await res.json() as (T & { retrySec?: number }) | null;
    return { status: res.status, json };
  } catch {
    return { status: 0, json: null };
  }
}

async function once(url: string, excerpt: string): Promise<ReadOutcome> {
  const cached = stored(url);
  if (cached) return { ok: true, brief: cached };
  const { status, json } = await post<AiBrief>('read', { url, excerpt });
  if (status === 429) return { ok: false, reason: 'cool', retrySec: json?.retrySec ?? 45 };
  if (!json || status >= 400 || !json.summary || !json.swot) return { ok: false, reason: 'fail' };
  const brief: AiBrief = {
    summary: json.summary,
    highlights: Array.isArray(json.highlights) ? json.highlights : [],
    swot: json.swot,
    tone: json.tone === 'confident' || json.tone === 'cautious' ? json.tone : 'mixed',
    from: json.from === 'transcript' ? 'transcript' : 'extract',
  };
  save(url, brief);
  return { ok: true, brief };
}

export function cachedRead(url: string): AiBrief | null {
  return stored(url);
}

export function readCall(url: string, excerpt: string): Promise<ReadOutcome> {
  const pending = inflight.get(url);
  if (pending) return pending;
  const job = enqueue(async () => {
    const first = await once(url, excerpt);
    if (first.ok || first.reason !== 'cool') return first;
    await new Promise((resolve) => setTimeout(resolve, Math.min(50, first.retrySec ?? 45) * 1000));
    return once(url, excerpt);
  }).finally(() => {
    if (inflight.get(url) === job) inflight.delete(url);
  });
  inflight.set(url, job);
  return job;
}

export function compareCalls(company: CompareSide[], competitors: CompareSide[]): Promise<CompareOutcome> {
  return enqueue(async () => {
    const { status, json } = await post<CompareResult>('compare', { company, competitors });
    if (status === 429) return { ok: false, reason: 'cool', retrySec: json?.retrySec ?? 45 };
    if (!json || status >= 400 || (!json.read && !json.industryIssues?.length)) return { ok: false, reason: 'fail' };
    return {
      ok: true,
      value: {
        industryIssues: json.industryIssues ?? [],
        companyOnly: json.companyOnly ?? [],
        competitorOnly: json.competitorOnly ?? [],
        read: json.read ?? '',
      },
    };
  });
}
