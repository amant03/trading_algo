import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const STORAGE_KEY = 'tradealgo:scroll-positions:v1';
const MAX_SAVED = 100;
// Lazy routes and async market data can mount or shift the target section a
// little after navigation. Re-apply the restore briefly, and stop as soon as
// the visitor touches the page.
const RETRY_DELAYS = [60, 150, 300, 500, 800, 1200, 1700, 2300, 3000, 3800];

let memoryPositions: Map<string, number> | null = null;
let persistTimer: number | null = null;

function positions(): Map<string, number> {
  if (memoryPositions) return memoryPositions;
  const map = new Map<string, number>();
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value === 'number' && Number.isFinite(value) && value >= 0) map.set(key, value);
      }
    }
  } catch {
    // private mode or blocked storage: the in-memory map still works
  }
  memoryPositions = map;
  return map;
}

function persistNow(): void {
  if (persistTimer != null) {
    window.clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!memoryPositions) return;
  try {
    const entries = [...memoryPositions.entries()].slice(-MAX_SAVED);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota / storage errors
  }
}

function schedulePersist(): void {
  if (persistTimer != null) return;
  persistTimer = window.setTimeout(persistNow, 160);
}

/**
 * Keeps each history entry's scroll position and restores it on Back/Forward.
 * Browser-native restoration cannot cope with lazily mounted routes and data
 * that arrives after the page renders, so this drives it explicitly.
 */
export default function RouteScroll() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const keyRef = useRef(location.key);
  const ignoreScrollRef = useRef(false);
  const lastSignatureRef = useRef<string | null>(null);
  const lastPathRef = useRef<string>(location.pathname);
  // Switch the active entry before the DOM commits: a shorter page can clamp
  // the old scroll position and fire a scroll event during commit. Ignore that
  // clamp so it cannot overwrite either entry's stored position.
  keyRef.current = location.key;
  const signature = `${location.key}|${location.pathname}|${location.search}|${location.hash}`;
  if (lastSignatureRef.current !== signature) {
    lastSignatureRef.current = signature;
    ignoreScrollRef.current = true;
  }

  useEffect(() => {
    const saved = positions();
    const previousRestoration =
      'scrollRestoration' in window.history ? window.history.scrollRestoration : null;
    if (previousRestoration !== null) window.history.scrollRestoration = 'manual';

    const onScroll = () => {
      if (ignoreScrollRef.current) return;
      saved.set(keyRef.current, window.scrollY);
      schedulePersist();
    };
    const flush = () => {
      if (!ignoreScrollRef.current) saved.set(keyRef.current, window.scrollY);
      persistNow();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      flush();
      if (previousRestoration !== null) window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  useEffect(() => {
    const saved = positions();
    const hasHash = location.hash.length > 1;
    const hashId = hasHash ? decodeURIComponent(location.hash.slice(1)) : '';
    const restoreMode = navigationType === 'POP';
    const samePath = lastPathRef.current === location.pathname;
    lastPathRef.current = location.pathname;
    const previousY = saved.get(location.key);
    const targetY = restoreMode ? (previousY ?? 0) : 0;

    const navKey = location.key;
    const releaseScroll = () => {
      requestAnimationFrame(() => {
        if (keyRef.current === navKey) ignoreScrollRef.current = false;
      });
    };

    // Query-only changes on the same page (sector chart tabs, lens tabs, stock
    // tabs) must keep the reader where they were, not jump back to the top.
    if (!hasHash && !restoreMode && samePath) {
      releaseScroll();
      return;
    }

    // A new page starts at the top; only Back/Forward has a position to restore.
    if (!hasHash && !restoreMode) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      releaseScroll();
      return;
    }

    let cancelled = false;
    const timers: number[] = [];
    const stop = () => {
      if (cancelled) return;
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
      window.removeEventListener('mousedown', stop);
    };

    const apply = () => {
      if (cancelled) return;
      if (hasHash) {
        const el = document.getElementById(hashId);
        if (el) {
          el.scrollIntoView({ behavior: 'auto', block: 'start' });
          return;
        }
        return;
      }
      window.scrollTo({ top: targetY, left: 0, behavior: 'auto' });
    };

    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('keydown', stop);
    window.addEventListener('mousedown', stop, { passive: true });

    apply();
    releaseScroll();
    for (const delay of RETRY_DELAYS) {
      timers.push(window.setTimeout(apply, delay));
    }
    // If a hash target never mounts, fall back to the stored position (or top).
    timers.push(
      window.setTimeout(() => {
        if (!cancelled && hasHash && !document.getElementById(hashId)) {
          window.scrollTo({ top: targetY, left: 0, behavior: 'auto' });
        }
        stop();
      }, 4000),
    );

    return stop;
  }, [location.key, location.pathname, location.search, location.hash, navigationType]);

  return null;
}
