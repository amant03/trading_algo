import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { openStock } from '../lib/stockNav';
import { useLive } from '../ws';
import { fmt, fmtPct, cls } from '../format';
import TripleScreener from './TripleScreener';
import {
  COMBINED_HALF,
  FUNDA_WEIGHTS,
  combineScores,
  fundaBuy,
  fundamentalPoints,
  techBuy,
  type FundaPoint,
  type TechPoint,
  type TechRow,
} from '../lib/lenses';
import { loadTech } from '../lib/screenData';
import { techInfoFor } from '../lib/techInfo';
import { loadSectorAnalysis, type SectorAnalysis } from '../lib/sectorAnalysis';
import { buildOverallRanking } from '../lib/overallRanking';
import { useCreditRatings } from '../lib/creditRatings';
import { OVERALL_WEIGHTS } from '../lib/insightScore';
import InfoTip from './InfoTip';
import CapFilter from './CapFilter';
import {
  DEFAULT_CAP_FILTER,
  INDIA_CAP_BUCKETS,
  buildCapMap,
  capBucketOfSymbol,
  matchesCapFilter,
  type CapFilterState,
} from '../lib/capFilter';
import type { StockAnalysis } from '../types';

type Lens = 'technical' | 'fundamental' | 'combined' | 'overall';
const LENS_IDS: Lens[] = ['technical', 'fundamental', 'combined', 'overall'];

const PAGE = 8;

function toneOf(rating: string | null | undefined): 'up' | 'down' | 'amber' {
  if (rating === 'Strong Buy' || rating === 'Buy') return 'up';
  if (rating === 'Strong Sell' || rating === 'Sell') return 'down';
  return 'amber';
}

function scoreTone(score: number | null): 'up' | 'down' | 'amber' {
  if (score == null) return 'amber';
  return score >= 58 ? 'up' : score >= 45 ? 'amber' : 'down';
}

function scoreText(score: number | null): string {
  return score == null ? '—' : String(Math.round(score));
}

function Sig({ signal }: { signal: TechPoint['signal'] }) {
  if (!signal) return <span className="dim">—</span>;
  const kind = signal === 'Buy' ? 'buy' : signal === 'Sell' ? 'sell' : 'neutral';
  return <span className={cls('sig', kind)}>{signal}</span>;
}

function ScoreChart({
  title,
  hint,
  rows,
  active,
  onPick,
}: {
  title: string;
  hint: string;
  rows: { symbol: string; score: number; rating: string | null }[];
  active: string | null;
  onPick: (symbol: string) => void;
}) {
  return (
    <div className="panel lens-chart">
      <div className="panel-title">
        <h3>{title}</h3>
        <span className="hint">{hint}</span>
      </div>
      {rows.length === 0 ? (
        <div className="empty">No scores yet.</div>
      ) : (
        <div className="lens-bars">
          {rows.map((r) => (
            <button
              key={r.symbol}
              type="button"
              className={cls('lens-pick', active === r.symbol && 'on')}
              onClick={() => onPick(r.symbol)}
            >
              <span className="lens-sym">{r.symbol}</span>
              <span className="lens-track">
                <span className={toneOf(r.rating)} style={{ width: `${Math.max(4, Math.min(100, r.score))}%` }} />
              </span>
              <span className={cls('lens-n', toneOf(r.rating))}>{r.score}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PointTable({ title, weight, rows }: { title: string; weight: string; rows: { label: string; value: string; signal: FundaPoint['signal']; extra?: string }[] }) {
  return (
    <div>
      <div className="lens-sub">
        <span>{title}</span>
        <span>{weight}</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Point</th>
              <th>Value</th>
              <th>Signal</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const info = techInfoFor(r.label);
              return (
                <tr key={r.label}>
                  <td>
                    {r.label}
                    {info && <> <InfoTip above text={info} label={`What ${r.label} means`} /></>}
                    {r.extra ? <div className="name-cell">{r.extra}</div> : null}
                  </td>
                  <td className="mono">{r.value}</td>
                  <td><Sig signal={r.signal} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function LensBoard() {
  const fundamentals = useLive((s) => s.fundamentals);
  const newsBySymbol = useLive((s) => s.newsBySymbol);
  const universeList = useLive((s) => s.universe);
  const [techRows, setTechRows] = useState<TechRow[]>([]);
  const [sectorAnalysis, setSectorAnalysis] = useState<SectorAnalysis | null>(null);
  const [asOf, setAsOf] = useState<string | null>(null);
  const [source, setSource] = useState<string>('');
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const userPick = useRef(false);
  const [liveTech, setLiveTech] = useState<Record<string, TechRow>>({});
  const [techLookup, setTechLookup] = useState<Record<string, 'loading' | 'missing'>>({});
  const techRequested = useRef<Set<string>>(new Set());
  const [searchParams, setSearchParams] = useSearchParams();
  const lensParam = searchParams.get('lens');
  const lens: Lens = LENS_IDS.includes(lensParam as Lens) ? (lensParam as Lens) : 'combined';
  const setLens = (next: Lens) => {
    if (next === lens) return;
    const params = new URLSearchParams(searchParams);
    if (next === 'combined') params.delete('lens');
    else params.set('lens', next);
    setSearchParams(params);
  };
  const [onlyBoth, setOnlyBoth] = useState(false);
  const [capFilter, setCapFilter] = useState<CapFilterState>(DEFAULT_CAP_FILTER);
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    loadTech()
      .then((data) => {
        if (cancel) return;
        setTechRows(data.rows ?? []);
        setAsOf(data.asOf ?? null);
        setSource('automated technical scan');
        setErr(null);
      })
      .catch((e: unknown) => {
        if (cancel) return;
        setErr(e instanceof Error ? e.message : 'Technical scan failed');
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const fundaBySym = useMemo(() => {
    const m = new Map<string, StockAnalysis>();
    for (const f of Object.values(fundamentals)) {
      if (f?.screens?.buffett && f.screens.lynch && f.screens.graham && f.verdict) m.set(f.symbol.toUpperCase(), f);
    }
    return m;
  }, [fundamentals]);

  useEffect(() => {
    let cancel = false;
    loadSectorAnalysis()
      .then((data) => {
        if (!cancel) setSectorAnalysis(data);
      })
      .catch(() => {
        if (!cancel) setSectorAnalysis(null);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const techBySym = useMemo(() => new Map(techRows.map((r) => [r.symbol.toUpperCase(), r])), [techRows]);
  const capBySymbol = useMemo(() => buildCapMap(universeList), [universeList]);

  const creditRatings = useCreditRatings();
  const overallRows = useMemo(
    () =>
      buildOverallRanking({
        fundamentals,
        techRows,
        sectorAnalysis,
        newsBySymbol,
        creditRatings: creditRatings?.ratings ?? null,
      }),
    [fundamentals, techRows, sectorAnalysis, newsBySymbol, creditRatings],
  );

  const techChart = useMemo(
    () => techRows
      .filter((r) => r.techScore != null && matchesCapFilter(capBucketOfSymbol(r.symbol, capBySymbol), capFilter))
      .slice(0, 10)
      .map((r) => ({ symbol: r.symbol, score: r.techScore as number, rating: r.rating })),
    [techRows, capBySymbol, capFilter],
  );

  const fundaChart = useMemo(() => {
    return [...fundaBySym.values()]
      .filter((f) => isFinite(f.verdict.score) && matchesCapFilter(capBucketOfSymbol(f.symbol, capBySymbol), capFilter))
      .sort((a, b) => b.verdict.score - a.verdict.score)
      .slice(0, 10)
      .map((f) => ({ symbol: f.symbol, score: f.verdict.score, rating: f.verdict.rating }));
  }, [fundaBySym, capBySymbol, capFilter]);

  const combinedRows = useMemo(() => {
    const rows: {
      symbol: string;
      name: string;
      tech: TechRow;
      funda: StockAnalysis;
      techScore: number;
      fundaScore: number;
      combined: number;
      both: boolean;
    }[] = [];
    for (const tech of techRows) {
      const funda = fundaBySym.get(tech.symbol);
      if (!funda || tech.techScore == null) continue;
      const combined = combineScores(tech.techScore, funda.verdict.score);
      if (combined == null) continue;
      const both = techBuy(tech.techScore) && fundaBuy(funda.verdict.score, funda.verdict.rating);
      rows.push({
        symbol: tech.symbol,
        name: funda.name ?? tech.name,
        tech,
        funda,
        techScore: tech.techScore,
        fundaScore: funda.verdict.score,
        combined,
        both,
      });
    }
    rows.sort((a, b) => b.combined - a.combined || b.techScore - a.techScore);
    return rows;
  }, [techRows, fundaBySym]);

  const combinedCapRows = useMemo(
    () => combinedRows.filter((r) => matchesCapFilter(capBucketOfSymbol(r.symbol, capBySymbol), capFilter)),
    [combinedRows, capBySymbol, capFilter],
  );

  const combinedChart = useMemo(
    () => combinedCapRows.slice(0, 10).map((r) => ({
      symbol: r.symbol,
      score: r.combined,
      rating: r.combined >= 72 ? 'Strong Buy' : r.combined >= 58 ? 'Buy' : r.combined >= 44 ? 'Hold' : 'Sell',
    })),
    [combinedCapRows],
  );

  useEffect(() => {
    if (userPick.current) return;
    const first = combinedChart[0]?.symbol ?? techChart[0]?.symbol ?? fundaChart[0]?.symbol ?? null;
    if (first && first !== picked) setPicked(first);
  }, [picked, combinedChart, techChart, fundaChart]);

  // Symbols outside the published technical file are looked up live from the
  // TradingView scanner when their detail panel opens, so every fundamental
  // row can still show its technical reading and blended score.
  useEffect(() => {
    if (!open || !picked) return;
    const sym = picked.toUpperCase();
    if (techBySym.has(sym) || liveTech[sym] || techRequested.current.has(sym)) return;
    techRequested.current.add(sym);
    setTechLookup((s) => ({ ...s, [sym]: 'loading' }));
    fetch(`/api/techscreen?symbols=${encodeURIComponent(sym)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`http ${res.status}`);
        return (await res.json()) as { rows?: TechRow[] };
      })
      .then((data) => {
        const row = (data.rows ?? []).find((r) => r.symbol.toUpperCase() === sym) ?? null;
        if (row) {
          setLiveTech((s) => ({ ...s, [sym]: row }));
          setTechLookup((s) => {
            const next = { ...s };
            delete next[sym];
            return next;
          });
        } else {
          setTechLookup((s) => ({ ...s, [sym]: 'missing' }));
        }
      })
      .catch(() => {
        setTechLookup((s) => ({ ...s, [sym]: 'missing' }));
      });
  }, [open, picked, techBySym, liveTech]);

  const pickedKey = picked ? picked.toUpperCase() : null;
  const selectedTech = pickedKey ? techBySym.get(pickedKey) ?? liveTech[pickedKey] ?? null : null;
  const techStatus = pickedKey ? techLookup[pickedKey] : undefined;
  const selectedFunda = pickedKey ? fundaBySym.get(pickedKey) ?? null : null;
  const selectedCombined = selectedTech?.techScore != null && selectedFunda
    ? combineScores(selectedTech.techScore, selectedFunda.verdict.score)
    : null;

  const needle = q.trim().toLowerCase();
  const techVisibleSrc = useMemo(() => {
    return techRows.filter((r) => {
      if (!matchesCapFilter(capBucketOfSymbol(r.symbol, capBySymbol), capFilter)) return false;
      if (!needle) return true;
      return `${r.symbol} ${r.name} ${r.sector}`.toLowerCase().includes(needle);
    });
  }, [techRows, needle, capBySymbol, capFilter]);

  const combinedVisibleSrc = useMemo(() => {
    return combinedCapRows.filter((r) => {
      if (onlyBoth && !r.both) return false;
      if (!needle) return true;
      return `${r.symbol} ${r.name} ${r.funda.sector ?? ''}`.toLowerCase().includes(needle);
    });
  }, [combinedCapRows, onlyBoth, needle]);

  const overallVisibleSrc = useMemo(() => {
    return overallRows.filter((r) => {
      if (!matchesCapFilter(capBucketOfSymbol(r.symbol, capBySymbol), capFilter)) return false;
      if (!needle) return true;
      return `${r.symbol} ${r.name} ${r.sector}`.toLowerCase().includes(needle);
    });
  }, [overallRows, needle, capBySymbol, capFilter]);

  useEffect(() => {
    setLimit(PAGE);
  }, [lens, onlyBoth, needle, capFilter]);

  const pick = (symbol: string, next?: Lens) => {
    userPick.current = true;
    setPicked(symbol);
    setOpen(true);
    if (next) setLens(next);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const oscPoints = selectedTech?.points.filter((p) => p.group === 'oscillator') ?? [];
  const maPoints = selectedTech?.points.filter((p) => p.group === 'ma') ?? [];
  const fundaPoints = selectedFunda ? fundamentalPoints(selectedFunda) : [];

  return (
    <section className="lens-board">
      <div className="hint" style={{ marginBottom: 10, textTransform: 'none', letterSpacing: 0, lineHeight: 1.5 }}>
        Technical {Math.round(COMBINED_HALF * 100)}% · fundamental {Math.round(COMBINED_HALF * 100)}%
        (Buffett {Math.round(FUNDA_WEIGHTS.buffett * 100)} · Lynch {Math.round(FUNDA_WEIGHTS.lynch * 100)} · Graham {Math.round(FUNDA_WEIGHTS.graham * 100)}).
        {source ? ` ${source}.` : ''}
        {asOf ? ` As of ${new Date(asOf).toLocaleString()}.` : ''}
      </div>

      {err && <div className="empty" style={{ marginBottom: 10 }}>{err}</div>}
      {loading && !techRows.length && <div className="dim" style={{ marginBottom: 10, fontSize: 12 }}>Loading technicals…</div>}

      <div className="grid-3" style={{ marginBottom: 16 }}>
        <ScoreChart title="Technical" hint="0–100 · daily chart rating" rows={techChart} active={picked} onPick={(s) => pick(s, 'technical')} />
        <ScoreChart title="Fundamental" hint="0–100 · quality checklists" rows={fundaChart} active={picked} onPick={(s) => pick(s, 'fundamental')} />
        <ScoreChart title="Blended" hint="technical + fundamental · 50/50" rows={combinedChart} active={picked} onPick={(s) => pick(s, 'combined')} />
      </div>

      {open && picked && (
        <div className="lens-modal-back" onClick={() => setOpen(false)}>
        <div
          className="panel lens-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lens-modal-title"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="panel-title">
            <div>
              <h3 id="lens-modal-title">{picked}</h3>
              <div className="hint" style={{ marginTop: 4, textTransform: 'none', letterSpacing: 0 }}>
                {selectedFunda?.name ?? selectedTech?.name ?? ''}
                {selectedTech?.sector || selectedFunda?.sector ? ` · ${selectedFunda?.sector || selectedTech?.sector}` : ''}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="lens-open" onClick={() => openStock(picked)}>Open stock</button>
              <button type="button" className="lens-open" onClick={() => setOpen(false)}>Close</button>
            </div>
          </div>

          <div className="hint" style={{ margin: '10px 0 0', textTransform: 'none', letterSpacing: 0, lineHeight: 1.55 }}>
            One number, built from two: how the chart reads today and how the business checks out — weighted
            equally. Everything below is the detail behind that number.
          </div>

          <div className="lens-formula">
            <div>
              <div className="lens-k">Technical</div>
              <div className={cls('lens-v', toneOf(selectedTech?.rating))}>
                {selectedTech?.techScore ?? '—'}
                <span>/100</span>
              </div>
              <div className="dim">
                {selectedTech?.rating ?? (techStatus === 'loading' ? 'Loading daily rating…' : 'No daily rating')} · oscillators {selectedTech?.osc?.toFixed(2) ?? '—'} · averages {selectedTech?.ma?.toFixed(2) ?? '—'}
              </div>
            </div>
            <div className="lens-op">× {COMBINED_HALF}</div>
            <div>
              <div className="lens-k">Fundamental</div>
              <div className={cls('lens-v', toneOf(selectedFunda?.verdict.rating))}>
                {selectedFunda?.verdict.score ?? '—'}
                <span>/100</span>
              </div>
              <div className="dim">
                {selectedFunda
                  ? `${selectedFunda.verdict.rating} · Buffett ${selectedFunda.screens.buffett.score} · Lynch ${selectedFunda.screens.lynch.score} · Graham ${selectedFunda.screens.graham.score}`
                  : 'No fundamental file for this symbol'}
              </div>
            </div>
            <div className="lens-op">=</div>
            <div>
              <div className="lens-k">Blended score</div>
              <div className={cls('lens-v', selectedCombined == null ? 'amber' : toneOf(selectedCombined >= 58 ? 'Buy' : selectedCombined >= 44 ? 'Neutral' : 'Sell'))}>
                {selectedCombined ?? '—'}
                <span>/100</span>
              </div>
              <div className="dim">
                {selectedTech?.techScore != null && selectedFunda
                  ? `${selectedTech.techScore} × 0.5 + ${selectedFunda.verdict.score} × 0.5`
                  : selectedFunda && techStatus === 'loading'
                    ? 'Loading technical score…'
                    : 'Needs both scores'}
              </div>
            </div>
          </div>

          {selectedTech ? (
            <>
              <div className="grid-2" style={{ marginTop: 14 }}>
                <PointTable
                  title="Oscillators"
                  weight="11 points · equal weight · 50% of technical"
                  rows={oscPoints.map((p) => ({ label: p.label, value: p.value, signal: p.signal }))}
                />
                <PointTable
                  title="Moving averages"
                  weight="15 points · equal weight · 50% of technical"
                  rows={maPoints.map((p) => ({ label: p.label, value: p.value, signal: p.signal }))}
                />
              </div>
              <div className="hint" style={{ marginTop: 8 }}>
                Signals {selectedTech.buy} buy · {selectedTech.neutral} neutral · {selectedTech.sell} sell.
                Oscillator and moving-average scores are the technical scan’s own averages.
              </div>
            </>
          ) : techStatus === 'loading' ? (
            <div className="dim" style={{ marginTop: 12 }}>Loading daily rating for {picked}…</div>
          ) : (
            <div className="empty" style={{ marginTop: 12 }}>
              No NSE daily rating for {picked}. Fundamental details are shown below.
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            {selectedFunda ? (
              <PointTable
                title="Fundamental checklist"
                weight={`Buffett ${Math.round(FUNDA_WEIGHTS.buffett * 100)}% · Lynch ${Math.round(FUNDA_WEIGHTS.lynch * 100)}% · Graham ${Math.round(FUNDA_WEIGHTS.graham * 100)}%`}
                rows={fundaPoints.map((p) => ({ label: p.label, value: p.value, signal: p.signal, extra: p.screen }))}
              />
            ) : (
              <div className="empty">No fundamental file for {picked}.</div>
            )}
          </div>
        </div>
        </div>
      )}

      <div className="ts-toolbar">
        <div className="seg" role="tablist" aria-label="Which ranking table">
          {([
            ['technical', 'Technical table'],
            ['fundamental', 'Fundamental table'],
            ['combined', 'Blended'],
            ['overall', 'Overall score'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" className={lens === id ? 'active' : ''} onClick={() => setLens(id)}>
              {label}
            </button>
          ))}
        </div>
        {lens !== 'fundamental' && (
          <>
            <CapFilter value={capFilter} onChange={setCapFilter} buckets={INDIA_CAP_BUCKETS} />
            <input className="ts-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter symbol or name…" aria-label="Filter lens table" />
          </>
        )}
        {lens === 'combined' && (
          <button type="button" className={cls('lens-open', onlyBoth && 'on')} onClick={() => setOnlyBoth((v) => !v)}>
            {onlyBoth ? 'Showing strong on both' : 'Strong on both'}
          </button>
        )}
      </div>

      {lens === 'fundamental' && (
        <TripleScreener
          onInspect={(s) => pick(s)}
          active={picked}
          capFilter={capFilter}
          onCapFilterChange={setCapFilter}
        />
      )}

      {lens === 'technical' && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-title">
            <h3>Technical ranking</h3>
            <span className="hint">{techVisibleSrc.length} NSE names · daily · oscillator and average readings run −1 (sell) to +1 (buy)</span>
          </div>
          <RankTable
            rows={techVisibleSrc.slice(0, limit).map((r) => ({
              symbol: r.symbol,
              name: r.name,
              sub: r.sector,
              price: r.price,
              changePct: r.changePct,
              cells: [
                { k: 'Osc', v: r.osc == null ? '—' : r.osc.toFixed(2), tone: toneOf(r.osc != null && r.osc > 0.1 ? 'Buy' : r.osc != null && r.osc < -0.1 ? 'Sell' : 'Neutral') },
                { k: 'MAs', v: r.ma == null ? '—' : r.ma.toFixed(2), tone: toneOf(r.ma != null && r.ma > 0.1 ? 'Buy' : r.ma != null && r.ma < -0.1 ? 'Sell' : 'Neutral') },
                { k: 'Score', v: r.techScore == null ? '—' : String(r.techScore), tone: toneOf(r.rating) },
                { k: 'Rating', v: r.rating ?? '—', tone: toneOf(r.rating) },
                { k: 'Signals', v: `${r.buy} / ${r.neutral} / ${r.sell}`, tone: 'amber' as const },
              ],
            }))}
            headers={['Oscillators', 'Moving averages', 'Score', 'Rating', 'Buy / Neutral / Sell']}
            active={picked}
            onPick={(s) => pick(s)}
            onOpen={(s) => openStock(s)}
          />
          {limit < techVisibleSrc.length && (
            <button type="button" className="ts-more" onClick={() => setLimit((n) => n + PAGE)}>
              Show {Math.min(PAGE, techVisibleSrc.length - limit)} more
            </button>
          )}
        </div>
      )}

      {lens === 'combined' && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-title">
            <div>
              <h3>Blended ranking</h3>
              <div className="hint" style={{ marginTop: 4, textTransform: 'none', letterSpacing: 0 }}>
                Sorted by 50% technical + 50% fundamental — one number for "how good does this name look on both reads".
                "Strong on both" means the technical rating is Buy (above 55) and the fundamental verdict is also a Buy (58+).
              </div>
            </div>
            <span className="hint">{combinedVisibleSrc.length} with both scores</span>
          </div>
          <RankTable
            rows={combinedVisibleSrc.slice(0, limit).map((r) => ({
              symbol: r.symbol,
              name: r.name,
              sub: r.funda.sector ?? '',
              price: r.tech.price ?? r.funda.price,
              changePct: r.tech.changePct,
              cells: [
                { k: 'Tech', v: String(r.techScore), tone: toneOf(r.tech.rating) },
                { k: 'Funda', v: String(r.fundaScore), tone: toneOf(r.funda.verdict.rating) },
                { k: 'Combined', v: String(r.combined), tone: toneOf(r.combined >= 58 ? 'Buy' : r.combined >= 44 ? 'Neutral' : 'Sell') },
                { k: 'Agree', v: r.both ? 'Both buy' : 'Split', tone: r.both ? 'up' as const : 'amber' as const },
              ],
            }))}
            headers={['Technical', 'Fundamental', 'Blended', 'Do they agree?']}
            active={picked}
            onPick={(s) => pick(s)}
            onOpen={(s) => openStock(s)}
          />
          {limit < combinedVisibleSrc.length && (
            <button type="button" className="ts-more" onClick={() => setLimit((n) => n + PAGE)}>
              Show {Math.min(PAGE, combinedVisibleSrc.length - limit)} more
            </button>
          )}
          {!loading && combinedRows.length === 0 && (
            <div className="empty">Combined names appear once technicals and the fundamental file both cover a symbol.</div>
          )}
        </div>
      )}

      {lens === 'overall' && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-title">
            <div>
              <h3>Overall score ranking</h3>
              <div className="hint" style={{ marginTop: 4, textTransform: 'none', letterSpacing: 0, lineHeight: 1.55 }}>
                Descending order of the Insights overall score — technical {OVERALL_WEIGHTS.technical}% · fundamental{' '}
                {OVERALL_WEIGHTS.fundamental}% · credit {OVERALL_WEIGHTS.credit}% · news {OVERALL_WEIGHTS.news}% · guidance{' '}
                {OVERALL_WEIGHTS.guidance}% · sector {OVERALL_WEIGHTS.sector}%. Missing inputs are reweighted. Credit uses the
                balance-sheet input where no agency rating is loaded.
              </div>
            </div>
            <span className="hint">{overallVisibleSrc.length} NSE names · {overallRows.length} scored</span>
          </div>
          <RankTable
            rows={overallVisibleSrc.slice(0, limit).map((r) => ({
              symbol: r.symbol,
              name: r.name,
              sub: r.sector,
              price: r.price,
              changePct: r.changePct,
              cells: [
                { k: 'Overall', v: String(r.overall), tone: toneOf(r.label) },
                { k: 'Rating', v: r.label, tone: toneOf(r.label) },
                { k: 'Technical', v: scoreText(r.technical), tone: scoreTone(r.technical) },
                { k: 'Fundamental', v: scoreText(r.fundamental), tone: scoreTone(r.fundamental) },
                { k: 'Credit', v: scoreText(r.credit), tone: scoreTone(r.credit) },
                { k: 'News', v: scoreText(r.news), tone: scoreTone(r.news) },
                { k: 'Guidance', v: scoreText(r.guidance), tone: scoreTone(r.guidance) },
                { k: 'Sector', v: scoreText(r.sectorScore), tone: scoreTone(r.sectorScore) },
              ],
            }))}
            headers={['Overall', 'Rating', 'Technical', 'Fundamental', 'Credit', 'News', 'Guidance', 'Sector']}
            active={picked}
            onPick={(s) => pick(s, 'overall')}
            onOpen={(s) => openStock(s)}
          />
          {limit < overallVisibleSrc.length && (
            <button type="button" className="ts-more" onClick={() => setLimit((n) => n + PAGE)}>
              Show {Math.min(PAGE, overallVisibleSrc.length - limit)} more
            </button>
          )}
          {overallRows.length === 0 && (
            <div className="empty">Overall scores appear once the fundamental file and technical feed load.</div>
          )}
        </div>
      )}
    </section>
  );
}

function RankTable({
  rows,
  headers,
  active,
  onPick,
  onOpen,
}: {
  rows: {
    symbol: string;
    name: string;
    sub: string;
    price: number | null;
    changePct: number | null;
    cells: { k: string; v: string; tone: 'up' | 'down' | 'amber' }[];
  }[];
  headers: string[];
  active: string | null;
  onPick: (symbol: string) => void;
  onOpen: (symbol: string) => void;
}) {
  if (!rows.length) return <div className="empty">Nothing matches this filter.</div>;
  return (
    <div className="table-wrap ts-wrap">
      <table>
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Last</th>
            <th>Day</th>
            {headers.map((h) => <th key={h}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.symbol}
              className={active === r.symbol ? 'lens-active' : ''}
              onClick={() => onPick(r.symbol)}
              tabIndex={0}
              role="link"
              aria-label={`Inspect ${r.symbol}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPick(r.symbol);
                }
              }}
            >
              <td>
                <div className="sym-cell">{r.symbol}</div>
                <div className="name-cell">{r.name}{r.sub ? ` · ${r.sub}` : ''}</div>
                <button type="button" className="lens-open" onClick={(e) => { e.stopPropagation(); onOpen(r.symbol); }}>Open</button>
              </td>
              <td className="mono">{r.price == null ? '—' : fmt(r.price)}</td>
              <td className={cls('mono', (r.changePct ?? 0) >= 0 ? 'up' : 'down')}>{r.changePct == null ? '—' : fmtPct(r.changePct)}</td>
              {r.cells.map((c) => (
                <td key={c.k} className={cls('mono', c.tone)}>{c.v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
