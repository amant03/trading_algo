import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLive } from '../ws';
import { stockPath } from '../lib/stockNav';
import { fmtPct, cls } from '../format';
import { rankSearch } from '../lib/searchRank';
import { brandAliasesFor } from '../lib/brandAliases';
import { GLOBAL_ASSETS, GLOBAL_CLASS_LABEL, assetPath } from '../lib/globalAssets';
import { rovingIndex } from '../lib/menuKeyboard';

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

const DIRECT_SYMBOL = /^[A-Za-z0-9][A-Za-z0-9&-]{0,19}$/;
const GLOBAL_EXPRESSION = /[-=^]/;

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
  const listId = useId();
  const inputId = useId();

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
  const trimmed = q.trim();
  const expanded = open && trimmed.length > 0;
  const canOpenDirect = trimmed.length > 0 && (DIRECT_SYMBOL.test(trimmed) || GLOBAL_EXPRESSION.test(trimmed));

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setRemote([]);
      return;
    }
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
    navigate(stockPath(row.symbol));
  };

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
    if (!expanded) return;
    const list = listRef.current;
    const item = list?.querySelectorAll<HTMLElement>('[role="option"]')[hi];
    if (!list || !item) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [hi, results, expanded]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (expanded) setOpen(false);
      else if (q) setQ('');
      return;
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && results.length) {
      e.preventDefault();
      setOpen(true);
      setHi((h) => rovingIndex(e.key, h, results.length) ?? h);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (results[hi]) go(results[hi]);
      else if (GLOBAL_EXPRESSION.test(trimmed)) navigate(assetPath(trimmed));
      else if (DIRECT_SYMBOL.test(trimmed)) {
        go({
          symbol: trimmed.toUpperCase(),
          name: trimmed.toUpperCase(),
          sector: '',
          price: 0,
          changePct: 0,
          market: 'IN',
        });
      }
    }
  };

  const activeDescendant = expanded && results[hi] ? `${listId}-option-${hi}` : undefined;

  return (
    <div className={cls('stock-search', variant === 'hero' && 'stock-search-hero')}>
      <label htmlFor={inputId} className="sr-only">Search stocks, companies and assets</label>
      <svg className="search-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <line x1="16.5" y1="16.5" x2="21" y2="21" />
      </svg>
      <input
        id={inputId}
        ref={box}
        className="search-input"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={activeDescendant}
        autoComplete="off"
        spellCheck={false}
        placeholder={variant === 'hero' ? 'Search a company, ticker or brand' : 'Search stocks or company'}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setHi(0);
        }}
        onFocus={() => {
          if (q.trim()) setOpen(true);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKey}
      />
      {q ? (
        <button
          type="button"
          className="search-clear"
          aria-label="Clear search"
          onMouseDown={(e) => {
            e.preventDefault();
            setQ('');
            setHi(0);
            setOpen(false);
            box.current?.focus();
          }}
        >
          <span aria-hidden="true">×</span>
        </button>
      ) : (
        <span className="search-kbd" title="Focus search (Ctrl K or Cmd K)" aria-hidden="true">Ctrl K</span>
      )}
      {expanded ? (
        <div className="search-results" id={listId} ref={listRef} role="listbox" aria-label="Search suggestions">
          {results.length === 0 && (
            <div className="search-empty">
              {canOpenDirect
                ? `No match found. Press Enter to open ${trimmed.toUpperCase()} directly.`
                : 'No matching company or asset found.'}
            </div>
          )}
          {results.map((r, i) => {
            const brand = r.match?.kind === 'alias' ? r.match.alias : null;
            return (
              <div
                key={`${r.market ?? 'IN'}:${r.symbol}`}
                id={`${listId}-option-${i}`}
                role="option"
                aria-selected={i === hi}
                className={cls('search-item', i === hi && 'hi')}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(r);
                }}
                onMouseEnter={() => setHi(i)}
              >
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
