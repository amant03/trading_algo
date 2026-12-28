import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLive } from '../ws';
import { stockPath } from '../lib/stockNav';
import { fmtPct, cls } from '../format';
import { rankSearch } from '../lib/searchRank';
import { brandAliasesFor } from '../lib/brandAliases';
import { GLOBAL_ASSETS, GLOBAL_CLASS_LABEL, assetPath } from '../lib/globalAssets';

interface Row {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  changePct: number;
  series?: string;
  mktCap?: number | null;
  market?: 'IN' | 'GLOBAL';
  raw?: string;
  aliases?: string[];
  priority?: number;
}

export default function StockSearch({ variant = 'bar' }: { variant?: 'bar' | 'hero' }) {
  const navigate = useNavigate();
  const instruments = useLive((s) => s.instruments);
  const universe = useLive((s) => s.universe);
  const fundamentals = useLive((s) => s.fundamentals);
  const snapshots = useLive((s) => s.snapshots);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [remote, setRemote] = useState<Row[]>([]);
  const box = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => {
    const map = new Map<string, Row>();
    const add = (
      symbol: string,
      name: string,
      sector: string,
      price = 0,
      changePct = 0,
      series?: string,
      mktCap?: number | null,
      market: 'IN' | 'GLOBAL' = 'IN',
      raw?: string,
      aliases?: string[],
      priority?: number,
    ) => {
      const s = snapshots[symbol];
      const key = `${market}:${symbol}`;
      const prev = map.get(key);
      const mergedAliases = [...new Set([
        ...(aliases ?? []),
        ...brandAliasesFor(symbol),
        ...(prev?.aliases ?? []),
      ])];
      map.set(key, {
        symbol,
        name: name || prev?.name || symbol,
        sector: sector || prev?.sector || '',
        price: s?.price ?? (price || prev?.price || 0),
        changePct: s?.changePct ?? (prev?.changePct || changePct),
        series: series || prev?.series,
        mktCap: mktCap || prev?.mktCap || 0,
        market,
        raw: raw || prev?.raw,
        aliases: mergedAliases.length ? mergedAliases : undefined,
        priority: priority ?? prev?.priority,
      });
    };
    for (const u of universe) add(u.symbol, u.name, `${u.exchange} · ${u.cap}`, 0, 0, u.series, u.mktCap);
    for (const i of instruments) add(i.symbol, i.name ?? i.symbol, i.sector ?? '', i.basePrice, 0, undefined, i.marketCap);
    for (const sym of Object.keys(fundamentals)) {
      const f = fundamentals[sym];
      add(sym, f.name ?? sym, f.sector ?? '', f.price, 0, undefined, f.marketCap);
    }
    for (const r of remote) {
      add(r.symbol, r.name, r.sector, r.price, r.changePct, undefined, 0, r.market, r.raw, r.aliases);
    }
    // Curated entries win the display fields (names/classes) over raw Yahoo
    // hits; the map is keyed by market+symbol, so this overwrites in place.
    for (const asset of GLOBAL_ASSETS) {
      add(
        asset.symbol,
        asset.name,
        GLOBAL_CLASS_LABEL[asset.className],
        0,
        0,
        undefined,
        0,
        'GLOBAL',
        asset.symbol,
        asset.aliases,
        1,
      );
    }
    return [...map.values()];
  }, [instruments, universe, fundamentals, snapshots, remote]);

  const results = useMemo(() => rankSearch(rows, q, 12), [rows, q]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setRemote([]);
      return;
    }
    // Abort the previous keystroke's request: without this, fast typing
    // piles up overlapping /api/search calls and their resolving setStates.
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { cache: 'no-store', signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: { hits?: { symbol: string; name: string; exchange: string; type?: string; market?: 'IN' | 'GLOBAL' }[] }) => {
          setRemote(
            (d.hits ?? []).map((h) => ({
              symbol: h.symbol,
              name: h.name,
              sector: h.exchange || h.type || (h.market === 'GLOBAL' ? 'Global' : 'NSE'),
              price: 0,
              changePct: 0,
              market: h.market ?? 'IN',
              raw: h.symbol,
            })),
          );
        })
        .catch(() => {});
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const reset = () => {
    setQ('');
    setOpen(false);
    setHi(0);
  };

  const go = (row: Row) => {
    reset();
    if (row.market === 'GLOBAL') {
      navigate(assetPath(row.raw ?? row.symbol));
      return;
    }
    // Same-tab navigation: a search result should feel instant, not spawn a
    // background tab (which mobile browsers often hide behind the current one).
    navigate(stockPath(row.symbol));
  };

  // Ctrl+K / Cmd+K focuses search from anywhere (standard command-palette key).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        box.current?.focus();
        box.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const list = listRef.current;
    const item = list?.children[hi] as HTMLElement | undefined;
    if (!list || !item) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [hi, results]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { reset(); box.current?.blur(); }
    else if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault();
      setOpen(true);
      setHi((h) => (h + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      setOpen(true);
      setHi((h) => (h - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[hi]) go(results[hi]);
      else if (/[-=^]/.test(q.trim())) navigate(assetPath(q.trim()));
      else if (/^[A-Za-z0-9][A-Za-z0-9&-]{0,19}$/.test(q.trim())) go({
        symbol: q.trim().toUpperCase(),
        name: q.trim().toUpperCase(),
        sector: '',
        price: 0,
        changePct: 0,
        market: 'IN',
      });
    }
  };

  return (
    <div className={cls('stock-search', variant === 'hero' && 'stock-search-hero')}>
      <svg className="search-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="11" cy="11" r="7" />
        <line x1="16.5" y1="16.5" x2="21" y2="21" />
      </svg>
      <input
        ref={box}
        className="search-input"
        placeholder={variant === 'hero' ? 'Search a company or brand…' : 'Search stocks, brands, crypto, gold, USD/INR…'}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setHi(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKey}
      />
      {!q && <span className="search-kbd" title="Focus search">Ctrl K</span>}
      {open && q.trim() ? (
        <div className="search-results" ref={listRef} role="listbox">
          {results.length === 0 && <div className="search-empty">No match in the listed universe — press Enter to open {q.trim().toUpperCase()}</div>}
          {results.map((r, i) => {
            const brand = r.match?.kind === 'alias' ? r.match.alias : null;
            return (
              <div key={`${r.market ?? 'IN'}:${r.symbol}`} role="option" aria-selected={i === hi} className={cls('search-item', i === hi && 'hi')} onMouseDown={(e) => { e.preventDefault(); go(r); }} onMouseEnter={() => setHi(i)}>
                <span className="sym">{r.symbol}</span>
                <span className="name">
                  <span className="search-name-main">
                    {r.name || r.sector || '—'}
                    {r.market === 'GLOBAL' && r.sector ? ` · ${r.sector}` : ''}
                  </span>
                  {brand && <span className="search-name-brand">Brand · {brand}</span>}
                </span>
                <span className="px mono">{r.price ? r.price.toLocaleString('en-IN') : '—'}</span>
                <span className={cls('mono', r.changePct >= 0 ? 'up' : 'down')}>{r.changePct ? fmtPct(r.changePct) : '—'}</span>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
