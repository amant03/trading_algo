import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import { GET as liveGet } from './api/live';
import { GET as chartGet } from './api/chart';
import { GET as fundaGet } from './api/funda';
import { GET as searchGet } from './api/search';
import { GET as newsGet } from './api/news';
import { GET as usGet } from './api/us';
import { GET as attractiveGet } from './api/attractive';
import { GET as techscreenGet } from './api/techscreen';
import { GET as vibeGet } from './api/vibe';
import { GET as macroGet, POST as macroPost } from './api/macro';
import { GET as optionsGet } from './api/options';
import { GET as bidsGet } from './api/bids';
import { GET as mfGet } from './api/mf';

/** Bake the production origin into social tags when Vercel (or VITE_SITE_URL) knows it. */
function seoOrigin(): Plugin {
  const siteOrigin = (): string => {
    const raw = (process.env.VITE_SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim().replace(/\/$/, '');
    return !raw ? '' : raw.startsWith('http') ? raw : `https://${raw}`;
  };
  let root = process.cwd();
  let outDir = 'dist';
  return {
    name: 'seo-origin',
    configResolved(cfg) {
      root = cfg.root;
      outDir = cfg.build.outDir;
    },
    transformIndexHtml(html) {
      const origin = siteOrigin();
      const canonical = origin ? `${origin}/` : '/';
      const image = origin ? `${origin}/og.png` : '/og.png';
      return html.replaceAll('__CANONICAL__', canonical).replaceAll('__OG_IMAGE__', image);
    },
    closeBundle() {
      const origin = siteOrigin();
      for (const file of ['robots.txt', 'sitemap.xml']) {
        const path = resolve(root, outDir, file);
        try {
          const text = readFileSync(path, 'utf8');
          if (text.includes('__SITE_ORIGIN__')) {
            writeFileSync(path, text.replaceAll('__SITE_ORIGIN__', origin));
          }
        } catch {
          // optional public file missing — nothing to rewrite
        }
      }
    },
  };
}

function readReqBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function nseRelay(): Plugin {
  const handle = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? '';
    const path = url.split('?')[0];
    const method = (req.method ?? 'GET').toUpperCase();
    const aiPost = method === 'POST' && path === '/api/macro';
    if (method !== 'GET' && !aiPost) {
      next();
      return;
    }
    if (path !== '/api/live' && path !== '/api/chart' && path !== '/api/funda' && path !== '/api/search' && path !== '/api/news' && path !== '/api/us' && path !== '/api/attractive' && path !== '/api/techscreen' && path !== '/api/vibe' && path !== '/api/macro' && path !== '/api/options' && path !== '/api/bids' && path !== '/api/mf') {
      next();
      return;
    }
    try {
      const host = req.headers.host ?? '127.0.0.1';
      const body = aiPost ? await readReqBody(req) : undefined;
      if (aiPost && (body?.length ?? 0) > 48_000) {
        res.statusCode = 413;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'too large' }));
        return;
      }
      const request = new Request(`http://${host}${url}`, {
        method,
        headers: aiPost ? { 'Content-Type': 'application/json' } : undefined,
        body: aiPost ? body : undefined,
      });
      const out =
        path === '/api/chart' ? await chartGet(request)
        : path === '/api/funda' ? await fundaGet(request)
        : path === '/api/search' ? await searchGet(request)
        : path === '/api/news' ? await newsGet(request)
        : path === '/api/us' ? await usGet(request)
        : path === '/api/attractive' ? await attractiveGet(request)
        : path === '/api/techscreen' ? await techscreenGet(request)
        : path === '/api/vibe' ? await vibeGet(request)
        : path === '/api/macro' ? await (aiPost ? macroPost(request) : macroGet(request))
        : path === '/api/options' ? await optionsGet(request)
        : path === '/api/bids' ? await bidsGet()
        : path === '/api/mf' ? await mfGet(request)
        : await liveGet(request);
      res.statusCode = out.status;
      out.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'relay failed' }));
    }
  };
  const attach = (server: ViteDevServer) => {
    server.middlewares.use((req, res, next) => {
      void handle(req, res, next);
    });
  };
  return {
    name: 'nse-relay',
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

export default defineConfig({
  plugins: [react(), seoOrigin(), nseRelay()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-charts': ['lightweight-charts'],
        },
      },
    },
  },
  server: {
    port: 5173,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
        bypass: (req) => {
          const url = req.url ?? '';
          if (url.startsWith('/api/live') || url.startsWith('/api/chart') || url.startsWith('/api/funda') || url.startsWith('/api/search') || url.startsWith('/api/news') || url.startsWith('/api/us') || url.startsWith('/api/attractive') || url.startsWith('/api/techscreen') || url.startsWith('/api/vibe') || url.startsWith('/api/macro') || url.startsWith('/api/options') || url.startsWith('/api/bids') || url.startsWith('/api/mf')) return false as unknown as string;
          return undefined;
        },
      },
      '/ws': { target: 'ws://127.0.0.1:8080', ws: true },
    },
  },
});
