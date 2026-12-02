import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import { GET as liveGet } from './api/live';
import { GET as chartGet } from './api/chart';
import { GET as searchGet } from './api/search';
import { GET as newsGet } from './api/news';
import { GET as usGet } from './api/us';
import { GET as attractiveGet } from './api/attractive';
import { GET as techscreenGet } from './api/techscreen';
import { GET as vibeGet } from './api/vibe';
import { GET as macroGet } from './api/macro';
import { GET as depsGet } from './api/deps';

/** Bake the production origin into social tags when Vercel (or VITE_SITE_URL) knows it. */
function seoOrigin(): Plugin {
  return {
    name: 'seo-origin',
    transformIndexHtml(html) {
      const raw = (process.env.VITE_SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || '').trim().replace(/\/$/, '');
      const origin = !raw ? '' : raw.startsWith('http') ? raw : `https://${raw}`;
      const canonical = origin ? `${origin}/` : '/';
      const image = origin ? `${origin}/og.png` : '/og.png';
      return html.replaceAll('__CANONICAL__', canonical).replaceAll('__OG_IMAGE__', image);
    },
  };
}

function nseRelay(): Plugin {
  const handle = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? '';
    const path = url.split('?')[0];
    if (path !== '/api/live' && path !== '/api/chart' && path !== '/api/search' && path !== '/api/news' && path !== '/api/us' && path !== '/api/attractive' && path !== '/api/techscreen' && path !== '/api/vibe' && path !== '/api/macro' && path !== '/api/deps') {
      next();
      return;
    }
    try {
      const host = req.headers.host ?? '127.0.0.1';
      const request = new Request(`http://${host}${url}`, { method: 'GET' });
      const out =
        path === '/api/chart' ? await chartGet(request)
        : path === '/api/search' ? await searchGet(request)
        : path === '/api/news' ? await newsGet(request)
        : path === '/api/us' ? await usGet(request)
        : path === '/api/attractive' ? await attractiveGet(request)
        : path === '/api/techscreen' ? await techscreenGet(request)
        : path === '/api/vibe' ? await vibeGet(request)
        : path === '/api/macro' ? await macroGet()
        : path === '/api/deps' ? await depsGet(request)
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
          if (url.startsWith('/api/live') || url.startsWith('/api/chart') || url.startsWith('/api/search') || url.startsWith('/api/news') || url.startsWith('/api/us') || url.startsWith('/api/attractive') || url.startsWith('/api/techscreen') || url.startsWith('/api/vibe') || url.startsWith('/api/macro') || url.startsWith('/api/deps')) return false as unknown as string;
          return undefined;
        },
      },
      '/ws': { target: 'ws://127.0.0.1:8080', ws: true },
    },
  },
});
