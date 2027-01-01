import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLive } from '../ws';
import { cls, fmt, fmtMarketCap, fmtPct } from '../format';
import { loadTech } from '../lib/screenData';
import type { TechRow } from '../lib/lenses';
import { loadSectorAnalysis, type SectorAnalysis } from '../lib/sectorAnalysis';
import { buildOverallRanking, type OverallRankRow } from '../lib/overallRanking';
import { useCreditRatings } from '../lib/creditRatings';
import { overallScoreLabel } from '../lib/insightScore';
import {
  defaultSortDir,
  scoreOf,
  sortInsightRows,
  type InsightSortKey,
  type ScoreField,
  type SortDir,
} from '../lib/insightTable';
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

const HORIZONS: { id: Horizon; label: string; field: ScoreField }[] = [
  { id: 'overall', label: 'Overall', field: 'overall' },
  { id: 'long', label: 'Long term', field: 'fundamental' },
  { id: 'short', label: 'Short term', field: 'technical' },
];

const SCORE_COLUMNS: { label: string; field: ScoreField }[] = [
  { label: 'Overall', field: 'overall' },
  { label: 'Long term', field: 'fundamental' },
  { label: 'Short term', field: 'technical' },
];

const PAGE = 40;

type Align = 'text' | 'num';

function toneOf(score: number): 'up' | 'down' | 'amber' {
  if (score >= 58) return 'up';
  if (score >= 45) return 'amber';
  return 'down';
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
  const creditRatings = useCreditRatings();
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const horizonParam = searchParams.get('horizon');
  const horizon: Horizon = HORIZONS.some((item) => item.id === horizonParam)
    ? (horizonParam as Horizon)
    : 'overall';
  const [sortKey, setSortKey] = useState<InsightSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const setHorizon = (next: Horizon) => {
    if (next === horizon) return;
    const params = new URLSearchParams(searchParams);
    if (next === 'overall') params.delete('horizon');
    else params.set('horizon', next);
    setSortKey(null);
    setSortDir('desc');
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

  const marketCapBySymbol = useMemo(() => {
    const map: Record<string, number> = {};
    for (const stock of universeList) {
      const symbol = String(stock?.symbol ?? '').trim().toUpperCase();
      const mktCap = Number(stock?.mktCap);
      if (symbol && Number.isFinite(mktCap) && mktCap > 0) map[symbol] = mktCap * 1e7;
    }
    return map;
  }, [universeList]);

  const allRows = useMemo(
    () =>
      buildOverallRanking({
        fundamentals,
        techRows,
        sectorAnalysis,
        newsBySymbol,
        creditRatings: creditRatings?.ratings ?? null,
        marketCapBySymbol,
      }),
    [fundamentals, techRows, sectorAnalysis, newsBySymbol, creditRatings, marketCapBySymbol],
  );
  const capBySymbol = useMemo(() => buildCapMap(universeList), [universeList]);

  const sectors = useMemo(() => {
    const set = new Set<string>();
    for (const row of allRows) if (row.sector) set.add(row.sector);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [allRows]);

  const active = HORIZONS.find((item) => item.id === horizon)!;
  const effectiveSortKey: InsightSortKey = sortKey ?? active.field;
  const effectiveSortDir: SortDir = sortKey ? sortDir : 'desc';
  const minimum = Math.max(0, Math.min(100, Number(minScore) || 0));
  const needle = q.trim().toLowerCase();

  const rows = useMemo(() => {
    const filtered = allRows.filter((row) => {
      // The Overall blend includes the Short-term read; a stock with no
      // published technical row would show an overall score with blank Day
      // and Short-term cells and, worse, its reweighted score floated it to
      // the top of this table. Keep it in the Long-term view only.
      if (active.field === 'overall' && row.technical == null) return false;
      const score = scoreOf(row, active.field);
      if (score == null || score < minimum) return false;
      if (sector !== 'all' && row.sector !== sector) return false;
      if (!matchesCapFilter(capBucketOfSymbol(row.symbol, capBySymbol), capFilter)) return false;
      if (needle && !`${row.symbol} ${row.name} ${row.sector}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    return sortInsightRows(filtered, effectiveSortKey, effectiveSortDir, active.field);
  }, [allRows, active.field, minimum, sector, needle, capFilter, capBySymbol, effectiveSortKey, effectiveSortDir]);

  useEffect(() => {
    setLimit(PAGE);
  }, [horizon, minimum, sector, needle, capFilter, effectiveSortKey, effectiveSortDir]);

  const visible = rows.slice(0, limit);

  const handleSort = (key: InsightSortKey) => {
    if (effectiveSortKey === key) {
      setSortKey(key);
      setSortDir(effectiveSortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir(defaultSortDir(key));
    }
  };

  const sortHeader = (key: InsightSortKey, label: string, align: Align = 'num', title?: string) => {
    const isActive = effectiveSortKey === key;
    const ariaSort = isActive ? (effectiveSortDir === 'asc' ? 'ascending' : 'descending') : 'none';
    return (
      <th
        key={key}
        className={align === 'text' ? 'ib-col-text' : 'ib-col-num'}
        aria-sort={ariaSort}
        title={title}
      >
        <button
          type="button"
          className={cls('ib-sort', isActive && 'is-active')}
          onClick={() => handleSort(key)}
          title={title ?? `Sort by ${label}`}
        >
          {label}
          {isActive && (
            <span className="ib-sort-arrow" aria-hidden="true">
              {effectiveSortDir === 'asc' ? '↑' : '↓'}
            </span>
          )}
        </button>
      </th>
    );
  };

  return (
    <section className="panel" style={{ marginBottom: 16 }}>
      <div className="panel-title">
        <div>
          <h3>Insights</h3>
          <div className="hint" style={{ marginTop: 4, textTransform: 'none', letterSpacing: 0, lineHeight: 1.55 }}>
            Rank stocks by the Insights scores — Overall blends technical, fundamental, credit, news, guidance and sector;
            Long term is the fundamental model; Short term is the daily technical read. Click any column heading to sort.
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
          <table className="ib-table">
            <colgroup>
              <col className="ib-w-sym" />
              <col className="ib-w-name" />
              <col className="ib-w-cap" />
              <col className="ib-w-price" />
              <col className="ib-w-day" />
              <col className="ib-w-score" />
              <col className="ib-w-score ib-w-score-wide" />
              <col className="ib-w-score ib-w-score-wide" />
              <col className="ib-w-rating" />
            </colgroup>
            <thead>
              <tr>
                {sortHeader('symbol', 'Symbol', 'text')}
                {sortHeader('name', 'Name', 'text')}
                {sortHeader('marketCap', 'Market cap')}
                {sortHeader('price', 'Price')}
                {sortHeader('changePct', 'Day')}
                {SCORE_COLUMNS.map((column) =>
                  sortHeader(
                    column.field,
                    column.label,
                    'num',
                    column.field === active.field ? `${column.label} (selected horizon)` : undefined,
                  ),
                )}
                {sortHeader('rating', 'Rating', 'text', `Rating for the selected ${active.label} horizon`)}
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
                    <td className="ib-col-text">
                      <span className="sym-cell ib-symbol">{r.symbol}</span>
                    </td>
                    <td className="ib-col-text ib-name" title={r.sector ? `${r.name} · ${r.sector}` : r.name}>
                      {r.name}
                    </td>
                    <td className="ib-col-num mono">{fmtMarketCap(r.marketCap)}</td>
                    <td className="ib-col-num mono">{r.price == null ? '—' : fmt(r.price)}</td>
                    <td className={cls('ib-col-num mono', r.changePct == null ? 'dim' : r.changePct >= 0 ? 'up' : 'down')}>
                      {r.changePct == null ? '—' : fmtPct(r.changePct)}
                    </td>
                    {SCORE_COLUMNS.map((column) => {
                      const value = scoreOf(r, column.field);
                      const isSelected = column.field === active.field;
                      return (
                        <td
                          key={column.field}
                          className={cls(
                            'ib-col-num mono',
                            value == null ? 'dim' : toneOf(value),
                            isSelected && 'ib-score-active',
                          )}
                        >
                          {isSelected ? <b>{scoreText(value)}</b> : scoreText(value)}
                        </td>
                      );
                    })}
                    <td className={cls('ib-col-text', toneOf(score))}>{rating}</td>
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
