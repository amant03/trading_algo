/**
 * Recovery for hashed-chunk load failures after a new deploy.
 *
 * A tab opened before a deploy still references the old JS chunk filenames.
 * Navigating to a route whose chunk was not loaded yet requests an old file
 * that the new deployment no longer has. Vite's dynamic import rejects (the
 * server may answer with index.html -> "text/html" MIME error), React unmounts
 * the tree and the page goes blank. Reloading fetches the new index.html with
 * the new chunk names, so we reload once automatically — guarded so a genuinely
 * broken deploy can never trap the tab in a reload loop.
 */

export const CHUNK_RELOAD_KEY = 'tradealgo.chunk-reload.v1';
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Failed to load module script/i,
  /Unable to preload CSS/i,
  /Loading (?:CSS )?chunk [^ ]+ failed/i,
  /ChunkLoadError/i,
  /dynamically imported module/i,
];

export function isChunkLoadError(error: unknown): boolean {
  let text = '';
  if (error instanceof Error) text = `${error.name} ${error.message}`;
  else if (typeof error === 'string') text = error;
  else if (error && typeof error === 'object' && 'message' in error) text = String((error as { message: unknown }).message);
  return CHUNK_ERROR_PATTERNS.some((re) => re.test(text));
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ChunkReloadEnv {
  storage?: StorageLike | null;
  reload?: () => void;
  now?: () => number;
  pathname?: string;
}

interface ReloadAttempt {
  at: number;
  path: string;
}

// Fallback guard when sessionStorage is unavailable/blocked.
let memoryAttempt: ReloadAttempt | null = null;

function parseAttempt(raw: string | null): ReloadAttempt | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ReloadAttempt>;
    if (typeof parsed.at === 'number' && typeof parsed.path === 'string') {
      return { at: parsed.at, path: parsed.path };
    }
  } catch {
    // Corrupt value: treat as no prior attempt.
  }
  return null;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Reload the page once if this looks like a stale chunk failure.
 * Returns true when a reload was triggered (or could not be blocked by a guard).
 * Returns false for non-chunk errors, or when an automatic reload already ran
 * for this path within the cooldown window — the caller should then show a
 * manual-reload error state instead of looping.
 */
export function reloadOnceForChunkError(error: unknown, env: ChunkReloadEnv = {}): boolean {
  if (!isChunkLoadError(error)) return false;

  const storage = env.storage === undefined ? defaultStorage() : env.storage;
  const now = env.now ?? Date.now;
  const path = env.pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const nowMs = now();

  let last: ReloadAttempt | null = memoryAttempt;
  if (storage) {
    try {
      last = parseAttempt(storage.getItem(CHUNK_RELOAD_KEY)) ?? last;
    } catch {
      // Storage read failed; keep in-memory guard.
    }
  }

  if (last && last.path === path && nowMs - last.at < CHUNK_RELOAD_COOLDOWN_MS) {
    return false;
  }

  const attempt: ReloadAttempt = { at: nowMs, path };
  memoryAttempt = attempt;
  if (storage) {
    try {
      storage.setItem(CHUNK_RELOAD_KEY, JSON.stringify(attempt));
    } catch {
      // Storage blocked; in-memory guard still prevents an immediate loop.
    }
  }

  const reload = env.reload ?? (() => window.location.reload());
  reload();
  return true;
}
