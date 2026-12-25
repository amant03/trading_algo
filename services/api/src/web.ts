import Fastify from 'fastify';
import cors from '@fastify/cors';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { config, dbReady, logger, pool, query } from '@trading/shared';
import { authHook, registerAuthRoutes, requireAuth } from './auth.js';

/**
 * Web-only API for the single-server Lightsail deployment.
 *
 * The full services/api gateway needs Kafka for the simulated market feed,
 * websockets and paper trading. The public website does not: it needs auth,
 * per-user watchlists, the static React build and the existing HTTP relays
 * from frontend/api/*.ts (Yahoo/Screener/NSE/TradingView + AI summaries).
 *
 * One Node process serves all of that so a 1 GB Lightsail instance only runs:
 * Caddy (TLS) -> web (this file) -> PostgreSQL, plus Adminer for the operator.
 */

const ALLOWED_DEV_ORIGINS = ['http://127.0.0.1:5173', 'http://localhost:5173'];
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const CONFIGURED_ORIGINS = new Set(
  (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

const WEB_ROOT = resolve(process.env.WEB_ROOT ?? join(process.cwd(), 'frontend', 'dist'));
const DATA_ROOT = resolve(process.env.DATA_ROOT ?? join(process.cwd(), 'data'));
const PORT = Number(process.env.PORT ?? config.api.port ?? 8080);
const SELF_ORIGIN = (process.env.SELF_ORIGIN ?? `http://127.0.0.1:${PORT}`).replace(/\/$/, '');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const WATCH_SYMBOL_RE = /^[A-Z0-9][A-Z0-9&_.-]{0,19}$/;

// ---------------------------------------------------------------------------
// Relay handlers (frontend/api/*.ts are Web-standard Request -> Response).
// Loaded lazily so boot stays light and unused routes never compile.
// ---------------------------------------------------------------------------

type WebHandler = (request: Request) => Promise<Response>;

const RELAY_ROUTES: Array<{ path: string; file: string; post?: boolean }> = [
  { path: '/api/live', file: 'live' },
  { path: '/api/chart', file: 'chart' },
  { path: '/api/funda', file: 'funda' },
  { path: '/api/search', file: 'search' },
  { path: '/api/news', file: 'news' },
  { path: '/api/us', file: 'us' },
  { path: '/api/attractive', file: 'attractive' },
  { path: '/api/techscreen', file: 'techscreen' },
  { path: '/api/vibe', file: 'vibe' },
  { path: '/api/macro', file: 'macro', post: true },
  // Legacy rewrite kept for parity with frontend/vercel.json.
  { path: '/api/deps', file: 'macro' },
  { path: '/api/import', file: 'import' },
  { path: '/api/tv', file: 'tv' },
];

const handlerCache = new Map<string, WebHandler>();

async function loadHandler(file: string, method: 'GET' | 'POST'): Promise<WebHandler> {
  const key = `${file}:${method}`;
  const cached = handlerCache.get(key);
  if (cached) return cached;
  const href = new URL(`../../../frontend/api/${file}.ts`, import.meta.url).href;
  const mod = (await import(href)) as Record<string, unknown>;
  const fn = mod[method] ?? mod.GET;
  if (typeof fn !== 'function') {
    throw new Error(`frontend/api/${file}.ts does not export ${method}`);
  }
  const handler = fn as WebHandler;
  handlerCache.set(key, handler);
  return handler;
}

async function serveFile(
  req: { method: string },
  reply: any,
  root: string,
  pathname: string,
  spaFallback: boolean,
): Promise<unknown> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return reply.code(405).send({ error: 'method not allowed' });
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return reply.code(400).send({ error: 'bad path' });
  }
  const rel = decoded.replace(/^\/+/, '');
  const filePath = resolve(root, rel);
  if (filePath !== root && !filePath.startsWith(root + sep)) {
    return reply.code(404).type('text/plain').send('Not found');
  }
  let servedPath = filePath;
  let data: Buffer | null = null;
  try {
    data = await readFile(servedPath);
  } catch {
    data = null;
  }
  if (data == null && !extname(rel)) {
    try {
      const indexPath = join(filePath, 'index.html');
      data = await readFile(indexPath);
      servedPath = indexPath;
    } catch {
      data = null;
    }
    if (data == null && spaFallback) {
      // Extensionless SPA routes (e.g. /insights, /stock/TCS) get index.html.
      try {
        const indexPath = join(root, 'index.html');
        data = await readFile(indexPath);
        servedPath = indexPath;
      } catch {
        data = null;
      }
    }
  }
  if (data == null) return reply.code(404).type('text/plain').send('Not found');
  const ext = extname(servedPath).toLowerCase();
  reply.header('content-type', MIME[ext] ?? 'application/octet-stream');
  if (servedPath.includes(`${sep}assets${sep}`)) {
    reply.header('cache-control', 'public, max-age=31536000, immutable');
  } else if (ext === '.html') {
    reply.header('cache-control', 'no-cache');
  } else {
    reply.header('cache-control', 'public, max-age=300');
  }
  return reply.send(req.method === 'HEAD' ? undefined : data);
}

async function main(): Promise<void> {
  logger.info('web api starting...');
  if (!(await dbReady())) throw new Error('PostgreSQL unavailable');

  // Caddy sits in front and sets X-Forwarded-For, so req.ip is the real client
  // (needed for auth + import rate limits).
  const trustProxy = (process.env.TRUST_PROXY ?? 'true') !== 'false';
  const app = Fastify({ logger: false, bodyLimit: 1_048_576, trustProxy });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || CONFIGURED_ORIGINS.has(origin) || ALLOWED_DEV_ORIGINS.includes(origin)) return cb(null, true);
      if (config.nodeEnv !== 'production' && LOCAL_ORIGIN_RE.test(origin)) return cb(null, true);
      return cb(null, false);
    },
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.addHook('onRequest', authHook);

  app.get('/api/health', async (_req, reply) => {
    try {
      await query('SELECT 1');
      return { ok: true, time: Date.now(), services: { db: true, mode: 'web' } };
    } catch {
      return reply.code(503).send({ ok: false, time: Date.now(), error: 'database unavailable' });
    }
  });

  await registerAuthRoutes(app);

  // ---------------- per-user watchlist (Postgres) ----------------
  const watchWrites = new Map<number, number[]>();
  const WATCH_WINDOW_MS = 10 * 60_000;
  const WATCH_MAX_WRITES = 200;
  const watchWriteLimited = (userId: number): boolean => {
    const now = Date.now();
    const recent = (watchWrites.get(userId) ?? []).filter((t) => now - t < WATCH_WINDOW_MS);
    if (recent.length >= WATCH_MAX_WRITES) {
      watchWrites.set(userId, recent);
      return true;
    }
    recent.push(now);
    watchWrites.set(userId, recent);
    if (watchWrites.size > 1000) watchWrites.clear();
    return false;
  };

  app.get('/api/watchlist', async (req) => {
    if (!req.user) return [];
    const res = await query<{ symbol: string }>(
      'SELECT symbol FROM watchlists WHERE user_id = $1 AND symbol IS NOT NULL ORDER BY created_at',
      [req.user.id],
    );
    return [...new Set(res.rows.map((r) => r.symbol.toUpperCase()))];
  });

  app.post<{ Params: { symbol: string } }>(
    '/api/watchlist/:symbol',
    { preHandler: requireAuth },
    async (req, reply) => {
      const symbol = decodeURIComponent(req.params.symbol ?? '')
        .trim()
        .toUpperCase();
      if (!WATCH_SYMBOL_RE.test(symbol)) return reply.code(400).send({ error: 'invalid symbol' });
      if (watchWriteLimited(req.user!.id)) {
        return reply.code(429).send({ error: 'too many watchlist changes — try again later' });
      }
      await query(
        `INSERT INTO watchlists (user_id, symbol, name, instrument_ids)
         VALUES ($1, $2, 'Default', '{}')
         ON CONFLICT (user_id, symbol) DO NOTHING`,
        [req.user!.id, symbol],
      );
      return { ok: true, symbol };
    },
  );

  app.delete<{ Params: { symbol: string } }>(
    '/api/watchlist/:symbol',
    { preHandler: requireAuth },
    async (req, reply) => {
      const symbol = decodeURIComponent(req.params.symbol ?? '')
        .trim()
        .toUpperCase();
      if (!WATCH_SYMBOL_RE.test(symbol)) return reply.code(400).send({ error: 'invalid symbol' });
      if (watchWriteLimited(req.user!.id)) {
        return reply.code(429).send({ error: 'too many watchlist changes — try again later' });
      }
      await query('DELETE FROM watchlists WHERE user_id = $1 AND symbol = $2', [req.user!.id, symbol]);
      return { ok: true, symbol };
    },
  );

  // ---------------- HTTP relays (Vercel functions, self-hosted) ----------------
  for (const route of RELAY_ROUTES) {
    app.route({
      method: route.post ? ['GET', 'POST'] : ['GET'],
      url: route.path,
      handler: async (req, reply) => {
        try {
          const method = req.method.toUpperCase() === 'POST' ? 'POST' : 'GET';
          const handler = await loadHandler(route.file, method);
          // Loopback base URL lets handlers that fetch `${origin}/data/...`
          // read the synced artifacts from this same process without a public
          // TLS round trip.
          const url = new URL(req.raw.url ?? req.url, SELF_ORIGIN);
          if (route.path === '/api/deps') url.pathname = '/api/macro';

          const headers: Record<string, string> = {
            accept: String(req.headers.accept ?? 'application/json'),
            'x-forwarded-for': String(req.headers['x-forwarded-for'] ?? req.ip ?? ''),
          };
          if (req.headers.authorization) headers.authorization = String(req.headers.authorization);
          if (method === 'POST') headers['content-type'] = 'application/json';

          const init: RequestInit = { method, headers };
          if (method === 'POST') init.body = JSON.stringify(req.body ?? {});
          const out = await handler(new Request(url.toString(), init));

          reply.status(out.status);
          out.headers.forEach((value, key) => {
            const lower = key.toLowerCase();
            if (lower === 'content-encoding' || lower === 'transfer-encoding' || lower === 'content-length') return;
            reply.header(key, value);
          });
          const body = Buffer.from(await out.arrayBuffer());
          return reply.send(body);
        } catch (err) {
          logger.error({ err: err as Error, route: route.path }, 'relay failed');
          return reply.code(502).send({ error: err instanceof Error ? err.message : 'relay failed' });
        }
      },
    });
  }

  // ---------------- static frontend + /data artifacts + SPA fallback ----------------
  app.setNotFoundHandler(async (req, reply) => {
    const pathname = (req.raw.url ?? '/').split('?')[0] ?? '/';
    if (pathname === '/api' || pathname.startsWith('/api/') || pathname === '/auth' || pathname.startsWith('/auth/')) {
      return reply.code(404).send({ error: 'not found' });
    }
    if (pathname.startsWith('/data/')) {
      return serveFile(req, reply, DATA_ROOT, pathname.slice('/data'.length), false);
    }
    return serveFile(req, reply, WEB_ROOT, pathname, true);
  });

  await app.listen({ port: PORT, host: '0.0.0.0' });
  logger.info({ port: PORT, webRoot: WEB_ROOT, dataRoot: DATA_ROOT }, 'web api listening');

  const shutdown = async (): Promise<void> => {
    await app.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  logger.error({ err: err as Error }, 'web api fatal');
  process.exit(1);
});
