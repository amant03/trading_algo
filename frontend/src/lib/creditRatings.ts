import { useEffect, useState } from 'react';
import { agencyCreditNote, agencyCreditScore, type AgencyCreditItem } from './insightScore';

export interface CreditRatingItem extends AgencyCreditItem {
  action?: string | null;
  sentiment?: 'positive' | 'neutral' | 'negative';
  date?: string | null;
  url?: string;
  note?: string;
}

export interface CreditRatingRecord {
  checkedAt?: string;
  source?: string;
  confidence?: 'high' | 'medium' | 'low' | 'none';
  score: number;
  items: CreditRatingItem[];
}

export interface CreditRatingsFile {
  generatedAt?: string;
  source?: string;
  method?: string;
  ratings: Record<string, CreditRatingRecord>;
}

const URLS = ['/data/credit-ratings.json', '/credit-ratings.json'];

/**
 * Freshest published credit-rating artifact wins. The deployed bundle ships a
 * copy; the nightly automation refreshes the same file on automation-data, so
 * the stock page picks up new agency actions without waiting for a redeploy.
 */
export function pickCreditRatings(
  files: Array<CreditRatingsFile | null | undefined>,
): CreditRatingsFile | null {
  let best: CreditRatingsFile | null = null;
  let bestAt = '';
  for (const file of files) {
    if (!file || !file.ratings || typeof file.ratings !== 'object' || !Object.keys(file.ratings).length) continue;
    const at = file.generatedAt ?? '';
    if (!best || at > bestAt) {
      best = file;
      bestAt = at;
    }
  }
  return best;
}

async function readCreditRatings(url: string): Promise<CreditRatingsFile | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('text/html')) return null;
    return (await res.json()) as CreditRatingsFile;
  } catch {
    return null;
  }
}

let cached: Promise<CreditRatingsFile | null> | null = null;
let cachedValue: CreditRatingsFile | null = null;

export function peekCreditRatings(): CreditRatingsFile | null {
  return cachedValue;
}

export function loadCreditRatings(): Promise<CreditRatingsFile | null> {
  if (!cached) {
    cached = Promise.all(URLS.map(readCreditRatings)).then((files) => {
      const best = pickCreditRatings(files);
      if (!best) cached = null; // allow a later mount to retry a transient miss
      else cachedValue = best;
      return best;
    });
  }
  return cached;
}

/** Published credit ratings, loaded once per session for score components. */
export function useCreditRatings(): CreditRatingsFile | null {
  const [data, setData] = useState<CreditRatingsFile | null>(() => peekCreditRatings());
  useEffect(() => {
    let live = true;
    void loadCreditRatings()
      .then((file) => {
        if (live) setData(file);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return data;
}

/** Agency rating -> credit score input for the overall score. Returns null when
 *  the filing only carried a facility update or has no usable rating at all. */
export function creditFromRating(
  record: CreditRatingRecord | null | undefined,
): { score: number; note: string } | null {
  if (!record || !Array.isArray(record.items) || typeof record.score !== 'number' || !Number.isFinite(record.score)) {
    return null;
  }
  const items = record.items.filter((item) => item && typeof item.agency === 'string' && item.agency.trim());
  const graded = items.filter((item) => item.rating || item.outlook);
  if (graded.length) {
    return { score: agencyCreditScore(record.score), note: agencyCreditNote(graded) };
  }
  const actions = items.filter((item) => item.action).map((item) => `${item.agency} ${item.action}`);
  if (actions.length) {
    return { score: agencyCreditScore(record.score), note: actions.join(', ') };
  }
  return null;
}
