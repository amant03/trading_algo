import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { POST } from '../../frontend/api/macro.ts';
import { CHAT_QUESTION_BANK } from './chat-question-bank.ts';

for (const key of ['OPENROUTER_API_KEY', 'OPENROUTER_MODEL', 'OPENAI_API_KEY', 'GEMINI_API_KEY']) delete process.env[key];


const publicDir = resolve(import.meta.dirname ?? '.', '../../frontend/public');
const realFetch = globalThis.fetch;
const fileForPath = (pathname: string): string | null => {
  const rel = decodeURIComponent(pathname).replace(/^\/data\//, '').replace(/^\//, '');
  if (!rel || rel.startsWith('api/')) return null;
  const full = resolve(publicDir, rel);
  if (!full.startsWith(publicDir) || !existsSync(full)) return null;
  return full;
};
const jsonRes = (file: string) => new Response(readFileSync(file), { status: 200, headers: { 'Content-Type': 'application/json' } });
const AI_HOSTS = new Set([
  'text.pollinations.ai',
  'openrouter.ai',
  'api.openai.com',
  'generativelanguage.googleapis.com',
]);
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const host = new URL(url).hostname.toLowerCase();
  if (AI_HOSTS.has(host)) return new Response('{}', { status: 503 });
  const u = new URL(url);
  if (u.pathname === '/api/live' || u.pathname === '/api/news') return new Response('{}', { status: 404 });
  const file = fileForPath(u.pathname);
  if (file) return jsonRes(file);
  return new Response('{}', { status: 404 });
}) as typeof fetch;

async function ask(q: string): Promise<{ status: number; answer: string; via?: string; sources?: unknown[] }> {
  const res = await POST(new Request('http://localhost/api/macro?concallAi=chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: q }] }),
  }));
  const j = await res.json() as { answer?: string; via?: string; sources?: unknown[] };
  return { status: res.status, answer: j.answer ?? '', via: j.via, sources: j.sources };
}

let pass = 0;
const failures: { q: string; answer: string; reason: string }[] = [];
const t0 = Date.now();
for (const c of CHAT_QUESTION_BANK) {
  const r = await ask(c.q);
  const bad: string[] = [];
  if (r.status !== 200) bad.push(`status ${r.status}`);
  if (!/educational purposes/i.test(r.answer) || !/Do not trade/i.test(r.answer)) bad.push('missing disclaimer');
  if (/could not find matching site data/i.test(r.answer)) bad.push('fallback miss');
  for (const re of c.must) if (!re.test(r.answer)) bad.push(`missing ${re}`);
  for (const re of c.avoid ?? []) if (re.test(r.answer)) bad.push(`forbidden ${re}`);
  if (bad.length) failures.push({ q: c.q, answer: r.answer.slice(0, 420).replace(/\s+/g, ' '), reason: bad.join('; ') });
  else pass += 1;
}
globalThis.fetch = realFetch;
console.log(`\nRESULT ${pass}/${CHAT_QUESTION_BANK.length} passed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
for (const f of failures) {
  console.log(`\nFAIL: ${f.q}\n  ${f.reason}\n  A: ${f.answer}`);
}
if (failures.length) {
  throw new Error(`chat question bank: ${failures.length} failed\n` + failures.map((f) => `${f.q} -> ${f.reason}\n  ${f.answer}`).join('\n'));
}
