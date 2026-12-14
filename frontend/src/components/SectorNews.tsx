import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fetchWithTimeout } from '../api';
import type { NewsArticle } from '../types';
import { SentimentBadge } from './Badge';
import { classifySentiment } from '../lib/sentiment';
import { cls } from '../format';

interface SectorItem {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  symbols: string[];
  kind: 'member' | 'sector';
}

// Raw GitHub first. jsDelivr keeps the previous file for hours after a commit,
// which left this panel on the 28 Sep snapshot while stock news moved on.
// The same-origin copy is only the last deploy's fallback.
const SECTOR_URLS = [
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/sector-news.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/sector-news.json',
  '/sector-news.json',
];
const MAP_URLS = [
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/sectors.json',
  'https://cdn.jsdelivr.net/gh/amant03/trading_algo@automation-data/frontend/public/sectors.json',
  '/sectors.json',
];

const REFRESH_MS = 10 * 60 * 1000;

// TradingView still files these under Air Freight/Couriers. Sector news follows
// the business: food delivery and quick commerce, not logistics.
const FOOD_DELIVERY = new Set(['ETERNAL', 'SWIGGY']);

const WINDOWS = [
  { id: '1d', label: '1 day', short: '1D', ms: 86_400_000 },
  { id: '3d', label: '3 days', short: '3D', ms: 3 * 86_400_000 },
  { id: '1w', label: '1 week', short: '1W', ms: 7 * 86_400_000 },
  { id: '2w', label: '2 weeks', short: '2W', ms: 14 * 86_400_000 },
  { id: '1m', label: '1 month', short: '1M', ms: 30 * 86_400_000 },
  { id: '3m', label: '3 months', short: '3M', ms: 90 * 86_400_000 },
] as const;

// Sentiment filter over the grid. The barometer deliberately ignores it: a
// list filtered to "Positive" would otherwise always read positive.
const SENTIMENTS = [
  { id: 'all', label: 'All sentiment', sent: null },
  { id: 'positive', label: 'Positive', sent: 'bullish' },
  { id: 'negative', label: 'Negative', sent: 'bearish' },
  { id: 'neutral', label: 'Neutral', sent: 'neutral' },
] as const;

// A page is exactly three rows of cards. The column count is measured from the
// rendered grid (auto-fit means it changes with width), so a page holds
// 3 × columns headlines and the panel never needs an inner scrollbar.
const ROWS_PER_PAGE = 3;
// Must match the grid template on the list below:
// repeat(auto-fit, minmax(280px, 1fr)) with gap '4px 20px'.
const MIN_COL_PX = 280;
const COL_GAP_PX = 20;

type WindowId = (typeof WINDOWS)[number]['id'];
type SentId = (typeof SENTIMENTS)[number]['id'];
type Mood = 'positive' | 'neutral' | 'negative';

/** Page numbers for the pager: first, last and current±1, gaps as '…'. */
function pageList(current: number, total: number): (number | '…')[] {
  const wanted = [...new Set([1, total, current - 1, current, current + 1])]
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  let prev = 0;
  for (const p of wanted) {
    if (p - prev > 1) out.push('…');
    out.push(p);
    prev = p;
  }
  return out;
}

function moodOf(items: SectorItem[]): { mood: Mood; score: number } {
  if (!items.length) return { mood: 'neutral', score: 0 };
  let score = 0;
  for (const it of items) {
    const s = classifySentiment(it.title);
    if (s === 'bullish') score += 1;
    else if (s === 'bearish') score -= 1;
  }
  const avg = Math.max(-1, Math.min(1, score / items.length));
  if (avg >= 0.15) return { mood: 'positive', score: avg };
  if (avg <= -0.15) return { mood: 'negative', score: avg };
  return { mood: 'neutral', score: avg };
}

let mapCache: Record<string, { sector: string; industry: string; extra?: string[] }> | null = null;
let newsCache: Record<string, SectorItem[]> | null = null;
let cachedAt = 0;
let inflight: Promise<void> | null = null;

async function fetchFirst<T>(urls: string[], pick: (j: T) => boolean): Promise<T | null> {
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, { cache: 'no-store' }, 12_000);
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) continue;
      const data = (await res.json()) as T;
      if (pick(data)) return data;
    } catch {
      // try next mirror — a stalled CDN must not pin the panel
    }
  }
  return null;
}

function loadCaches(): Promise<void> {
  if (mapCache && newsCache && Date.now() - cachedAt < REFRESH_MS) return Promise.resolve();
  if (inflight) return inflight;
  inflight = (async () => {
    const [m, n] = await Promise.all([
      fetchFirst<{ sectors?: Record<string, { sector: string; industry: string; extra?: string[] }> }>(
        MAP_URLS, (j) => !!j?.sectors,
      ),
      fetchFirst<{ sectors?: Record<string, SectorItem[]> }>(
        SECTOR_URLS, (j) => !!j?.sectors,
      ),
    ]);
    if (m?.sectors) mapCache = m.sectors;
    if (n?.sectors) newsCache = n.sectors;
    if (mapCache && newsCache) cachedAt = Date.now();
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Sector-wide headlines for a stock: policy/regulator news affecting its
 *  whole sector (e.g. PBFINTECH sees insurance + IRDAI headlines). */
export interface SectorArticlesForSymbol {
  sectors: string[];
  articles: NewsArticle[];
}

/** Lazy loader shared with the stock-page news meter toggle. Reuses the
 *  module caches above (sectors.json + sector-news.json), so flipping the
 *  toggle never refetches while the panel data is fresh. */
export async function loadSectorArticlesForSymbol(symbol: string): Promise<SectorArticlesForSymbol> {
  await loadCaches();
  const upperSym = symbol.toUpperCase();
  const entry = mapCache?.[upperSym];
  const secList = FOOD_DELIVERY.has(upperSym)
    ? ['Food Delivery']
    : entry
      ? [entry.sector, ...(entry.extra ?? [])].filter(Boolean)
      : [];
  if (!secList.length) return { sectors: [], articles: [] };
  const merged: NewsArticle[] = [];
  const seen = new Set<string>();
  for (const s of secList) {
    for (const it of newsCache?.[s] ?? []) {
      if (seen.has(it.title)) continue;
      seen.add(it.title);
      merged.push({
        title: it.title,
        source: it.source,
        url: it.url,
        publishedAt: it.publishedAt,
        symbol: it.symbols?.[0] ?? upperSym,
      });
    }
  }
  merged.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
  return { sectors: secList, articles: merged };
}

/** Sector-wide headlines for a stock: policy/regulator news affecting its
 *  whole sector (e.g. PBFINTECH sees insurance + IRDAI headlines). */
function Barometer({ score, mood }: { score: number; mood: Mood }) {
  const angle = score * 78;
  return (
    <div className={`baro baro-${mood}`} title={`${mood} sector news`}>
      <svg viewBox="0 0 120 72" aria-hidden="true">
        <path d="M16 60 A44 44 0 0 1 104 60" className="baro-track" />
        <path d="M16 60 A44 44 0 0 1 38 24" className="baro-neg" />
        <path d="M38 24 A44 44 0 0 1 82 24" className="baro-neu" />
        <path d="M82 24 A44 44 0 0 1 104 60" className="baro-pos" />
        <line x1="60" y1="60" x2="60" y2="22" className="baro-needle" transform={`rotate(${angle} 60 60)`} />
        <circle cx="60" cy="60" r="3.5" className="baro-hub" />
      </svg>
      <span className="baro-label">{mood}</span>
    </div>
  );
}

export default function SectorNews({ symbol }: { symbol: string }) {
  const [sectors, setSectors] = useState<string[] | null>(null);
  const [items, setItems] = useState<(SectorItem & { viaSector: string })[] | null>(null);
  const [windowId, setWindowId] = useState<WindowId>('1m');
  const [sentId, setSentId] = useState<SentId>('all');
  const [page, setPage] = useState(1);
  const listRef = useRef<HTMLDivElement | null>(null);
  // Cards per row of the auto-fit grid, so a page is always three rows
  // whatever the viewport does. Four until the first measure.
  const [cols, setCols] = useState(4);

  // Count the tracks the grid actually creates: repeat(auto-fit,
  // minmax(280px, 1fr)) with a 20px column gap. Derived from width only —
  // counting rendered cards instead would read the short last page as "one
  // column", shrink the page, and loop forever.
  const measure = () => {
    const el = listRef.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const inner = el.clientWidth
      - (parseFloat(cs.paddingLeft) || 0)
      - (parseFloat(cs.paddingRight) || 0);
    if (!(inner > 0)) return;
    const n = Math.max(1, Math.floor((inner + COL_GAP_PX) / (MIN_COL_PX + COL_GAP_PX)));
    setCols((prev) => (prev === n ? prev : n));
  };

  // Re-measure after each render (the list mounts once the first page exists)
  // and on resize, so narrowing the window re-flows to three rows instead of
  // clipping.
  useLayoutEffect(() => { measure(); });
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  });

  useEffect(() => {
    let live = true;
    setPage(1);
    (async () => {
      await loadCaches();
      const upperSym = symbol.toUpperCase();
      const entry = mapCache?.[upperSym];
      const secList = FOOD_DELIVERY.has(upperSym)
        ? ['Food Delivery']
        : (entry ? [entry.sector, ...(entry.extra ?? [])].filter(Boolean) : []);
      if (!live) return;
      setSectors(secList);
      if (!secList.length) {
        setItems([]);
        return;
      }
      if (!live) return;
      // Merge primary + secondary sector buckets, newest first, deduped.
      const merged: (SectorItem & { viaSector: string })[] = [];
      const seen = new Set<string>();
      for (const s of secList) {
        for (const it of newsCache?.[s] ?? []) {
          if (!seen.has(it.title)) {
            seen.add(it.title);
            merged.push({ ...it, viaSector: s });
          }
        }
      }
      merged.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
      setItems(merged);
    })();
    return () => { live = false; };
  }, [symbol]);

  if (sectors == null || items == null) return null;
  if (!sectors.length) {
    return (
      <div className="panel sector-news" style={{ marginBottom: 16 }}>
        <div className="panel-title sector-news-title">
          <div>
            <h3>Sector news</h3>
            <span className="hint">policy + peers affecting {symbol}</span>
          </div>
        </div>
        <div className="empty">
          This symbol is not mapped to a sector news basket yet. Sector headlines appear once the
          sector map includes it.
        </div>
      </div>
    );
  }
  const span = WINDOWS.find((w) => w.id === windowId) ?? WINDOWS[4];
  const cutoff = Date.now() - span.ms;
  const inWindow = items.filter((a) => {
    const t = Date.parse(a.publishedAt);
    return Number.isFinite(t) && t >= cutoff;
  });
  // The gauge reads the whole window; the sentiment select only filters the grid.
  const { mood, score } = moodOf(inWindow);
  const sent = SENTIMENTS.find((s) => s.id === sentId) ?? SENTIMENTS[0];
  const filtered = sent.sent
    ? inWindow.filter((a) => classifySentiment(a.title) === sent.sent)
    : inWindow;
  const pageSize = Math.max(1, cols) * ROWS_PER_PAGE;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * pageSize;
  const shown = filtered.slice(start, start + pageSize);
  return (
    <div className="panel sector-news" style={{ marginBottom: 16 }}>
      <div className="panel-title sector-news-title">
        <div>
          <h3>Sector news — {sectors.join(' + ')}</h3>
          <span className="hint">policy + peers affecting {symbol}</span>
        </div>
        <div className="sector-news-tools">
          <div className="sector-news-ranges" role="group" aria-label="Sector news duration">
            {WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                className={cls('sector-news-range', windowId === w.id && 'on')}
                title={`Past ${w.label}`}
                aria-pressed={windowId === w.id}
                onClick={() => {
                  setWindowId(w.id);
                  setPage(1);
                }}
              >
                <span className="sector-news-range-full">{w.label}</span>
                <span className="sector-news-range-short">{w.short}</span>
              </button>
            ))}
          </div>
          <select
            className="sector-news-select"
            value={sentId}
            onChange={(e) => { setSentId(e.target.value as SentId); setPage(1); }}
            aria-label="Sector news sentiment"
          >
            {SENTIMENTS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <Barometer score={score} mood={mood} />
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="empty">
          No {sent.sent ? `${sent.label.toLowerCase()} ` : ''}sector headlines in the last {span.label.toLowerCase()} for {sectors.join(' + ')}.
        </div>
      ) : (
        <>
        <div ref={listRef} className="stock-news-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '4px 20px' }}>
          {shown.map((a, i) => {
            const href = /^https?:\/\//i.test(a.url) ? a.url : '';
            return (
            <div key={i} className="news-art">
              {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer">{a.title}</a>
              ) : (
                <div className="news-headline">{a.title}</div>
              )}
              <div className="news-meta">
                <span>{a.source}</span>
                <SentimentBadge sentiment={classifySentiment(a.title)} />
                <span>{new Date(a.publishedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                {a.kind === 'sector' ? (
                  <span style={{ color: 'var(--accent)' }}>{a.viaSector} wire</span>
                ) : (
                  <span className="muted">{a.symbols.slice(0, 3).join(' · ')}</span>
                )}
              </div>
            </div>
            );
          })}
        </div>
        {pageCount > 1 && (
          <div className="news-pager">
            <button
              type="button"
              className="news-pager-btn"
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
              aria-label="Previous page"
            >
              ←
            </button>
            {pageList(current, pageCount).map((p, i) => (p === '…' ? (
              <span key={`gap-${i}`} className="news-pager-gap" aria-hidden="true">…</span>
            ) : (
              <button
                key={p}
                type="button"
                className={cls('news-pager-page', p === current && 'active')}
                onClick={() => setPage(p)}
                aria-label={`Page ${p}`}
                aria-current={p === current ? 'page' : undefined}
              >
                {p}
              </button>
            )))}
            <button
              type="button"
              className="news-pager-btn"
              disabled={current >= pageCount}
              onClick={() => setPage(current + 1)}
              aria-label="Next page"
            >
              →
            </button>
          </div>
        )}
        </>
      )}
    </div>
  );
}
