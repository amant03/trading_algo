import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const configPath = fileURLToPath(new URL('../../frontend/vercel.json', import.meta.url));
const config = JSON.parse(readFileSync(configPath, 'utf8')) as {
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

const catchAll = config.rewrites.find((rule) => rule.destination === '/index.html');
assert.ok(catchAll, 'catch-all SPA rewrite exists');
const catchAllRe = new RegExp(`^${catchAll.source}$`);

// Missing hashed assets must 404, never fall back to index.html (text/html),
// because the browser rejects an HTML body as a module script.
assert.equal(catchAllRe.test('/assets/Screener-oldhash.js'), false);
assert.equal(catchAllRe.test('/assets/vendor-react-oldhash.js'), false);
assert.equal(catchAllRe.test('/assets/index-oldhash.css'), false);

// SPA routes and non-API paths still resolve to the app shell.
assert.equal(catchAllRe.test('/'), true);
assert.equal(catchAllRe.test('/screener'), true);
assert.equal(catchAllRe.test('/stock/RELIANCE'), true);
assert.equal(catchAllRe.test('/learn/risk/position-sizing'), true);
assert.equal(catchAllRe.test('/api/live'), false);

// Hashed assets are immutable; browsers keep already-loaded chunks across deploys.
const assetCache = config.headers.find((rule) => rule.source === '/assets/(.*)');
const cacheControl = assetCache?.headers.find((h) => h.key.toLowerCase() === 'cache-control')?.value ?? '';
assert.match(cacheControl, /immutable/);
assert.match(cacheControl, /max-age=31536000/);

const indexCache = config.headers.find((rule) => rule.source === '/index.html');
assert.match(indexCache?.headers.find((h) => h.key.toLowerCase() === 'cache-control')?.value ?? '', /no-cache/);

console.log('vercel-config: ok');
