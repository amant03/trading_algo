// PARKED — NOT DEPLOYED. Vercel's Hobby plan caps a deployment at 12
// serverless functions and this file was the 13th (issues.md D2). On this
// deployment the relay could only answer 503 anyway (VITE_API_URL, the
// self-hosted API origin, is not configured) and frontend/src/auth.ts already
// degrades to "Accounts aren't available in this deployment" without it.
// To reactivate: move back to frontend/api/auth.ts and restore the
// "api/auth.ts" entry in frontend/vercel.json's functions map — after a plan
// upgrade or after merging two existing api/* functions.
//
// Accounts relay for static deployments.
//
// frontend/src/auth.ts talks to `/api/auth?op=…` whenever the build has no
// backend origin baked in (VITE_API_URL unset — the default static Vercel
// deploy; in local dev the same path is proxied to Fastify's mirrored
// /api/auth routes). On Vercel that path lands on this function, which
// forwards the request unchanged to the self-hosted Fastify API's native
// routes:
//
//   POST  /api/auth?op=signup  ->  POST ${VITE_API_URL}/auth/signup
//   POST  /api/auth?op=login   ->  POST ${VITE_API_URL}/auth/login
//   POST  /api/auth?op=logout  ->  POST ${VITE_API_URL}/auth/logout
//   GET   /api/auth?op=me      ->  GET  ${VITE_API_URL}/auth/me   (Bearer token forwarded)
//   PATCH /api/auth?op=me      ->  PATCH ${VITE_API_URL}/auth/me
//
// No VITE_API_URL configured ⇒ 503 { error: 'accounts-unavailable' }, which
// the client renders as "accounts aren't available in this deployment" rather
// than choking on the SPA catch-all's HTML. Same JSON shape in, same JSON
// shape (and status) out — the token/session contract is untouched.

const OPS = new Set(['signup', 'login', 'logout', 'me', 'password']);
const METHODS = new Set(['GET', 'POST', 'PATCH']);

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const op = (url.searchParams.get('op') ?? '').toLowerCase();
  if (!OPS.has(op)) return json({ error: 'unknown auth op' }, 400);

  const method = request.method.toUpperCase();
  if (!METHODS.has(method)) return json({ error: 'method not allowed' }, 405);

  const base = (env?.VITE_API_URL ?? '').replace(/\/+$/, '');
  if (!base) {
    // Fail closed with the exact error the client maps to its friendly
    // "accounts unavailable — watchlist is local" notice.
    return json({ error: 'accounts-unavailable' }, 503);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const authorization = request.headers.get('authorization');
  if (authorization) headers['Authorization'] = authorization;
  const body = method === 'GET' ? undefined : await request.text();

  let res: Response;
  try {
    res = await fetch(`${base}/auth/${op}`, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    // Backend unreachable — same user-facing state as "not configured", so
    // the app degrades to local-only mode instead of showing a raw error.
    return json({ error: 'accounts-unavailable', detail: e instanceof Error ? e.message : 'backend unreachable' }, 503);
  }

  const text = await res.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    // The backend always answers JSON on /auth/*; anything else means a
    // proxy returned an HTML error page — never forward it as success.
    return json({ error: 'accounts-unavailable', detail: 'backend returned a non-JSON response' }, 502);
  }
  return new Response(JSON.stringify(payload), {
    status: res.status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

export const GET = (request: Request): Promise<Response> => handle(request);
export const POST = (request: Request): Promise<Response> => handle(request);
export const PATCH = (request: Request): Promise<Response> => handle(request);
