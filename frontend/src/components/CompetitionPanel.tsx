import { useEffect, useMemo, useState } from 'react';
import { openStock } from '../lib/stockNav';
import { ensureFundamentals, useLive } from '../ws';
import { cls } from '../format';
import type { PeerInfo } from '../types';
import type { PeerComparison } from '../lib/peerTable';
import { fetchScreenerCompany } from '../lib/screenerCompany';
import {
  DEFAULT_EXTRAS,
  RATIO_DEFS,
  formatRatio,
  layoutPeerColumns,
  medianOf,
  normRatio,
  ratioById,
  ratioQueryNote,
  ratioRepresentedBy,
  resolveRatio,
  type ShownColumn,
} from '../lib/peerRatios';
import { loadShareholdingMap, type ShareholdingRow } from '../lib/shareholding';
import LivePrice from './LivePrice';
import { useBasis } from '../lib/basisContext';

const PREF_KEY = 'peer-compare-cols-v1';

interface Prefs {
  hidden: string[];
  extra: string[];
  insights: boolean;
}

interface SuggestHit {
  name: string;
  description: string;
  unit: string;
}

interface ViewRow {
  key: string;
  symbol: string | null;
  name: string;
  self: boolean;
  note: string | null;
  cells: { text: string; value: number | null }[] | null;
}

const DEFAULT_PREFS: Prefs = { hidden: [], extra: [...DEFAULT_EXTRAS], insights: true };

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<Prefs>;
    if (!Array.isArray(p.hidden) || !Array.isArray(p.extra)) return DEFAULT_PREFS;
    return {
      hidden: p.hidden.filter((x) => typeof x === 'string'),
      extra: p.extra.filter((x) => typeof x === 'string'),
      insights: p.insights !== false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function matchesQuery(label: string, aliases: string[], query: string): boolean {
  const n = normRatio(query);
  if (n.length < 1) return false;
  if (normRatio(label).includes(n)) return true;
  return aliases.some((a) => normRatio(a).startsWith(n));
}

export default function CompetitionPanel({
  symbol,
  peers,
  onContext,
}: {
  symbol: string;
  peers: PeerInfo[];
  onContext?: (q: string) => void;
}) {
  const basis = useBasis();
  const basisView = basis.resolution.available.length > 0 ? basis.view : undefined;
  const fundamentals = useLive((s) => s.fundamentals);
  const snapshots = useLive((s) => s.snapshots);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [sheet, setSheet] = useState<PeerComparison | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [editor, setEditor] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SuggestHit[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [sort, setSort] = useState<{ id: string; dir: 1 | -1 } | null>(null);
  // Screener shareholding pattern (promoter/FII). The quote-feed proxy in
  // analysis metrics is 0/missing for many names — e.g. Lupin shows 0%
  // here while the pattern panel reports 46.84%. Pattern wins.
  const [holdings, setHoldings] = useState<Record<string, ShareholdingRow>>({});

  useEffect(() => {
    let live = true;
    loadShareholdingMap()
      .then((map) => { if (live) setHoldings(map); })
      .catch(() => { /* fall back to metrics-only holdings */ });
    return () => { live = false; };
  }, []);

  const save = (next: Prefs) => {
    setPrefs(next);
    try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };

  useEffect(() => {
    let live = true;
    setStatus('loading');
    setSheet(null);
    setSort(null);
    fetchScreenerCompany(symbol, basisView)
      .then((data) => {
        if (!live) return;
        if (data && data.columns?.length && data.rows?.length) {
          setSheet(data);
          setStatus('ready');
        } else setStatus('error');
      })
      .catch(() => { if (live) setStatus('error'); });
    return () => { live = false; };
  }, [symbol, basisView]);

  const rows: ViewRow[] = useMemo(() => {
    if (sheet) {
      return sheet.rows.map((r) => ({
        key: r.companyId,
        symbol: r.self ? symbol : r.symbol,
        name: r.name,
        self: r.self,
        note: r.note,
        cells: r.cells,
      }));
    }
    if (status !== 'error') return [];
    const seen = new Set<string>();
    const out: ViewRow[] = [];
    const push = (sym: string, name: string, self: boolean) => {
      if (!sym || seen.has(sym)) return;
      seen.add(sym);
      out.push({ key: sym, symbol: sym, name, self, note: null, cells: null });
    };
    push(symbol, fundamentals[symbol]?.name ?? symbol, true);
    for (const p of peers) push(p.symbol, p.name ?? p.symbol, false);
    return out;
  }, [sheet, status, symbol, peers, fundamentals]);

  const symKey = rows.map((r) => r.symbol).filter(Boolean).join(',');
  useEffect(() => {
    const list = symKey.split(',').filter(Boolean);
    if (list.length) void ensureFundamentals(list);
  }, [symKey]);

  const columns = useMemo(
    () => layoutPeerColumns(sheet?.columns ?? [], prefs.extra, new Set(prefs.hidden), prefs.insights),
    [sheet, prefs],
  );

  const numberFor = (row: ViewRow, col: ShownColumn): number | null => {
    if (col.screenerIndex != null && row.cells) return row.cells[col.screenerIndex]?.value ?? null;
    if (!col.ratioId || !row.symbol) return null;
    const analysis = fundamentals[row.symbol];
    if (!analysis) return null;
    if (col.ratioId === 'cmp') {
      const live = snapshots[row.symbol]?.price;
      if (live != null && Number.isFinite(live)) return live;
    }
    const sh = holdings[row.symbol.toUpperCase()];
    return ratioById(col.ratioId)?.read(analysis, sh ? { promoter: sh.promoter, fii: sh.fii } : undefined) ?? null;
  };

  const textFor = (row: ViewRow, col: ShownColumn): string => {
    if (col.screenerIndex != null && row.cells) return row.cells[col.screenerIndex]?.text ?? '—';
    const def = col.ratioId ? ratioById(col.ratioId) : undefined;
    return def ? formatRatio(numberFor(row, col), def.format) : '—';
  };

  const ordered = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.id === sort.id);
    return [...rows].sort((a, b) => {
      if (!col || sort.id === 'name') return a.name.localeCompare(b.name) * sort.dir;
      const av = numberFor(a, col);
      const bv = numberFor(b, col);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return (av - bv) * sort.dir;
    });
  }, [rows, sort, columns, fundamentals, snapshots, holdings]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      fetch(`/api/macro?suggest=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((res) => (res.ok ? res.json() as Promise<SuggestHit[]> : []))
        .then((data) => { if (!ctrl.signal.aborted) setHits(Array.isArray(data) ? data : []); })
        .catch(() => { if (!ctrl.signal.aborted) setHits([]); });
    }, 220);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [query]);

  const localHits = query.trim()
    ? RATIO_DEFS.filter((d) => matchesQuery(d.label, d.aliases, query)).slice(0, 6)
    : [];
  const remoteHits = hits.filter((h) => {
    const def = resolveRatio(h.name);
    return def && !localHits.some((d) => d.id === def.id);
  }).slice(0, 5);

  const addRatio = (raw: string) => {
    const blocked = ratioQueryNote(raw);
    const def = resolveRatio(raw);
    if (blocked && !def) {
      setMsg(blocked);
      return;
    }
    if (!def) {
      setMsg('That ratio is not in this peer feed. Try PEG, ROE, Debt to equity, or FII holding.');
      return;
    }
    const owned = sheet?.columns.find((c) => ratioRepresentedBy(c) === def.id);
    if (owned) {
      save({
        ...prefs,
        hidden: prefs.hidden.filter((id) => id !== owned.id),
        insights: owned.group === 'key-insights' ? true : prefs.insights,
      });
    } else if (!prefs.extra.includes(def.id)) {
      save({ ...prefs, extra: [...prefs.extra, def.id], hidden: prefs.hidden.filter((id) => id !== def.id) });
    }
    setQuery('');
    setHits([]);
    setMsg(null);
  };

  const onSort = (id: string) => {
    setSort((prev) => {
      if (prev?.id === id) return { id, dir: (prev.dir === 1 ? -1 : 1) as 1 | -1 };
      return { id, dir: id === 'name' ? 1 : -1 };
    });
  };

  const catalog = RATIO_DEFS.filter((d) => !sheet?.columns.some((c) => ratioRepresentedBy(c) === d.id));
  const crumb = sheet?.broad && sheet.industry && sheet.broad !== sheet.industry
    ? { broad: sheet.broad, industry: sheet.industry }
    : null;

  return (
    <div className="panel reveal peer-compare">
      <div className="peer-head">
        <div className="panel-title">
          <h3>Peer comparison</h3>
          <span className="hint">
            {status === 'ready' && sheet
              ? `${sheet.rows.length} companies · ${sheet.medianLabel}`
              : status === 'loading'
                ? 'loading ratios'
                : 'saved competitors'}
          </span>
        </div>
        {(crumb || sheet?.industry || sheet?.broad) && (
          <div className="peer-kicker">
            {crumb ? (
              <>
                {crumb.broad}
                <span>›</span>
                {crumb.industry}
              </>
            ) : (
              sheet?.industry || sheet?.broad
            )}
          </div>
        )}
        <div className="peer-tools">
          <form
            className="peer-add"
            onSubmit={(e) => {
              e.preventDefault();
              addRatio(query);
            }}
          >
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setMsg(null); }}
              placeholder="Add a ratio — PEG, ROE, Debt to equity"
              aria-label="Add a ratio"
              autoComplete="off"
            />
            {query.trim().length > 0 && (localHits.length > 0 || remoteHits.length > 0 || hits.length > 0) && (
              <ul className="peer-suggest" role="listbox">
                {localHits.map((d) => (
                  <li key={d.id}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => addRatio(d.label)}>
                      {d.label}
                      <em>{d.hint}</em>
                    </button>
                  </li>
                ))}
                {remoteHits.map((h) => (
                  <li key={h.name}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => addRatio(h.name)}>
                      {h.name}
                      <em>{h.description}</em>
                    </button>
                  </li>
                ))}
                {!localHits.length && !remoteHits.length && hits.slice(0, 4).map((h) => (
                  <li key={h.name} className="miss">{h.name} — not in this feed</li>
                ))}
              </ul>
            )}
          </form>
          <label className="peer-check">
            <input
              type="checkbox"
              checked={prefs.insights}
              onChange={(e) => save({ ...prefs, insights: e.target.checked })}
            />
            Key insights
          </label>
          <button type="button" className={cls('peer-edit', editor && 'on')} onClick={() => setEditor((v) => !v)}>
            Edit columns
          </button>
        </div>
      </div>

      {msg && <p className="peer-msg">{msg}</p>}

      {editor && (
        <div className="peer-editor">
          {sheet && sheet.columns.length > 0 && (
            <>
              <h4>On this peer set</h4>
              {sheet.columns.map((c) => (
                <label key={c.id} className="peer-check">
                  <input
                    type="checkbox"
                    checked={!prefs.hidden.includes(c.id) && (c.group !== 'key-insights' || prefs.insights)}
                    onChange={(e) => {
                      const hidden = e.target.checked
                        ? prefs.hidden.filter((id) => id !== c.id)
                        : [...prefs.hidden, c.id];
                      save({
                        ...prefs,
                        hidden,
                        insights: c.group === 'key-insights' && e.target.checked ? true : prefs.insights,
                      });
                    }}
                  />
                  <span>{c.unit ? `${c.unit} ` : ''}{c.label}</span>
                </label>
              ))}
            </>
          )}
          <h4>Ratios you can add</h4>
          {catalog.map((d) => (
            <label key={d.id} className="peer-check">
              <input
                type="checkbox"
                checked={prefs.extra.includes(d.id) && !prefs.hidden.includes(d.id)}
                onChange={(e) => {
                  const extra = e.target.checked
                    ? (prefs.extra.includes(d.id) ? prefs.extra : [...prefs.extra, d.id])
                    : prefs.extra.filter((id) => id !== d.id);
                  save({ ...prefs, extra, hidden: prefs.hidden.filter((id) => id !== d.id) });
                }}
              />
              <span>{d.label}</span>
            </label>
          ))}
          <button
            type="button"
            className="peer-reset"
            onClick={() => save(DEFAULT_PREFS)}
          >
            Reset columns
          </button>
        </div>
      )}

      {status === 'loading' && <div className="empty">Loading peer ratios…</div>}

      {status === 'error' && !rows.length && (
        <div className="empty">No peer comparison for {symbol} yet.</div>
      )}

      {status !== 'loading' && rows.length > 0 && (
        <div className="peer-scroll">
          <table className="peer-table">
            <thead>
              <tr>
                <th className="peer-co" onClick={() => onSort('name')}>
                  {sheet?.nameHeader ?? 'Company'}
                  {sort?.id === 'name' ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
                </th>
                {columns.map((c) => (
                  <th key={c.id} title={c.hint ?? c.label} onClick={() => onSort(c.id)}>
                    {c.unit && <span className="peer-unit">{c.unit}</span>}
                    {c.label}
                    {sort?.id === c.id ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordered.map((r) => (
                <tr key={r.key} className={r.self ? 'is-self' : undefined}>
                  <td className="peer-co" title={r.note ?? undefined}>
                    <span className="peer-co-in">
                      {r.symbol && !r.self ? (
                        <button type="button" className="peer-co-name" title={r.name} onClick={() => r.symbol && openStock(r.symbol)}>{r.name}</button>
                      ) : (
                        <strong className="peer-co-name" title={r.name}>{r.name}</strong>
                      )}
                      {r.symbol && !r.self && onContext && (
                        <button
                          type="button"
                          className="peer-ai"
                          onClick={() => onContext(`compare ${symbol} vs ${r.symbol}`)}
                        >
                          Compare
                        </button>
                      )}
                    </span>
                  </td>
                  {columns.map((c) => (
                    <td key={c.id}>
                      {c.ratioId === 'cmp' && r.symbol ? (
                        <LivePrice quoteKey={r.symbol} price={numberFor(r, c)} live={snapshots[r.symbol]?.price != null} />
                      ) : (
                        textFor(r, c)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="peer-co">{sheet?.medianLabel ?? 'Median'}</td>
                {columns.map((c) => {
                  if (c.screenerIndex != null && sheet) {
                    return <td key={c.id}>{sheet.median[c.screenerIndex]?.text ?? '—'}</td>;
                  }
                  const def = c.ratioId ? ratioById(c.ratioId) : undefined;
                  const nums = rows.map((r) => numberFor(r, c)).filter((n): n is number => n != null);
                  return <td key={c.id}>{def ? formatRatio(medianOf(nums), def.format) : '—'}</td>;
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
