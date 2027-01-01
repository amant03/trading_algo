import { fetchWithTimeout } from '../api';
import {
  latestPeriod,
  latestValue,
  statementsFromAnalysis,
  statementsViewFor,
  statementsViews,
  type StatementsEntry,
  type StatementsFile,
  type StatementsView,
} from './statementsModel';

export {
  latestPeriod,
  latestValue,
  statementsFromAnalysis,
  statementsViewFor,
  statementsViews,
  type StatementsEntry,
  type StatementsFile,
  type StatementsView,
};

const REMOTE = 'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/statements';

async function readArtifact(symbol: string, url: string): Promise<StatementsFile | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, url.startsWith('/') ? 8000 : 12000);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    const data = (await res.json()) as StatementsFile;
    if (!data || typeof data !== 'object' || !data.views || typeof data.views !== 'object') return null;
    return data;
  } catch {
    return null;
  }
}

const cache = new Map<string, Promise<StatementsFile | null>>();

/** Per-symbol statements file: ~5-30 KB, fetched once per session. */
export function loadStatements(symbol: string): Promise<StatementsFile | null> {
  const key = symbol.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(key)) return Promise.resolve(null);
  const hit = cache.get(key);
  if (hit) return hit;
  const file = `${encodeURIComponent(key)}.json`;
  const task = (async () => {
    const urls = [`/data/statements/${file}`, `/statements/${file}`, `${REMOTE}/${file}`];
    for (const url of urls) {
      const data = await readArtifact(key, url);
      if (data) return data;
    }
    return null;
  })();
  cache.set(key, task);
  return task;
}
