import { useEffect, useMemo, useState } from 'react';
import { openStock } from '../lib/stockNav';
import { useLive } from '../ws';
import { fmt, cls } from '../format';
import { GradeBadge } from './Badge';
import SharedLivePrice from './LivePrice';
import CapFilter from './CapFilter';
import {
  DEFAULT_CAP_FILTER,
  INDIA_CAP_BUCKETS,
  buildCapMap,
  capBucketOfSymbol,
  matchesCapFilter,
  type CapBucket,
  type CapFilterState,
} from '../lib/capFilter';
import type { StockAnalysis } from '../types';

type Preset = 'elite' | 'high' | 'solid';

const PRESETS: { id: Preset; label: string; min: number; hint: string }[] = [
  { id: 'elite', label: 'Elite', min: 72, hint: 'Blended ≥72 — same score as the stock page' },
  { id: 'high', label: 'High', min: 56, hint: 'Blended ≥56 — same score as the stock page' },
  { id: 'solid', label: 'Solid', min: 48, hint: 'Blended ≥48 — same score as the stock page' },
];

function scoreTone(score: number): 'up' | 'amber' | 'down' {
  if (score >= 72) return 'up';
  if (score >= 56) return 'amber';
  return 'down';
}

function ScreenMark({ label, score, grade }: { label: string; score: number; grade: string }) {
  const tone = scoreTone(score);
  return (
    <div className="ts-mark" title={`${label} ${score}/100 · ${grade}`}>
      <div className="ts-mark-top">
        <span className="ts-mark-lab">{label}</span>
        <GradeBadge grade={grade} />
      </div>
      <div className="ts-bar">
        <span className={tone} style={{ width: `${Math.max(4, Math.min(100, score))}%` }} />
      </div>
      <div className={cls('ts-mark-n', tone)}>{score}</div>
    </div>
  );
}

const PAGE = 40;

function LivePrice({ symbol, fallback }: { symbol: string; fallback: number }) {
  const livePrice = useLive((s) => s.snapshots[symbol]?.price);
  const live = livePrice != null && livePrice > 0 && Number.isFinite(livePrice);
  return <SharedLivePrice quoteKey={symbol} price={live ? livePrice : fallback} live={live} />;
}

export default function TripleScreener({
  onInspect,
  active,
  capFilter: sharedCapFilter,
  onCapFilterChange,
}: {
  onInspect?: (symbol: string) => void;
  active?: string | null;
  /** Shared with LensBoard so the score-board charts honour the same cap filter. */
  capFilter?: CapFilterState;
  onCapFilterChange?: (next: CapFilterState) => void;
}) {
  const fundamentals = useLive((s) => s.fundamentals);
  const universeList = useLive((s) => s.universe);
  const [preset, setPreset] = useState<Preset>('high');
  const [q, setQ] = useState('');
  const [sector, setSector] = useState('all');
  const [ownCapFilter, setOwnCapFilter] = useState<CapFilterState>(DEFAULT_CAP_FILTER);
  const [limit, setLimit] = useState(PAGE);
  const capFilter = sharedCapFilter ?? ownCapFilter;
  const setCapFilter: (next: CapFilterState) => void = onCapFilterChange ?? setOwnCapFilter;

  const capOf = useMemo(() => buildCapMap(universeList), [universeList]);

  const capLabel = (symbol: string): CapBucket => capBucketOfSymbol(symbol, capOf);

  const min = PRESETS.find((p) => p.id === preset)!.min;
  const needle = q.trim().toLowerCase();

  const universe = useMemo(() => Object.values(fundamentals).filter((f) => f?.screens?.buffett && f.screens.lynch && f.screens.graham), [fundamentals]);

  const sectors = useMemo(() => {
    const set = new Set<string>();
    for (const f of universe) if (f.sector) set.add(f.sector);
    return [...set].sort();
  }, [universe]);

  const rows = useMemo(() => {
    const out: (StockAnalysis & { floor: number })[] = [];
    for (const f of universe) {
      // Rank by the HEADLINE blended verdict score — the exact number the
      // stock page shows. Filtering by the floor (weakest screen) hid
      // high-blended names (e.g. MAHABANK 82 with Graham 58); floor stays
      // visible as the "weakest link" column.
      const v = f.verdict?.score;
      if (v == null || !isFinite(v) || v < min) continue;
      const b = f.screens.buffett.score;
      const l = f.screens.lynch.score;
      const g = f.screens.graham.score;
      if (![b, l, g].every((s) => typeof s === 'number' && isFinite(s))) continue;
      if (sector !== 'all' && f.sector !== sector) continue;
      if (!matchesCapFilter(capBucketOfSymbol(f.symbol, capOf), capFilter)) continue;
      if (needle) {
        const blob = `${f.symbol} ${f.name ?? ''} ${f.sector ?? ''}`.toLowerCase();
        if (!blob.includes(needle)) continue;
      }
      out.push({ ...f, floor: Math.min(b, l, g) });
    }
    out.sort((a, b) => b.verdict.score - a.verdict.score || b.floor - a.floor);
    return out;
  }, [universe, min, sector, needle, capFilter, capOf]);

  const presetMeta = PRESETS.find((p) => p.id === preset)!;
  const visible = rows.slice(0, limit);

  useEffect(() => {
    setLimit(PAGE);
  }, [preset, sector, capFilter, needle]);

  return (
    <div className="panel reveal reveal-1 ts-panel" style={{ marginBottom: 16 }}>
      <div className="panel-title">
        <div>
          <h3>Fundamental — Buffett + Lynch + Graham</h3>
          <div className="hint" style={{ marginTop: 4, textTransform: 'none', letterSpacing: 0 }}>
            Ranked by the <b>blended verdict</b> — the same 0–100 number each stock page shows.
            Buffett 45% (quality) · Lynch 35% (growth at a fair price) · Graham 20% (margin of safety).
          </div>
        </div>
        <span className="hint">{rows.length} of {universe.length} pass · {presetMeta.hint}</span>
      </div>

      <div className="ts-toolbar">
        <div className="seg" role="tablist" aria-label="Minimum blended verdict score">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" className={p.id === preset ? 'active' : ''} onClick={() => setPreset(p.id)}>
              {p.label} ≥{p.min}
            </button>
          ))}
        </div>
        <CapFilter value={capFilter} onChange={setCapFilter} buckets={INDIA_CAP_BUCKETS} />
        <select className="ts-select" value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Sector">
          <option value="all">All sectors</option>
          {sectors.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input
          className="ts-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter symbol or name…"
          aria-label="Filter screener"
        />
      </div>

      {rows.length ? (
        <div className="table-wrap ts-wrap">
          <table>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Buffett</th>
                <th>Lynch</th>
                <th>Graham</th>
                <th>Weakest</th>
                <th>Last</th>
                <th>Fair value</th>
                <th>MoS</th>
                <th>Blended</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const ratingColor =
                  p.verdict.rating === 'Strong Buy' || p.verdict.rating === 'Buy'
                    ? 'var(--up)'
                    : p.verdict.rating === 'Hold'
                      ? 'var(--amber)'
                      : 'var(--down)';
                return (
                  <tr key={p.symbol} className={active === p.symbol ? 'lens-active' : ''} onClick={() => (onInspect ? onInspect(p.symbol) : openStock(p.symbol))}>
                    <td>
                      <div className="sym-cell">{p.symbol}</div>
                      <div className="name-cell">{p.name ?? p.sector ?? ''} · <span style={{ textTransform: 'capitalize' }}>{capLabel(p.symbol)}-cap</span></div>
                      {onInspect && (
                        <button type="button" className="lens-open" onClick={(e) => { e.stopPropagation(); openStock(p.symbol); }}>
                          Open
                        </button>
                      )}
                    </td>
                    <td><ScreenMark label="quality" score={p.screens.buffett.score} grade={p.screens.buffett.grade} /></td>
                    <td><ScreenMark label="growth" score={p.screens.lynch.score} grade={p.screens.lynch.grade} /></td>
                    <td><ScreenMark label="value" score={p.screens.graham.score} grade={p.screens.graham.grade} /></td>
                    <td className="mono">
                      <b className={scoreTone(p.floor)}>{p.floor}</b>
                    </td>
                    <td className="mono"><LivePrice symbol={p.symbol} fallback={p.price} /></td>
                    <td className="mono">{fmt(p.verdict.fairValueMid)}</td>
                    <td className={cls('mono', p.verdict.marginOfSafety >= 0 ? 'up' : 'down')}>
                      {p.verdict.marginOfSafety > 0 ? '+' : ''}{p.verdict.marginOfSafety}%
                    </td>
                    <td>
                      <div className="mono" style={{ color: ratingColor, fontWeight: 700 }}>{p.verdict.rating}</div>
                      <div className="dim" style={{ fontSize: 11 }}>{p.verdict.score}/100 · {p.verdict.grade}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          {universe.length
            ? `No names with blended score ${presetMeta.label} (≥${min})${sector !== 'all' ? ` in ${sector}` : ''}. Try Solid, or clear the sector filter.`
            : 'Analyst screens load with the nightly coverage file — they will appear here once analysis.json is in.'}
        </div>
      )}
      {visible.length < rows.length && (
        <button type="button" className="ts-more" onClick={() => setLimit((n) => n + PAGE)}>
          Show {Math.min(PAGE, rows.length - visible.length)} more · {rows.length - visible.length} hidden
        </button>
      )}
      {rows.length > 0 && (
        <div className="hint" style={{ padding: '8px 4px 0', lineHeight: 1.55 }}>
          Weakest is the lowest of the three scores — the chain's weak link, shown for context. The ranking
          uses the blended verdict, the same number the stock page shows.
          {rows[0] ? ` Top blended right now: ${rows[0].symbol} (${rows[0].verdict.score}).` : ''}
        </div>
      )}
    </div>
  );
}
