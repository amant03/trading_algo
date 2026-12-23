import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLive } from '../ws';
import { cls, fmt, fmtPct } from '../format';
import { loadTech } from '../lib/screenData';
import type { TechRow } from '../lib/lenses';
import { loadSectorAnalysis, type SectorAnalysis } from '../lib/sectorAnalysis';
import { buildOverallRanking, type OverallRankRow } from '../lib/overallRanking';
import { overallScoreLabel } from '../lib/insightScore';
import { openStock } from '../lib/stockNav';
import CapFilter from './CapFilter';
import {
  DEFAULT_CAP_FILTER,
  INDIA_CAP_BUCKETS,
  buildCapMap,
  capBucketOfSymbol,
  matchesCapFilter,
  type CapFilterState,
} from '../lib/capFilter';

type Horizon = 'overall' | 'long' | 'short';

const HORIZONS: { id: Horizon; label: string; field: 'overall' | 'fundamental' | 'technical' }[] = [
  { id: 'overall', label: 'Overall', field: 'overall' },
  { id: 'long', label: 'Long term', field: 'fundamental' },
  { id: 'short', label: 'Short term', field: 'technical' },
];

const PAGE = 40;

function toneOf(score: number): 'up' | 'down' | 'amber' {
  if (score >= 58) return 'up';
  if (score >= 45) return 'amber';
  return 'down';
}

function scoreOf(row: OverallRankRow, field: 'overall' | 'fundamental' | 'technical'): number | null {
  if (field === 'overall') return row.overall;
  if (field === 'fundamental') return row.fundamental;
  return row.technical;
}

function scoreText(score: number | null): string {
  return score == null ? '—' : String(Math.round(score));
}

export default function InsightBoard() {
  const fundamentals = useLive((s) => s.fundamentals);
  const newsBySymbol = useLive((s) => s.newsBySymbol);
  const universeList = useLive((s) => s.universe);
  const [techRows, setTechRows] = useState<TechRow[]>([]);
  const [sectorAnalysis, setSectorAnalysis] = useState<SectorAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const horizonParam = searchParams.get('horizon');
  const horizon: Horizon = HORIZONS.some((item) => item.id === horizonParam)
    ? (horizonParam as Horizon)
    : 'overall';
  const setHorizon = (next: Horizon) => {
    if (next === horizon) return;
    const params = new URLSearchParams(searchParams);
    if (next === 'overall') params.delete('horizon');
    else params.set('horizon', next);
    setSearchParams(params);
  };
  const [q, setQ] = useState('');
  const [minScore, setMinScore] = useState('');
  const [sector, setSector] = useState('all');
  const [capFilter, setCapFilter] = useState<CapFilterState>(DEFAULT_CAP_FILTER);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    let live = true;
    setLoading(true);
    loadTech()
      .then((data) => {
        if (live) setTechRows(data.rows ?? []);
      })
      .catch(() => {
        if (live) setTechRows([]);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    loadSectorAnalysis()
      .then((data) => {
        if (live) setSectorAnalysis(data);
      })
      .catch(() => {
        if (live) setSectorAnalysis(null);
      });
    return () => {
      live = false;
    };
  }, []);

  const allRows = useMemo(
    () => buildOverallRanking({ fundamentals, techRows, sectorAnalysis, newsBySymbol }),
    [fundamentals, techRows, sectorAnalysis, newsBySymbol],
  );
  const capBySymbol = useMemo(() => buildCapMap(universeList), [universeList]);

  const sectors = useMemo(() => {
    const set = new Set<string>();
    for (const row of allRows) if (row.sector) set.add(row.sector);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [allRows]);

  const active = HORIZONS.find((item) => item.id === horizon)!;
  const minimum = Math.max(0, Math.min(100, Number(minScore) || 0));
  const needle = q.trim().toLowerCase();

  const rows = useMemo(() => {
    const filtered = allRows.filter((row) => {
      const score = scoreOf(row, active.field);
      if (score == null || score < minimum) return false;
      if (sector !== 'all' && row.sector !== sector) return false;
      if (!matchesCapFilter(capBucketOfSymbol(row.symbol, capBySymbol), capFilter)) return false;
      if (needle && !`${row.symbol} ${row.name} ${row.sector}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    filtered.sort((a, b) =>
      (scoreOf(b, active.field) ?? -1) - (scoreOf(a, active.field) ?? -1)
      || b.overall - a.overall
      || a.symbol.localeCompare(b.symbol));
    return filtered;
  }, [allRows, active.field, minimum, sector, needle, capFilter, capBySymbol]);

  useEffect(() => {
    setLimit(PAGE);
  }, [horizon, minimum, sector, needle, capFilter]);

  const visible = rows.slice(0, limit);
  const scoreHeaders = HORIZONS.filter((item) => item.id !== horizon).map((item) => item.label);
  const scoreFields = HORIZONS.filter((item) => item.id !== horizon).map((item) => item.field);

  return (
    <section className="panel" style={{ marginBottom: 16 }}>
      <div className="panel-title">
        <div>
          <h3>Insights</h3>
          <div className="hint" style={{ marginTop: 4, textTransform: 'none', letterSpacing: 0, lineHeight: 1.55 }}>
            Rank stocks by the Insights scores — Overall blends technical, fundamental, credit, news, guidance and sector;
            Long term is the fundamental model; Short term is the daily technical read. Filter by the minimum score.
          </div>
        </div>
        <span className="hint">{rows.length} of {allRows.length} stocks</span>
      </div>

      <div className="ts-toolbar">
        <div className="seg" role="tablist" aria-label="Insights score horizon">
          {HORIZONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={horizon === item.id ? 'active' : ''}
              onClick={() => setHorizon(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          Min score
          <input
            className="ts-search"
            type="number"
            min={0}
            max={100}
            step={1}
            value={minScore}
            onChange={(event) => setMinScore(event.target.value)}
            placeholder="0"
            style={{ width: 74 }}
            aria-label="Minimum score"
          />
        </label>
        <select className="ts-select" value={sector} onChange={(event) => setSector(event.target.value)} aria-label="Sector">
          <option value="all">All sectors</option>
          {sectors.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <CapFilter value={capFilter} onChange={setCapFilter} buckets={INDIA_CAP_BUCKETS} />
        <input
          className="ts-search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Filter symbol or name…"
          aria-label="Filter insights ranking"
        />
      </div>

      {visible.length ? (
        <div className="table-wrap ts-wrap">
          <table>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Last</th>
                <th>Day</th>
                <th>{active.label}</th>
                <th>Rating</th>
                {scoreHeaders.map((header) => <th key={header}>{header}</th>)}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const score = scoreOf(r, active.field);
                if (score == null) return null;
                const rating = overallScoreLabel(score);
                return (
                  <tr
                    key={r.symbol}
                    onClick={() => openStock(r.symbol, 'tab=insights')}
                    tabIndex={0}
                    role="link"
                    aria-label={`Open ${r.symbol} insights`}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openStock(r.symbol, 'tab=insights');
                      }
                    }}
                  >
                    <td>
                      <div className="sym-cell">{r.symbol}</div>
                      <div className="name-cell">{r.name}{r.sector ? ` · ${r.sector}` : ''}</div>
                      <button
                        type="button"
                        className="lens-open"
                        onClick={(event) => {
                          event.stopPropagation();
                          openStock(r.symbol, 'tab=insights');
                        }}
                      >
                        Open insights
                      </button>
                    </td>
                    <td className="mono">{r.price == null ? '—' : fmt(r.price)}</td>
                    <td className={cls('mono', (r.changePct ?? 0) >= 0 ? 'up' : 'down')}>
                      {r.changePct == null ? '—' : fmtPct(r.changePct)}
                    </td>
                    <td className={cls('mono', toneOf(score))}><b>{Math.round(score)}</b></td>
                    <td className={toneOf(score)}>{rating}</td>
                    {scoreFields.map((field) => {
                      const other = scoreOf(r, field);
                      return (
                        <td key={field} className={cls('mono', other == null ? 'dim' : toneOf(other))}>
                          {scoreText(other)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          {allRows.length === 0
            ? (loading || Object.keys(fundamentals).length === 0
                ? 'Loading the Insights scores…'
                : 'Insights scores appear once the fundamental and technical files load.')
            : `No stock matches this filter. Lower the minimum score, change the market-cap filter, or clear the search.`}
        </div>
      )}
      {visible.length < rows.length && (
        <button type="button" className="ts-more" onClick={() => setLimit((n) => n + PAGE)}>
          Show {Math.min(PAGE, rows.length - visible.length)} more
        </button>
      )}
    </section>
  );
}
