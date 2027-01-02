import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { openStock } from '../lib/stockNav';
import { useLive } from '../ws';
import { fmt, fmtPct, cls } from '../format';
import { loadTech } from '../lib/screenData';
import type { TechRow } from '../lib/lenses';
import { loadSectorAnalysis, type SectorAnalysis } from '../lib/sectorAnalysis';
import { buildOverallRanking } from '../lib/overallRanking';
import { useCreditRatings } from '../lib/creditRatings';
import type { StockAnalysis } from '../types';
import { METRIC_BY_ID, METRIC_DEFS, METRIC_GROUPS, METRICS, formatMetric, unitText } from '../lib/screenerMetrics';
import {
  SAMPLE_SCREENS,
  backspace,
  commitValue,
  completeClauses,
  describeClauses,
  editorFromClauses,
  editorIsBlank,
  emptyEditor,
  matchesClauses,
  parseQuery,
  queryTokens,
  selectSuggestion,
  setFragment,
  suggestions,
  type Clause,
  type EditorState,
  type Join,
  type Op,
  type SampleScreen,
  type Suggestion,
} from '../lib/screenerQuery';
import { screenerQuoteFor } from '../lib/screenerQuote';
import { queryKeyDecision } from '../lib/screenerAutocomplete';
import StockLink from './StockLink';
import './custom-screener.css';

interface Row {
  a: StockAnalysis;
  tech?: TechRow;
  values: Record<string, number | null>;
}

interface SavedScreen {
  name: string;
  clauses: Clause[];
  sortMetric: string;
  sortDir: 'asc' | 'desc';
}

const STORAGE_KEY = 'tradealgo.custom-screens.v1';
const OPS = new Set<Op>(['gt', 'gte', 'lt', 'lte', 'eq', 'between']);

function wantsList(phase: EditorState['phase']) {
  return phase !== 'value' && phase !== 'value2';
}

function isClause(value: unknown, index: number, join: Join): Clause | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const metric = typeof row.metric === 'string' ? row.metric : '';
  const op = typeof row.op === 'string' ? row.op : '';
  if (!METRIC_BY_ID.has(metric) || !OPS.has(op as Op)) return null;
  const ownJoin: Join = row.join === 'OR' ? 'OR' : row.join === 'AND' ? 'AND' : index === 0 ? 'AND' : join;
  return {
    metric,
    op: op as Op,
    min: typeof row.min === 'string' ? row.min : '',
    max: typeof row.max === 'string' ? row.max : '',
    join: index === 0 ? 'AND' : ownJoin,
  };
}

function readSaved(): SavedScreen[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const screens: SavedScreen[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const name = typeof row.name === 'string' ? row.name.trim() : '';
      if (!name) continue;
      const sortMetric = typeof row.sortMetric === 'string' && METRIC_BY_ID.has(row.sortMetric) ? row.sortMetric : 'marketCap';
      const sortDir = row.sortDir === 'asc' ? 'asc' : 'desc';
      const legacyJoin: Join = row.match === 'any' ? 'OR' : 'AND';
      const source = Array.isArray(row.clauses) ? row.clauses : Array.isArray(row.conditions) ? row.conditions : null;
      if (!source) continue;
      const clauses = source
        .map((condition, index) => isClause(condition, index, legacyJoin))
        .filter((clause): clause is Clause => clause != null);
      screens.push({ name, clauses, sortMetric, sortDir });
    }
    return screens;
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

function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim();
  const at = needle ? text.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + needle.length)}</mark>
      {text.slice(at + needle.length)}
    </>
  );
}

function QueryField({
  editor,
  onChange,
  onError,
  onRun,
}: {
  editor: EditorState;
  onChange: (next: EditorState) => void;
  onError: (message: string) => void;
  onRun: (next?: EditorState) => void;
}) {
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef(editor.phase);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const tokens = queryTokens(editor, METRIC_DEFS);
  const rows = useMemo(() => suggestions(editor, METRIC_DEFS), [editor]);
  const options = useMemo(() => rows.flatMap((row) => (row.kind === 'option' ? [row.suggestion] : [])), [rows]);
  const activeIndex = options.length ? Math.min(active, options.length - 1) : 0;
  const showList = open && wantsList(editor.phase);
  const metric = editor.metricId ? METRIC_BY_ID.get(editor.metricId) : undefined;
  const unit = metric ? unitText(metric.unit) : '';
  const blank = tokens.length === 0 && !editor.fragment;
  const placeholder = blank
    ? 'Example: Market cap > 1000 AND ROE > 15'
    : editor.phase === 'op'
      ? 'Type >, <, >= or between'
      : editor.phase === 'value'
        ? unit
          ? `Number (${unit})`
          : 'Number'
        : editor.phase === 'value2'
          ? 'Max'
          : editor.phase === 'join'
            ? 'AND or OR'
            : 'Next ratio';

  useEffect(() => {
    setActive(0);
  }, [editor.fragment, editor.phase, editor.metricId]);

  useEffect(() => {
    if (phaseRef.current === editor.phase) return;
    phaseRef.current = editor.phase;
    if (document.activeElement !== inputRef.current) return;
    setOpen(wantsList(editor.phase));
  }, [editor.phase]);

  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('[data-active="true"]');
    if (!list || !item) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [activeIndex, showList, editor.fragment]);

  const pick = (suggestion: Suggestion) => {
    onError('');
    const next = selectSuggestion(editor, suggestion, METRIC_DEFS);
    onChange(next);
    setOpen(wantsList(next.phase));
    inputRef.current?.focus();
  };

  let optionIndex = -1;

  return (
    <div className="cs-query-wrap">
      <div
        ref={wrapRef}
        className="cs-query"
        onMouseDown={(event) => {
          const target = event.target as HTMLElement;
          if (target.closest('input, button')) return;
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        {tokens.map((token, index) => (
          <span key={`${token.kind}-${index}`} className={`cs-token cs-token-${token.kind}`}>
            {token.text}
          </span>
        ))}
        <input
          ref={inputRef}
          className="cs-q-input"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={showList ? listId : undefined}
          aria-activedescendant={showList && options[activeIndex] ? `${listId}-${activeIndex}` : undefined}
          aria-label="Screener query"
          value={editor.fragment}
          placeholder={placeholder}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          inputMode={editor.phase === 'value' || editor.phase === 'value2' ? 'decimal' : 'text'}
          onMouseDown={() => {
            setOpen(wantsList(editor.phase));
          }}
          onFocus={() => {
            setOpen(wantsList(editor.phase));
          }}
          onBlur={(event) => {
            // Option mousedown prevents default, so mouse picks never blur here.
            const nextFocus = event.relatedTarget as Node | null;
            if (nextFocus && wrapRef.current?.contains(nextFocus)) return;
            setOpen(false);
          }}
          onChange={(event) => {
            onError('');
            const next = setFragment(editor, event.target.value, METRIC_DEFS);
            onChange(next);
            setOpen(wantsList(next.phase));
          }}
          onPaste={(event) => {
            const text = event.clipboardData.getData('text');
            if (!/(>=|<=|>|<|=|\b(?:and|or)\b)/i.test(text)) return;
            const parsed = parseQuery(text, METRIC_DEFS);
            event.preventDefault();
            if (!parsed?.clauses.length) {
              onError('Could not read that query. Type a ratio and pick it from the list.');
              return;
            }
            onError('');
            onChange(parsed);
            setOpen(false);
          }}
          onKeyDown={(event) => {
            const decision = queryKeyDecision(event.key, {
              open: showList,
              optionCount: options.length,
              activeIndex,
              phase: editor.phase,
              fragment: editor.fragment,
            });
            if (decision.preventDefault) event.preventDefault();
            switch (decision.type) {
              case 'highlight':
                setActive(decision.index);
                return;
              case 'select':
                pick(options[decision.index]);
                return;
              case 'close':
                if (showList) event.stopPropagation();
                setOpen(false);
                return;
              case 'commit-value': {
                const next = commitValue(editor);
                if (next !== editor) {
                  onError('');
                  setOpen(false);
                  onRun(next);
                }
                return;
              }
              case 'backspace-token':
                onChange(backspace(editor, METRIC_DEFS));
                setOpen(true);
                return;
              case 'run':
                setOpen(false);
                onRun(editor);
                return;
              case 'none':
                return;
            }
          }}
        />
        {editorIsBlank(editor) ? null : (
          <button
            type="button"
            className="cs-query-clear"
            aria-label="Clear query"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onError('');
              onChange(emptyEditor());
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        )}
        {showList ? (
          <div
            id={listId}
            ref={listRef}
            className="cs-suggest"
            role="listbox"
            aria-label="Matching ratios"
            onMouseDown={(event) => event.preventDefault()}
          >
            {editor.phase === 'metric' && editor.fragment.trim() && options.length > 0 ? (
              <div className="cs-suggest-head" role="presentation">
                {options.length} matching
              </div>
            ) : null}
            {rows.map((row) => {
              if (row.kind === 'header') {
                return (
                  <div key={row.label} className="cs-suggest-head" role="presentation">
                    {row.label}
                  </div>
                );
              }
              optionIndex += 1;
              const index = optionIndex;
              const suggestion = row.suggestion;
              return (
                <button
                  id={`${listId}-${index}`}
                  key={`${suggestion.kind}-${suggestion.value}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === activeIndex}
                  data-active={index === activeIndex ? 'true' : 'false'}
                  className="cs-suggest-item"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => pick(suggestion)}
                >
                  <span className={suggestion.kind === 'metric' ? 'cs-suggest-label' : 'cs-suggest-symbol'}>
                    {suggestion.kind === 'metric' ? <Highlight text={suggestion.label} query={editor.fragment} /> : suggestion.label}
                  </span>
                  <span className="cs-suggest-meta">
                    {suggestion.detail}
                    {suggestion.group ? <em>{suggestion.group}</em> : null}
                  </span>
                </button>
              );
            })}
            {options.length === 0 ? (
              <div className="cs-suggest-empty" role="presentation">
                No matching ratio
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <p className="cs-query-hint">Use ↑ and ↓ to choose a ratio, Enter to insert.</p>
    </div>
  );
}

export default function CustomScreener() {
  const fundamentals = useLive((state) => state.fundamentals);
  const snapshots = useLive((state) => state.snapshots);
  const newsBySymbol = useLive((state) => state.newsBySymbol);
  const [techRows, setTechRows] = useState<TechRow[]>([]);
  const [sectorAnalysis, setSectorAnalysis] = useState<SectorAnalysis | null>(null);
  // Open with an empty query (same state as Reset); sample screens stay
  // available as one-click presets above the builder.
  const [editor, setEditor] = useState<EditorState>(emptyEditor);
  const [applied, setApplied] = useState<Clause[]>([]);
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [sortMetric, setSortMetric] = useState('marketCap');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [sector, setSector] = useState('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(25);
  const [saved, setSaved] = useState<SavedScreen[]>(readSaved);
  const [saveName, setSaveName] = useState('');
  const [queryError, setQueryError] = useState('');
  const saveInputId = useId();

  useEffect(() => {
    let live = true;
    loadTech()
      .then((data) => {
        if (live) setTechRows(data.rows ?? []);
      })
      .catch(() => {
        // the technical filters simply have no values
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

  const techBySymbol = useMemo(() => new Map(techRows.map((row) => [row.symbol.toUpperCase(), row])), [techRows]);

  const creditRatings = useCreditRatings();
  const overallBySymbol = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of buildOverallRanking({
      fundamentals,
      techRows,
      sectorAnalysis,
      newsBySymbol,
      creditRatings: creditRatings?.ratings ?? null,
    })) {
      map.set(row.symbol, row.overall);
    }
    return map;
  }, [fundamentals, techRows, sectorAnalysis, newsBySymbol, creditRatings]);

  const rows = useMemo<Row[]>(() => {
    const list = Object.values(fundamentals).filter(Boolean) as StockAnalysis[];
    return list.map((stock) => {
      const tech = techBySymbol.get(stock.symbol.toUpperCase());
      const values: Record<string, number | null> = {};
      for (const metric of METRICS) values[metric.id] = metric.get(stock, tech);
      values.overall = overallBySymbol.get(stock.symbol.toUpperCase()) ?? null;
      return { a: stock, tech, values };
    });
  }, [fundamentals, techBySymbol, overallBySymbol]);

  const sectors = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) if (row.a.sector) set.add(row.a.sector);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const needle = query.trim().toLowerCase();
  const results = useMemo(() => {
    const filtered = rows.filter((row) => {
      if (sector !== 'all' && row.a.sector !== sector) return false;
      if (needle && !`${row.a.symbol} ${row.a.name ?? ''} ${row.a.sector ?? ''}`.toLowerCase().includes(needle)) return false;
      return matchesClauses(row.values, applied);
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
  }, [rows, sector, needle, applied, sortMetric, sortDir]);

  useEffect(() => {
    setLimit(25);
  }, [applied, sortMetric, sortDir, sector, needle]);

  const displayMetrics = useMemo(() => {
    const ids = ['marketCap', sortMetric, ...applied.map((clause) => clause.metric)];
    return [...new Set(ids)].map((id) => METRIC_BY_ID.get(id)).filter((metric) => metric != null);
  }, [applied, sortMetric]);

  const runEditor = (source: EditorState) => {
    const clauses = completeClauses(source);
    setApplied(clauses);
    setEditor(editorFromClauses(clauses));
    setQueryError('');
  };

  const run = () => {
    runEditor(editor);
  };

  const reset = () => {
    setEditor(emptyEditor());
    setApplied([]);
    setActivePreset(null);
    setSector('all');
    setQuery('');
    setSortMetric('marketCap');
    setSortDir('desc');
    setQueryError('');
  };

  const applyPreset = (preset: SampleScreen) => {
    const parsed = parseQuery(preset.query, METRIC_DEFS);
    if (!parsed) return;
    setEditor(parsed);
    setApplied(parsed.clauses);
    setActivePreset(preset.id);
    setSortMetric(preset.sort);
    setSortDir(preset.sortDir);
    setQueryError('');
  };

  const applySaved = (screen: SavedScreen) => {
    setEditor(editorFromClauses(screen.clauses));
    setApplied(screen.clauses);
    setActivePreset(null);
    setSortMetric(screen.sortMetric);
    setSortDir(screen.sortDir);
    setQueryError('');
  };

  const save = () => {
    const name = saveName.trim();
    if (!name) return;
    const next = [
      ...saved.filter((item) => item.name !== name),
      { name, clauses: applied.map((clause) => ({ ...clause })), sortMetric, sortDir },
    ];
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

  const visible = results.slice(0, limit);
  const sortLabel = METRIC_BY_ID.get(sortMetric)?.label ?? sortMetric;
  const summaryParts: string[] = [];
  if (applied.length) summaryParts.push(describeClauses(applied, METRIC_DEFS));
  if (sector !== 'all') summaryParts.push(sector);
  if (needle) summaryParts.push(query.trim());
  const summaryText = summaryParts.length
    ? summaryParts.join(' · ')
    : `Sorted by ${sortLabel}, ${sortDir === 'desc' ? 'high to low' : 'low to high'}`;

  const downloadCsv = () => {
    const header = ['Symbol', 'Name', 'Sector', 'Price', 'Day %', ...displayMetrics.map((metric) => metric.label)];
    const lines = results.map((row) => {
      const quote = screenerQuoteFor(
        row.a.price,
        row.tech?.changePct ?? null,
        snapshots[row.a.symbol]?.price,
        snapshots[row.a.symbol]?.changePct,
      );
      return [
        row.a.symbol,
        row.a.name ?? '',
        row.a.sector ?? '',
        quote.price ?? '',
        quote.changePct == null ? '' : quote.changePct.toFixed(2),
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
    <section className="custom-screener" aria-label="Stock table screener">
      <div className="cs-presets">
        <span className="cs-presets-label" id="cs-presets-label">
          Presets
        </span>
        <div className="cs-presets-list" role="group" aria-labelledby="cs-presets-label">
          {SAMPLE_SCREENS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className={active ? 'cs-preset is-active' : 'cs-preset'}
                aria-pressed={active}
                title={preset.note}
                onClick={() => applyPreset(preset)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <details className="cs-save-details">
          <summary>Save screen</summary>
          <div className="cs-save-pop">
            <div className="cs-save">
              <label className="sr-only" htmlFor={saveInputId}>
                Screen name
              </label>
              <input
                id={saveInputId}
                value={saveName}
                onChange={(event) => setSaveName(event.target.value)}
                placeholder="Name this screen"
                aria-label="Screen name"
              />
              <button type="button" className="cs-save-btn" onClick={save} disabled={!saveName.trim() || !applied.length}>
                Save screen
              </button>
            </div>
            <p className="cs-save-note">
              {applied.length
                ? 'Saves the active conditions and sort order in this browser.'
                : 'Apply at least one condition before saving a screen.'}
            </p>
          </div>
        </details>

        {saved.length ? (
          <div className="cs-saved" aria-label="Saved screens">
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

      <div className="cs-builder">
        <div className="cs-builder-row">
          <div className="cs-query-col">
            <QueryField
              editor={editor}
              onChange={(next) => {
                setEditor(next);
                setActivePreset(null);
              }}
              onError={setQueryError}
              onRun={(next) => runEditor(next ?? editor)}
            />
            {queryError ? (
              <p className="cs-query-error" role="alert">
                {queryError}
              </p>
            ) : null}
          </div>
          <div className="cs-title-actions">
            <button type="button" className="cs-reset" onClick={reset}>
              Reset
            </button>
            <button type="button" className="cs-run" onClick={run}>
              Run screener
            </button>
          </div>
        </div>
      </div>

      <div className="cs-results">
        <div className="cs-results-top">
          <div className="cs-results-meta">
            <h2 className="cs-count">
              {results.length.toLocaleString('en-IN')} {results.length === 1 ? 'company' : 'companies'}
            </h2>
            <p className="cs-summary">{summaryText}</p>
          </div>

          <div className="cs-toolbar">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter symbol or sector"
              aria-label="Filter symbol or sector"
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
              <span className="cs-sort-label">Sort by</span>
              <select value={sortMetric} onChange={(event) => setSortMetric(event.target.value)} aria-label="Sort by">
                {METRIC_GROUPS.map((group) => (
                  <optgroup key={group} label={group}>
                    {METRICS.filter((metric) => metric.group === group).map((metric) => (
                      <option key={metric.id} value={metric.id}>
                        {metric.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="cs-sort-dir"
              onClick={() => setSortDir((dir) => (dir === 'desc' ? 'asc' : 'desc'))}
            >
              {sortDir === 'desc' ? 'High to low' : 'Low to high'}
            </button>
            <button type="button" className="cs-csv" onClick={downloadCsv} disabled={!results.length}>
              Download CSV
            </button>
          </div>
        </div>

        {visible.length ? (
          <div className="cs-table-wrap">
            <table className="cs-table">
              <thead>
                <tr>
                  <th className="cs-col-sym">Symbol</th>
                  <th className="cs-col-sector">Sector</th>
                  <th className="cs-col-num">Last</th>
                  <th className="cs-col-num">Day</th>
                  {displayMetrics.map((metric) => {
                    const isSorted = sortMetric === metric.id;
                    return (
                      <th
                        key={metric.id}
                        className="cs-col-num"
                        aria-sort={isSorted ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
                      >
                        <button type="button" className="cs-th" onClick={() => sortBy(metric.id)}>
                          <span>{metric.label}</span>
                          {isSorted ? (
                            <span className="cs-sort-arrow" aria-hidden="true">
                              {sortDir === 'desc' ? '↓' : '↑'}
                            </span>
                          ) : null}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const quote = screenerQuoteFor(
                    row.a.price,
                    row.tech?.changePct ?? null,
                    snapshots[row.a.symbol]?.price,
                    snapshots[row.a.symbol]?.changePct,
                  );
                  return (
                    <tr
                      key={row.a.symbol}
                      onClick={(event) => {
                        const target = event.target as HTMLElement | null;
                        if (target?.closest('a, button, input, select, textarea')) return;
                        openStock(row.a.symbol);
                      }}
                    >
                      <td className="cs-cell-sym">
                        <StockLink symbol={row.a.symbol} className="cs-sym-link">
                          <span className="sym-cell">{row.a.symbol}</span>
                          {row.a.name ? <span className="name-cell">{row.a.name}</span> : null}
                        </StockLink>
                      </td>
                      <td className="cs-cell-sector" title={row.a.sector ?? undefined}>
                        {row.a.sector ?? '—'}
                      </td>
                      <td className="cs-col-num cs-cell-last">{quote.price != null ? fmt(quote.price) : '—'}</td>
                      <td
                        className={cls(
                          'cs-col-num',
                          quote.changePct == null || quote.changePct === 0
                            ? 'cs-flat'
                            : quote.changePct > 0
                              ? 'up'
                              : 'down',
                        )}
                      >
                        {quote.changePct == null ? '—' : fmtPct(quote.changePct)}
                      </td>
                      {displayMetrics.map((metric) => (
                        <td key={metric.id} className="cs-col-num">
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
              : 'No stocks match this query. Loosen a number, or join the next ratio with OR.'}
          </div>
        )}
        {visible.length ? (
          <div className="cs-foot">
            <span className="cs-showing">
              Showing {visible.length.toLocaleString('en-IN')} of {results.length.toLocaleString('en-IN')}
            </span>
            {limit < results.length ? (
              <button type="button" className="ts-more cs-more" onClick={() => setLimit((value) => value + 25)}>
                Show {Math.min(25, results.length - limit).toLocaleString('en-IN')} more
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
