import assert from 'node:assert/strict';
import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_KEY,
  isChunkLoadError,
  reloadOnceForChunkError,
  type StorageLike,
} from './chunkReload';

// The exact browser error shapes seen after a deploy retires a hashed chunk.
assert.equal(
  isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://example.test/assets/Screener-old.js')),
  true,
);
assert.equal(isChunkLoadError(new TypeError('Importing a module script failed.')), true);
assert.equal(isChunkLoadError(new Error('error loading dynamically imported module')), true);
assert.equal(
  isChunkLoadError(
    new Error('Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/html".'),
  ),
  true,
);
assert.equal(isChunkLoadError(new Error('Loading chunk 42 failed.')), true);
assert.equal(isChunkLoadError('ChunkLoadError: something'), true);
assert.equal(isChunkLoadError(new Error('Network request failed')), false);
assert.equal(isChunkLoadError(null), false);
assert.equal(isChunkLoadError(undefined), false);

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const staleError = new TypeError('Failed to fetch dynamically imported module: /assets/Screener-old.js');

// Non-chunk errors never trigger a reload.
{
  const storage = memoryStorage();
  let reloads = 0;
  const triggered = reloadOnceForChunkError(new Error('boom'), {
    storage,
    now: () => 1000,
    pathname: '/a',
    reload: () => {
      reloads += 1;
    },
  });
  assert.equal(triggered, false);
  assert.equal(reloads, 0);
}

// First stale-chunk failure reloads once and records the attempt.
{
  const storage = memoryStorage();
  let reloads = 0;
  const env = { storage, now: () => 10_000, pathname: '/screener', reload: () => (reloads += 1) };
  assert.equal(reloadOnceForChunkError(staleError, env), true);
  assert.equal(reloads, 1);
  assert.ok(storage.data.get(CHUNK_RELOAD_KEY), 'attempt is persisted in sessionStorage');

  // A second failure right after reload must NOT loop.
  assert.equal(reloadOnceForChunkError(staleError, { ...env, now: () => 10_200 }), false);
  assert.equal(reloads, 1);

  // After the cooldown a later deploy-driven failure can reload again.
  assert.equal(
    reloadOnceForChunkError(staleError, { ...env, now: () => 10_000 + CHUNK_RELOAD_COOLDOWN_MS + 1 }),
    true,
  );
  assert.equal(reloads, 2);
}

// A failure on a different route is allowed immediately.
{
  const storage = memoryStorage();
  let reloads = 0;
  const makeEnv = (pathname: string, now: number) => ({
    storage,
    now: () => now,
    pathname,
    reload: () => (reloads += 1),
  });
  assert.equal(reloadOnceForChunkError(staleError, makeEnv('/screener', 50_000)), true);
  assert.equal(reloadOnceForChunkError(staleError, makeEnv('/paper', 50_100)), true);
  assert.equal(reloads, 2);
}

// Corrupt or throwing sessionStorage still yields a single reload, then stops.
{
  const brokenStorage: StorageLike = {
    getItem: () => '{not json',
    setItem: () => {
      throw new Error('storage blocked');
    },
  };
  let reloads = 0;
  const env = { storage: brokenStorage, now: () => 70_000, pathname: '/corrupt', reload: () => (reloads += 1) };
  assert.equal(reloadOnceForChunkError(staleError, env), true);
  assert.equal(reloadOnceForChunkError(staleError, { ...env, now: () => 70_100 }), false);
  assert.equal(reloads, 1);
}

console.log('chunkReload: ok');
