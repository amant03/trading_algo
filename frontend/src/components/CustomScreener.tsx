import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLive } from '../ws';
import { fmt, fmtPct, cls } from '../format';
import { loadTech } from '../lib/screenData';
import type { TechRow } from '../lib/lenses';
import type { StockAnalysis } from '../types';
import './custom-screener.css';

type Unit = 'pct' | 'x' | 'cr' | 'rs' | 'score';
type Group = 'Size' | 'Valuation' | 'Profitability' | 'Growth' | 'Balance sheet' | 'Ownership' | 'Scores';
type Op = 'gte' | 'lte' | 'gt' | 'lt' | 'eq' | 'between';

interface Metric {
  id: string;
  label: string;
  unit: Unit;
  group: Group;
  get: (a: StockAnalysis, tech?: TechRow) => number | null;
}

interface Condition {
  id: string;
  metric: string;
  op: Op;
  min: string;
  max: string;
}

interface Row {
  a: StockAnalysis;
  tech?: TechRow;
  values: Record<string, number | null>;
}

interface SavedScreen {
  name: string;
  conditions: Condition[];
  match: 'all' | 'any';
  sortMetric: string;
  sortDir: 'asc' | 'desc';
}

const METRICS: Metric[] = [
  { id: 'price', label: 'Price', unit: 'rs', group: 'Size', get: (a) => a.price },
  {
    id: 'marketCap',
    label: 'Market cap',
    unit: 'cr',
    group: 'Size',
    get: (a) => (a.marketCap == null ? null : a.marketCap / 1e7),
  },
  { id: 'pe', label: 'P/E', unit: 'x', group: 'Valuation', get: (a) => a.metrics?.pe ?? null },
  { id: 'pb', label: 'P/B', unit: 'x', group: 'Valuation', get: (a) => a.metrics?.pb ?? null },
  { id: 'ps', label: 'P/S', unit: 'x', group: 'Valuation', get: (a) => a.metrics?.ps ?? null },
  { id: 'peg', label: 'PEG', unit: 'x', group: 'Valuation', get: (a) => a.metrics?.peg ?? null },
  {
    id: 'highDistance',
    label: 'Below 52W high',
    unit: 'pct',
    group: 'Valuation',
    get: (a) => {
      const high = a.metrics?.fiftyTwoWeekHigh;
      return high && high > 0 ? ((a.price - high) / high) * 100 : null;
    },
  },
  {
    id: 'upside',
    label: 'Upside to target',
    unit: 'pct',
    group: 'Valuation',
    get: (a) => {
      const target = a.metrics?.targetMean;
      return target && a.price > 0 ? ((target - a.price) / a.price) * 100 : null;
    },
  },
  { id: 'roe', label: 'ROE', unit: 'pct', group: 'Profitability', get: (a) => a.metrics?.roe ?? null },
  { id: 'roce', label: 'ROCE', unit: 'pct', group: 'Profitability', get: (a) => a.metrics?.roce ?? null },
  { id: 'roa', label: 'ROA', unit: 'pct', group: 'Profitability', get: (a) => a.metrics?.roa ?? null },
  {
    id: 'netMargin',
    label: 'Net margin',
    unit: 'pct',
    group: 'Profitability',
    get: (a) => a.metrics?.netMargin ?? null,
  },
  {
    id: 'operatingMargin',
    label: 'Operating margin',
    unit: 'pct',
    group: 'Profitability',
    get: (a) => a.metrics?.operatingMargin ?? null,
  },
  {
    id: 'revenueGrowth',
    label: 'Revenue growth',
    unit: 'pct',
    group: 'Growth',
    get: (a) => a.metrics?.revenueGrowth ?? null,
  },
  {
    id: 'profitGrowth',
    label: 'Profit growth',
    unit: 'pct',
    group: 'Growth',
    get: (a) => a.metrics?.earningsGrowth ?? a.metrics?.growth ?? null,
  },
  {
    id: 'debtToEquity',
    label: 'Debt / equity',
    unit: 'x',
    group: 'Balance sheet',
    get: (a) => a.metrics?.debtToEquity ?? null,
  },
  {
    id: 'currentRatio',
    label: 'Current ratio',
    unit: 'x',
    group: 'Balance sheet',
    get: (a) => a.metrics?.currentRatio ?? null,
  },
  {
    id: 'promoter',
    label: 'Promoter holding',
    unit: 'pct',
    group: 'Ownership',
    get: (a) => a.metrics?.promoterHolding ?? null,
  },
  {
    id: 'fii',
    label: 'FII holding',
    unit: 'pct',
    group: 'Ownership',
    get: (a) => a.metrics?.fiiHolding ?? null,
  },
  {
    id: 'dividendYield',
    label: 'Dividend yield',
    unit: 'pct',
    group: 'Ownership',
    get: (a) => a.metrics?.dividendYield ?? null,
  },
  { id: 'beta', label: 'Beta', unit: 'x', group: 'Balance sheet', get: (a) => a.metrics?.beta ?? null },
  {
    id: 'verdict',
    label: 'Our score',
    unit: 'score',
    group: 'Scores',
    get: (a) => (a.verdict ? a.verdict.score : null),
  },
  {
    id: 'buffett',
    label: 'Buffett score',
    unit: 'score',
    group: 'Scores',
    get: (a) => a.screens?.buffett?.score ?? null,
  },
  {
    id: 'lynch',
    label: 'Lynch score',
    unit: 'score',
    group: 'Scores',
    get: (a) => a.screens?.lynch?.score ?? null,
  },
  {
    id: 'graham',
    label: 'Graham score',
    unit: 'score',
    group: 'Scores',
    get: (a) => a.screens?.graham?.score ?? null,
  },
  {
    id: 'tech',
    label: 'Technical score',
    unit: 'score',
    group: 'Scores',
    get: (_a, tech) => tech?.techScore ?? null,
  },
];

const METRIC_BY_ID = new Map(METRICS.map((metric) => [metric.id, metric]));
const GROUPS: Group[] = ['Size', 'Valuation', 'Profitability', 'Growth', 'Balance sheet', 'Ownership', 'Scores'];

const PRESETS: {
  id: string;
  label: string;
  note: string;
  sort: string;
  conditions: { metric: string; op: Op; min: string; max?: string }[];
}[] = [
  {
    id: 'quality',
    label: 'Quality compounders',
    note: 'ROE and ROCE above 15%, low debt, growing sales',
    sort: 'roce',
    conditions: [
      { metric: 'roe', op: 'gte', min: '15' },
      { metric: 'roce', op: 'gte', min: '15' },
      { metric: 'debtToEquity', op: 'lte', min: '0.5' },
      { metric: 'revenueGrowth', op: 'gte', min: '10' },
    ],
  },
  {
    id: 'profit',
    label: 'Profit givers',
    note: 'Large caps with more than 15% profit growth',
    sort: 'profitGrowth',
    conditions: [
      { metric: 'marketCap', op: 'gte', min: '5000' },
      { metric: 'profitGrowth', op: 'gte', min: '15' },
    ],
  },
  {
    id: 'value',
    label: 'Value stocks',
    note: 'P/E below 20 and PEG below 1.5',
    sort: 'pe',
    conditions: [
      { metric: 'pe', op: 'lte', min: '20' },
      { metric: 'peg', op: 'lte', min: '1.5' },
    ],
  },
  {
    id: 'promoter',
    label: 'Promoter rich',
    note: 'Promoters hold more than half the company',
    sort: 'promoter',
    conditions: [{ metric: 'promoter', op: 'gte', min: '50' }],
  },
  {
    id: 'dividend',
    label: 'Dividend yielders',
    note: 'Dividend yield at least 2%',
    sort: 'dividendYield',
    conditions: [{ metric: 'dividendYield', op: 'gte', min: '2' }],
  },
  {
    id: 'momentum',
    label: 'Momentum leaders',
    note: 'TradingView daily technical score 60 or better',
    sort: 'tech',
    conditions: [{ metric: 'tech', op: 'gte', min: '60' }],
  },
];

const STORAGE_KEY = 'tradealgo.custom-screens.v1';
let conditionSeq = 0;

function draftCondition(metric = 'marketCap', op: Op = 'gte', min = '1000'): Condition {
  conditionSeq += 1;
  return { id: `c${conditionSeq}`, metric, op, min, max: '' };
}

function numeric(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed.replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function unitText(unit: Unit): string {
  if (unit === 'pct') return '%';
  if (unit === 'x') return 'x';
  if (unit === 'cr') return '₹ cr';
  return '';
}

function formatMetric(metric: Metric | undefined, value: number | null): string {
  if (!metric || value == null || !Number.isFinite(value)) return '—';
  if (metric.unit === 'pct') return `${value.toFixed(2)}%`;
  if (metric.unit === 'x') return `${value.toFixed(2)}x`;
  if (metric.unit === 'score') return value.toFixed(0);
  if (metric.unit === 'cr') {
    return `₹${Math.round(value).toLocaleString('en-IN')} cr`;
  }
  return fmt(value);
}

function opMatches(value: number, condition: Condition): boolean {
  const min = numeric(condition.min);
  const max = numeric(condition.max);
  if (condition.op === 'between') {
    if (min == null || max == null) return true;
    const low = Math.min(min, max);
    const high = Math.max(min, max);
    return value >= low && value <= high;
  }
  if (min == null) return true;
  if (condition.op === 'gte') return value >= min;
  if (condition.op === 'lte') return value <= min;
  if (condition.op === 'gt') return value > min;
  if (condition.op === 'lt') return value < min;
  return Math.abs(value - min) < 1e-9;
}

function readSaved(): SavedScreen[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedScreen[];
    return Array.isArray(parsed) ? parsed.filter((screen) => screen?.name && Array.isArray(screen.conditions)) : [];
  } catch {
    return [];
  }
}

function persistSaved(screens: SavedScreen[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(screens));
  } catch {
    // private mode or a full quota: the in-memory list still works
  }
}

export default function CustomScreener() {
  const navigate = useNavigate();
  const fundamentals = useLive((state) => state.fundamentals);
  const snapshots = useLive((state) => state.snapshots);
  const [techRows, setTechRows] = useState<TechRow[]>([]);
  const [draft, setDraft] = useState<Condition[]>(() => [draftCondition()]);
  const [applied, setApplied] = useState<Condition[]>(() => [draftCondition()]);
  const [match, setMatch] = useState<'all' | 'any'>('all');
  const [appliedMatch, setAppliedMatch] = useState<'all' | 'any'>('all');
  const [sortMetric, setSortMetric] = useState('marketCap');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [sector, setSector] = useState('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(25);
  const [saved, setSaved] = useState<SavedScreen[]>(readSaved);
  const [saveName, setSaveName] = useState('');

  useEffect(() => {
    let live = true;
    loadTech()
      .then((data) => {
        if (live) setTechRows(data.rows ?? []);
      })
      .catch(() => {
        // the technical filters simply have no values
      });
    return () => {
      live = false;
    };
  }, []);

  const techBySymbol = useMemo(
    () => new Map(techRows.map((row) => [row.symbol.toUpperCase(), row])),
    [techRows],
  );

  const rows = useMemo<Row[]>(() => {
    const list = Object.values(fundamentals).filter(Boolean) as StockAnalysis[];
    return list.map((a) => {
      const tech = techBySymbol.get(a.symbol.toUpperCase());
      const values: Record<string, number | null> = {};
      for (const metric of METRICS) values[metric.id] = metric.get(a, tech);
      return { a, tech, values };
    });
  }, [fundamentals, techBySymbol]);

  const sectors = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) if (row.a.sector) set.add(row.a.sector);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const needle = query.trim().toLowerCase();
  const appliedConditions = useMemo(() => applied.filter((condition) => {
    const metric = METRIC_BY_ID.get(condition.metric);
    if (!metric) return false;
    if (condition.op === 'between') return numeric(condition.min) != null && numeric(condition.max) != null;
    return numeric(condition.min) != null;
  }), [applied]);

  const results = useMemo(() => {
    const filtered = rows.filter((row) => {
      if (sector !== 'all' && row.a.sector !== sector) return false;
      if (needle && !`${row.a.symbol} ${row.a.name ?? ''} ${row.a.sector ?? ''}`.toLowerCase().includes(needle)) {
        return false;
      }
      if (!appliedConditions.length) return true;
      const checks = appliedConditions.map((condition) => {
        const value = row.values[condition.metric];
        return value != null && opMatches(value, condition);
      });
      return appliedMatch === 'all' ? checks.every(Boolean) : checks.some(Boolean);
    });

    const direction = sortDir === 'asc' ? 1 : -1;
    filtered.sort((x, y) => {
      const a = x.values[sortMetric];
      const b = y.values[sortMetric];
      if (a == null && b == null) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      return (a - b) * direction;
    });
    return filtered;
  }, [rows, sector, needle, appliedConditions, appliedMatch, sortMetric, sortDir]);

  useEffect(() => {
    setLimit(25);
  }, [applied, appliedMatch, sortMetric, sortDir, sector, needle]);

  const displayMetrics = useMemo(() => {
    const ids = ['marketCap', ...appliedConditions.map((condition) => condition.metric)];
    return [...new Set(ids)]
      .map((id) => METRIC_BY_ID.get(id))
      .filter((metric): metric is Metric => Boolean(metric));
  }, [appliedConditions]);

  const update = (id: string, patch: Partial<Condition>) => {
    setDraft((list) => list.map((condition) => (condition.id === id ? { ...condition, ...patch } : condition)));
  };

  const run = () => {
    setApplied(draft.map((condition) => ({ ...condition })));
    setAppliedMatch(match);
  };

  const reset = () => {
    const fresh = [draftCondition()];
    setDraft(fresh);
    setApplied(fresh.map((condition) => ({ ...condition })));
    setMatch('all');
    setAppliedMatch('all');
    setSector('all');
    setQuery('');
    setSortMetric('marketCap');
    setSortDir('desc');
  };

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    const conditions = preset.conditions.map((condition) =>
      draftCondition(condition.metric, condition.op, condition.min),
    );
    if (preset.conditions.some((condition) => condition.max != null)) {
      conditions.forEach((condition, index) => {
        const max = preset.conditions[index].max;
        if (max != null) condition.max = max;
      });
    }
    setDraft(conditions);
    setApplied(conditions.map((condition) => ({ ...condition })));
    setMatch('all');
    setAppliedMatch('all');
    setSortMetric(preset.sort);
    setSortDir(preset.sort === 'pe' || preset.sort === 'debtToEquity' ? 'asc' : 'desc');
  };

  const applySaved = (screen: SavedScreen) => {
    const conditions = screen.conditions.map((condition) => ({ ...condition, id: `c${(conditionSeq += 1)}` }));
    setDraft(conditions);
    setApplied(conditions.map((condition) => ({ ...condition })));
    setMatch(screen.match);
    setAppliedMatch(screen.match);
    setSortMetric(screen.sortMetric);
    setSortDir(screen.sortDir);
  };

  const save = () => {
    const name = saveName.trim();
    if (!name) return;
    const screen: SavedScreen = {
      name,
      conditions: applied.map((condition) => ({ ...condition })),
      match: appliedMatch,
      sortMetric,
      sortDir,
    };
    const next = [...saved.filter((item) => item.name !== name), screen];
    setSaved(next);
    persistSaved(next);
    setSaveName('');
  };

  const removeSaved = (name: string) => {
    const next = saved.filter((screen) => screen.name !== name);
    setSaved(next);
    persistSaved(next);
  };

  const sortBy = (metric: string) => {
    if (metric === sortMetric) setSortDir((dir) => (dir === 'desc' ? 'asc' : 'desc'));
    else {
      setSortMetric(metric);
      setSortDir('desc');
    }
  };

  const summary =
    appliedConditions.length === 0
      ? 'No conditions'
      : appliedConditions
          .map((condition) => {
            const metric = METRIC_BY_ID.get(condition.metric);
            const label = metric?.label ?? condition.metric;
            const unit = metric ? unitText(metric.unit) : '';
            const op =
              condition.op === 'gte'
                ? '≥'
                : condition.op === 'lte'
                  ? '≤'
                  : condition.op === 'gt'
                    ? '>'
                    : condition.op === 'lt'
                      ? '<'
                      : condition.op === 'eq'
                        ? '='
                        : 'between';
            const value = condition.op === 'between' ? `${condition.min}–${condition.max}` : condition.min;
            return `${label} ${op} ${value}${unit ? ` ${unit}` : ''}`;
          })
          .join(appliedMatch === 'all' ? '  AND  ' : '  OR  ');

  const visible = results.slice(0, limit);

  const downloadCsv = () => {
    const header = ['Symbol', 'Name', 'Sector', 'Price', 'Day %', ...displayMetrics.map((metric) => metric.label)];
    const lines = results.map((row) => {
      const day = snapshots[row.a.symbol]?.changePct ?? row.tech?.changePct ?? null;
      return [
        row.a.symbol,
        row.a.name ?? '',
        row.a.sector ?? '',
        row.a.price ?? '',
        day == null ? '' : day.toFixed(2),
        ...displayMetrics.map((metric) => row.values[metric.id] ?? ''),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',');
    });
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tradealgo-screener.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="custom-screener">
      <div className="cs-presets" aria-label="Sample screens">
        <span className="cs-presets-label">Sample screens</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="cs-preset"
            title={preset.note}
            onClick={() => applyPreset(preset)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <details className="panel cs-guide">
        <summary>How this screener works</summary>
        <div className="cs-guide-body">
          <p>
            Add a condition, choose the metric, operator and value, then press <b>Run screener</b>. Units are
            automatic: <b>₹ crore</b> for market cap, <b>%</b> for returns, margins, growth and holdings, <b>x</b> for
            P/E, P/B, PEG, debt and beta.
          </p>
          <p>
            Use <b>All conditions</b> to narrow the list (AND) or <b>Any condition</b> to widen it (OR). A blank value
            is ignored. Example from the Finology guide: market cap ≥ 1,000 cr, ROE ≥ 15, debt/equity ≤ 0.5, sales
            growth ≥ 10.
          </p>
          <p>
            Sort by any column, filter by sector or symbol, and save a screen under <b>My screens</b>. The results are
            from our nightly fundamental file (about 1,100 NSE names); technical scores cover the largest names.
          </p>
        </div>
      </details>

      <div className="panel cs-builder">
        <div className="panel-title">
          <h3>Build your screen</h3>
          <span className="hint">AND / OR · automatic units</span>
        </div>

        <div className="cs-conditions">
          {draft.map((condition) => {
            const metric = METRIC_BY_ID.get(condition.metric);
            return (
              <div className="cs-condition" key={condition.id}>
                <select
                  value={condition.metric}
                  onChange={(event) => update(condition.id, { metric: event.target.value })}
                  aria-label="Metric"
                >
                  {GROUPS.map((group) => (
                    <optgroup key={group} label={group}>
                      {METRICS.filter((item) => item.group === group).map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <select
                  value={condition.op}
                  onChange={(event) => update(condition.id, { op: event.target.value as Op })}
                  aria-label="Operator"
                >
                  <option value="gte">≥</option>
                  <option value="lte">≤</option>
                  <option value="gt">&gt;</option>
                  <option value="lt">&lt;</option>
                  <option value="eq">=</option>
                  <option value="between">between</option>
                </select>
                <input
                  type="number"
                  inputMode="decimal"
                  value={condition.min}
                  placeholder={condition.op === 'between' ? 'Min' : 'Value'}
                  onChange={(event) => update(condition.id, { min: event.target.value })}
                  aria-label="Value"
                />
                {condition.op === 'between' ? (
                  <input
                    type="number"
                    inputMode="decimal"
                    value={condition.max}
                    placeholder="Max"
                    onChange={(event) => update(condition.id, { max: event.target.value })}
                    aria-label="Maximum"
                  />
                ) : null}
                <span className="cs-unit">{metric ? unitText(metric.unit) : ''}</span>
                <button
                  type="button"
                  className="cs-remove"
                  aria-label="Remove condition"
                  disabled={draft.length === 1}
                  onClick={() => setDraft((list) => list.filter((item) => item.id !== condition.id))}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>

        <div className="cs-actions">
          <button type="button" className="cs-add" onClick={() => setDraft((list) => [...list, draftCondition()])}>
            + Add condition
          </button>
          <div className="seg" role="group" aria-label="Match mode">
            <button type="button" className={match === 'all' ? 'active' : ''} onClick={() => setMatch('all')}>
              All conditions
            </button>
            <button type="button" className={match === 'any' ? 'active' : ''} onClick={() => setMatch('any')}>
              Any condition
            </button>
          </div>
          <button type="button" className="cs-run" onClick={run}>
            Run screener
          </button>
          <button type="button" className="cs-reset" onClick={reset}>
            Reset
          </button>
        </div>

        <div className="cs-save">
          <input
            value={saveName}
            onChange={(event) => setSaveName(event.target.value)}
            placeholder="Name this screen"
            aria-label="Screen name"
          />
          <button type="button" className="cs-save-btn" onClick={save} disabled={!saveName.trim()}>
            Save screen
          </button>
          {saved.length ? (
            <div className="cs-saved">
              <span>My screens</span>
              {saved.map((screen) => (
                <span key={screen.name} className="cs-saved-chip">
                  <button type="button" onClick={() => applySaved(screen)}>
                    {screen.name}
                  </button>
                  <button type="button" aria-label={`Delete ${screen.name}`} onClick={() => removeSaved(screen.name)}>
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="panel cs-results">
        <div className="panel-title">
          <div>
            <h3>
              {results.length} {results.length === 1 ? 'match' : 'matches'}
            </h3>
            <div className="cs-summary">{summary}</div>
          </div>
          <span className="hint">
            {rows.length} stocks · {appliedMatch === 'all' ? 'AND' : 'OR'}
          </span>
        </div>

        <div className="cs-toolbar">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter symbol, name or sector…"
            aria-label="Filter results"
          />
          <select value={sector} onChange={(event) => setSector(event.target.value)} aria-label="Sector">
            <option value="all">All sectors</option>
            {sectors.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <label className="cs-sort">
            <span>Sort</span>
            <select value={sortMetric} onChange={(event) => setSortMetric(event.target.value)}>
              {GROUPS.map((group) => (
                <optgroup key={group} label={group}>
                  {METRICS.filter((metric) => metric.group === group).map((metric) => (
                    <option key={metric.id} value={metric.id}>
                      {metric.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button type="button" onClick={() => setSortDir((dir) => (dir === 'desc' ? 'asc' : 'desc'))}>
              {sortDir === 'desc' ? 'High → low' : 'Low → high'}
            </button>
          </label>
          <button type="button" className="cs-csv" onClick={downloadCsv} disabled={!visible.length}>
            Download CSV
          </button>
        </div>

        {visible.length ? (
          <div className="table-wrap">
            <table className="cs-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Sector</th>
                  <th>Last</th>
                  <th>Day</th>
                  {displayMetrics.map((metric) => (
                    <th key={metric.id}>
                      <button type="button" className="cs-th" onClick={() => sortBy(metric.id)}>
                        {metric.label}
                        {sortMetric === metric.id ? (sortDir === 'desc' ? ' ↓' : ' ↑') : ''}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const day = snapshots[row.a.symbol]?.changePct ?? row.tech?.changePct ?? null;
                  return (
                    <tr key={row.a.symbol} onClick={() => navigate(`/stock/${row.a.symbol}`)} tabIndex={0} role="link">
                      <td>
                        <div className="sym-cell">{row.a.symbol}</div>
                        <div className="name-cell">{row.a.name ?? ''}</div>
                      </td>
                      <td className="dim">{row.a.sector ?? '—'}</td>
                      <td className="mono">{row.a.price != null ? fmt(row.a.price) : '—'}</td>
                      <td className={cls('mono', (day ?? 0) >= 0 ? 'up' : 'down')}>
                        {day == null ? '—' : fmtPct(day)}
                      </td>
                      {displayMetrics.map((metric) => (
                        <td key={metric.id} className="mono">
                          {formatMetric(metric, row.values[metric.id])}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            {rows.length === 0
              ? 'Loading the fundamental file…'
              : 'No stocks match these conditions. Loosen a filter or switch to “Any condition”.'}
          </div>
        )}

        {limit < results.length ? (
          <button type="button" className="ts-more" onClick={() => setLimit((value) => value + 25)}>
            Show {Math.min(25, results.length - limit)} more
          </button>
        ) : null}
      </div>
    </section>
  );
}
