export interface DocumentItem {
  title: string;
  url: string;
  date: string | null;
  meta: string | null;
  summary: string | null;
}

export interface ConcallDocument {
  period: string;
  transcript: string | null;
  ppt: string | null;
  rec: string | null;
  aiSummaryUrl: string | null;
}

export interface DocumentsSnapshot {
  symbol: string;
  companyId: string | null;
  allAnnouncementsUrl: string | null;
  announcements: { recent: DocumentItem[]; important: DocumentItem[] };
  annualReports: DocumentItem[];
  creditRatings: DocumentItem[];
  concalls: ConcallDocument[];
  fetchedAt: string;
}

const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; data: DocumentsSnapshot }>();
const inflight = new Map<string, Promise<DocumentsSnapshot | null>>();

export function loadDocuments(symbol: string): Promise<DocumentsSnapshot | null> {
  const key = symbol.trim().toUpperCase();
  if (!key) return Promise.resolve(null);

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.data);

  const pending = inflight.get(key);
  if (pending) return pending;

  const task = fetch(`/api/macro?documents=${encodeURIComponent(key)}`, {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => (res.ok ? ((await res.json()) as unknown) : null))
    .then((data) => {
      if (!isSnapshot(data)) return null;
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, task);
  return task;
}

function isSnapshot(data: unknown): data is DocumentsSnapshot {
  if (!data || typeof data !== 'object') return false;
  const body = data as Partial<DocumentsSnapshot>;
  return (
    Array.isArray(body.annualReports) &&
    Array.isArray(body.creditRatings) &&
    Array.isArray(body.concalls) &&
    Boolean(body.announcements) &&
    Array.isArray(body.announcements?.recent)
  );
}

export function docDate(value: string | null): string | null {
  if (!value) return null;
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return value;
  return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}
