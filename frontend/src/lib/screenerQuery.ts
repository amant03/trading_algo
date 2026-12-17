import { METRIC_GROUPS, metricNames, unitText, type MetricDef } from './screenerMetrics';

export type Op = 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'between';
export type Join = 'AND' | 'OR';
export type Phase = 'metric' | 'op' | 'value' | 'value2' | 'join';

export interface Clause {
  metric: string;
  op: Op;
  min: string;
  max: string;
  /** How this clause combines with the previous one. Ignored on the first clause. */
  join: Join;
}

export interface EditorState {
  clauses: Clause[];
  join: Join;
  phase: Phase;
  metricId: string | null;
  op: Op | null;
  min: string;
  fragment: string;
}

export interface Suggestion {
  kind: 'metric' | 'op' | 'join';
  value: string;
  label: string;
  detail: string;
  group?: string;
}

export type SuggestRow = { kind: 'header'; label: string } | { kind: 'option'; suggestion: Suggestion };

export interface QueryToken {
  kind: 'metric' | 'op' | 'value' | 'unit' | 'join';
  text: string;
}

export interface SampleScreen {
  id: string;
  label: string;
  note: string;
  sort: string;
  sortDir: 'asc' | 'desc';
  query: string;
}

export const SAMPLE_SCREENS: SampleScreen[] = [
  {
    id: 'quality',
    label: 'Quality compounders',
    note: 'ROE and ROCE above 15%, low debt, growing sales',
    sort: 'roce',
    sortDir: 'desc',
    query: 'ROE >= 15 AND ROCE >= 15 AND Debt to equity <= 0.5 AND Revenue growth >= 10',
  },
  {
    id: 'profit',
    label: 'Profit givers',
    note: 'Large caps with more than 15% profit growth',
    sort: 'profitGrowth',
    sortDir: 'desc',
    query: 'Market cap >= 5000 AND Profit growth >= 15',
  },
  {
    id: 'value',
    label: 'Value stocks',
    note: 'P/E below 20 and PEG below 1.5',
    sort: 'pe',
    sortDir: 'asc',
    query: 'P/E <= 20 AND PEG <= 1.5',
  },
  {
    id: 'promoter',
    label: 'Promoter rich',
    note: 'Promoters hold more than half the company',
    sort: 'promoter',
    sortDir: 'desc',
    query: 'Promoter holding >= 50',
  },
  {
    id: 'dividend',
    label: 'Dividend yielders',
    note: 'Dividend yield at least 2%',
    sort: 'dividendYield',
    sortDir: 'desc',
    query: 'Dividend yield >= 2',
  },
  {
    id: 'momentum',
    label: 'Momentum leaders',
    note: 'Technical score 60 or better',
    sort: 'tech',
    sortDir: 'desc',
    query: 'Technical score >= 60',
  },
  {
    id: 'overall',
    label: 'Overall score leaders',
    note: 'Insights overall score 60 or better, highest first',
    sort: 'overall',
    sortDir: 'desc',
    query: 'Overall score >= 60',
  },
];

const OP_FROM_SYMBOL: Record<string, Op> = { '>': 'gt', '>=': 'gte', '<': 'lt', '<=': 'lte', '=': 'eq' };

const OPERATORS: { value: Op; label: string; detail: string; words: string[] }[] = [
  { value: 'gt', label: '>', detail: 'Greater than', words: ['greater', 'gt', 'above', 'over'] },
  { value: 'gte', label: '>=', detail: 'Greater than or equal', words: ['greater', 'gte', 'at least'] },
  { value: 'lt', label: '<', detail: 'Less than', words: ['less', 'lt', 'below', 'under'] },
  { value: 'lte', label: '<=', detail: 'Less than or equal', words: ['less', 'lte', 'at most'] },
  { value: 'eq', label: '=', detail: 'Equal to', words: ['equal', 'eq'] },
  { value: 'between', label: 'between', detail: 'Between two values', words: ['between', 'range'] },
];

const NUMBER = String.raw`-?\d[\d,]*(?:\.\d+)?|-?\d*\.\d+`;

export function emptyEditor(): EditorState {
  return { clauses: [], join: 'AND', phase: 'metric', metricId: null, op: null, min: '', fragment: '' };
}

export function opText(op: Op): string {
  if (op === 'gt') return '>';
  if (op === 'gte') return '>=';
  if (op === 'lt') return '<';
  if (op === 'lte') return '<=';
  if (op === 'eq') return '=';
  return 'between';
}

export function numeric(value: string): number | null {
  const trimmed = value.trim().replace(/,/g, '');
  if (!trimmed || trimmed === '-' || trimmed === '.' || trimmed === '-.') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function norm(value: string): string {
  return value.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
}

function normalizeOps(value: string): string {
  return value.replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[−–]/g, '-');
}

export function exactMetric(name: string, metrics: MetricDef[]): MetricDef | null {
  const needle = norm(name);
  if (!needle) return null;
  const hits = metrics.filter((metric) => metricNames(metric).some((item) => norm(item) === needle));
  return hits.length === 1 ? hits[0] : null;
}

function isPrefixOfLonger(name: string, metrics: MetricDef[]): boolean {
  const needle = norm(name);
  if (!needle) return false;
  return metrics.some((metric) =>
    metricNames(metric).some((item) => {
      const text = norm(item);
      return text.startsWith(needle) && text.length > needle.length;
    }),
  );
}

function rankOf(metric: MetricDef, needle: string): number {
  const compact = norm(needle);
  const raw = needle.trim().toLowerCase();
  if (!compact) return raw ? 99 : 2;
  const names = metricNames(metric);
  const primary = [metric.label, metric.code];
  if (names.some((item) => norm(item) === compact)) return 0;
  if (primary.some((item) => norm(item).startsWith(compact))) return 1;
  const words = names.flatMap((item) => item.toLowerCase().split(/[^a-z0-9]+/)).filter(Boolean);
  if (raw.length >= 3 && words.some((word) => word.startsWith(raw))) return 2;
  if (compact.length >= 3 && names.some((item) => norm(item).includes(compact))) return 3;
  if (compact.length >= 3 && norm(metric.group).includes(compact)) return 4;
  return 99;
}

function detailFor(metric: MetricDef): string {
  const unit = unitText(metric.unit);
  const showCode = metric.code.toLowerCase() !== metric.label.toLowerCase();
  return [showCode ? metric.code : '', unit].filter(Boolean).join(' · ');
}

function metricSuggestion(metric: MetricDef, withGroup: boolean): Suggestion {
  return {
    kind: 'metric',
    value: metric.id,
    label: metric.label,
    detail: detailFor(metric),
    group: withGroup ? metric.group : undefined,
  };
}

function matchingMetrics(fragment: string, metrics: MetricDef[]): MetricDef[] {
  const needle = fragment.trim();
  return metrics
    .map((metric) => ({ metric, rank: rankOf(metric, needle) }))
    .filter((item) => item.rank < 99)
    .sort((a, b) => a.rank - b.rank || a.metric.label.localeCompare(b.metric.label))
    .map((item) => item.metric);
}

export function suggestions(state: EditorState, metrics: MetricDef[]): SuggestRow[] {
  if (state.phase === 'value' || state.phase === 'value2') return [];

  if (state.phase === 'op') {
    const fragment = state.fragment.trim();
    const lower = fragment.toLowerCase();
    const ops = OPERATORS.filter((op) => {
      if (!fragment) return true;
      if (/^[<>=]+$/.test(fragment)) return op.label.startsWith(fragment);
      return op.label.startsWith(lower) || op.words.some((word) => word.startsWith(lower));
    });
    return ops.map((op) => ({
      kind: 'option' as const,
      suggestion: { kind: 'op' as const, value: op.value, label: op.label, detail: op.detail },
    }));
  }

  if (state.phase === 'join') {
    const fragment = state.fragment.trim().toLowerCase();
    const joins: Suggestion[] = [
      { kind: 'join', value: 'AND', label: 'AND', detail: 'Every condition must match' },
      { kind: 'join', value: 'OR', label: 'OR', detail: 'Any condition can match' },
    ];
    return joins
      .filter((item) => !fragment || item.label.toLowerCase().startsWith(fragment))
      .map((suggestion) => ({ kind: 'option' as const, suggestion }));
  }

  const needle = state.fragment.trim();
  const found = matchingMetrics(needle, metrics);
  if (needle) return found.map((metric) => ({ kind: 'option' as const, suggestion: metricSuggestion(metric, true) }));

  const rows: SuggestRow[] = [];
  for (const group of METRIC_GROUPS) {
    const items = found.filter((metric) => metric.group === group);
    if (!items.length) continue;
    rows.push({ kind: 'header', label: group });
    for (const metric of items) rows.push({ kind: 'option', suggestion: metricSuggestion(metric, false) });
  }
  return rows;
}

function buildClause(state: EditorState, min: string, max: string): Clause {
  return {
    metric: state.metricId ?? '',
    op: state.op ?? 'gt',
    min,
    max,
    join: state.clauses.length === 0 ? 'AND' : state.join,
  };
}

function validNumber(value: string): boolean {
  return numeric(value) != null;
}

function step(state: EditorState, metrics: MetricDef[]): EditorState | null {
  if (state.phase === 'metric') {
    const spaced = state.fragment.match(/^(.*\S)\s+$/);
    if (spaced) {
      const metric = exactMetric(spaced[1], metrics);
      if (metric && !isPrefixOfLonger(spaced[1], metrics)) {
        return { ...state, metricId: metric.id, phase: 'op', fragment: '' };
      }
    }
    const between = state.fragment.match(/^(.+?)\s+between\b\s*(.*)$/i);
    if (between) {
      const metric = exactMetric(between[1], metrics);
      if (metric) return { ...state, metricId: metric.id, phase: 'op', fragment: `between ${between[2]}`.trimEnd() };
    }
    const operatorAt = state.fragment.search(/(>=|<=|>|<|=)/);
    if (operatorAt > 0) {
      const metric = exactMetric(state.fragment.slice(0, operatorAt), metrics);
      if (metric) return { ...state, metricId: metric.id, phase: 'op', fragment: state.fragment.slice(operatorAt) };
    }
    return null;
  }

  if (state.phase === 'op') {
    const between = state.fragment.match(/^\s*between\b\s*(.*)$/i);
    if (between) return { ...state, op: 'between', phase: 'value', min: '', fragment: between[1] };
    const found = state.fragment.match(/^\s*(>=|<=|>|<|=)\s*(.*)$/);
    if (!found) return null;
    if ((found[1] === '>' || found[1] === '<') && found[2] === '') return null;
    return { ...state, op: OP_FROM_SYMBOL[found[1]], phase: 'value', min: '', fragment: found[2] };
  }

  if (state.phase === 'value' && state.op === 'between') {
    const found = state.fragment.match(new RegExp(String.raw`^\s*(${NUMBER})\s+and\b\s*(.*)$`, 'i'));
    if (!found || !validNumber(found[1])) return null;
    return { ...state, min: found[1].replace(/,/g, ''), phase: 'value2', fragment: found[2] };
  }

  if (state.phase === 'value' || state.phase === 'value2') {
    const found = state.fragment.match(new RegExp(String.raw`^\s*(${NUMBER})\s*(and|or)\b\s*(.*)$`, 'i'));
    if (!found || !validNumber(found[1])) return null;
    if (state.phase === 'value2' && !validNumber(state.min)) return null;
    const min = state.phase === 'value2' ? state.min : found[1].replace(/,/g, '');
    const max = state.phase === 'value2' ? found[1].replace(/,/g, '') : '';
    return {
      ...state,
      clauses: [...state.clauses, buildClause(state, min, max)],
      join: found[2].toUpperCase() as Join,
      phase: 'metric',
      metricId: null,
      op: null,
      min: '',
      fragment: found[3],
    };
  }

  const join = state.fragment.match(/^\s*(and|or)\b\s*(.*)$/i);
  if (join && (join[2].length > 0 || /\s$/.test(state.fragment))) {
    return {
      ...state,
      join: join[1].toUpperCase() as Join,
      phase: 'metric',
      metricId: null,
      op: null,
      min: '',
      fragment: join[2],
    };
  }
  const trimmed = state.fragment.trim().toLowerCase();
  if (trimmed && !'and'.startsWith(trimmed) && !'or'.startsWith(trimmed)) {
    return { ...state, join: 'AND', phase: 'metric', fragment: state.fragment.trimStart() };
  }
  return null;
}

function absorb(state: EditorState, metrics: MetricDef[]): EditorState {
  let current = state;
  for (let i = 0; i < 12; i += 1) {
    const next = step(current, metrics);
    if (!next) return current;
    current = next;
  }
  return current;
}

export function setFragment(state: EditorState, fragment: string, metrics: MetricDef[]): EditorState {
  return absorb({ ...state, fragment: normalizeOps(fragment) }, metrics);
}

export function selectSuggestion(state: EditorState, suggestion: Suggestion, metrics: MetricDef[]): EditorState {
  if (suggestion.kind === 'metric') return { ...state, metricId: suggestion.value, phase: 'op', fragment: '' };
  if (suggestion.kind === 'op') return { ...state, op: suggestion.value as Op, phase: 'value', min: '', fragment: '' };
  return absorb(
    { ...state, join: suggestion.value as Join, phase: 'metric', metricId: null, op: null, min: '', fragment: '' },
    metrics,
  );
}

export function commitValue(state: EditorState): EditorState {
  if (!state.metricId || !state.op || !validNumber(state.fragment)) return state;
  if (state.phase === 'value' && state.op === 'between') {
    return { ...state, min: state.fragment.trim().replace(/,/g, ''), phase: 'value2', fragment: '' };
  }
  if (state.phase === 'value') {
    return {
      ...state,
      clauses: [...state.clauses, buildClause(state, state.fragment.trim().replace(/,/g, ''), '')],
      phase: 'join',
      metricId: null,
      op: null,
      min: '',
      fragment: '',
    };
  }
  if (state.phase === 'value2' && validNumber(state.min)) {
    return {
      ...state,
      clauses: [...state.clauses, buildClause(state, state.min, state.fragment.trim().replace(/,/g, ''))],
      phase: 'join',
      metricId: null,
      op: null,
      min: '',
      fragment: '',
    };
  }
  return state;
}

export function backspace(state: EditorState, metrics: MetricDef[]): EditorState {
  if (state.fragment) return setFragment(state, state.fragment.slice(0, -1), metrics);
  if (state.phase === 'value2') return { ...state, phase: 'value', fragment: state.min, min: '' };
  if (state.phase === 'value') return { ...state, phase: 'op', op: null, min: '', fragment: '' };
  if (state.phase === 'op') return { ...state, phase: 'metric', metricId: null, fragment: '' };
  if (state.phase === 'join') {
    const last = state.clauses[state.clauses.length - 1];
    if (!last) return state;
    return {
      ...state,
      clauses: state.clauses.slice(0, -1),
      join: last.join,
      metricId: last.metric,
      op: last.op,
      min: last.op === 'between' ? last.min : '',
      fragment: last.op === 'between' ? last.max : last.min,
      phase: last.op === 'between' ? 'value2' : 'value',
    };
  }
  if (state.phase === 'metric' && state.clauses.length) return { ...state, phase: 'join', fragment: '' };
  return state;
}

export function editorFromClauses(clauses: Clause[]): EditorState {
  return {
    clauses,
    join: 'AND',
    phase: clauses.length ? 'join' : 'metric',
    metricId: null,
    op: null,
    min: '',
    fragment: '',
  };
}

export function completeClauses(state: EditorState): Clause[] {
  if (state.phase === 'value' && state.op && state.op !== 'between' && state.metricId && validNumber(state.fragment)) {
    return [...state.clauses, buildClause(state, state.fragment.trim().replace(/,/g, ''), '')];
  }
  if (state.phase === 'value2' && state.metricId && validNumber(state.min) && validNumber(state.fragment)) {
    return [...state.clauses, buildClause(state, state.min, state.fragment.trim().replace(/,/g, ''))];
  }
  return state.clauses;
}

function parseClause(text: string, metrics: MetricDef[], join: Join): Clause | null {
  const between = text.match(new RegExp(String.raw`^(.+?)\s+between\s+(${NUMBER})\s+and\s+(${NUMBER})\s*$`, 'i'));
  if (between) {
    const metric = exactMetric(between[1], metrics);
    if (!metric) return null;
    return { metric: metric.id, op: 'between', min: between[2].replace(/,/g, ''), max: between[3].replace(/,/g, ''), join };
  }
  const found = text.match(new RegExp(String.raw`^(.+?)\s*(>=|<=|>|<|=)\s*(${NUMBER})\s*$`));
  if (!found) return null;
  const metric = exactMetric(found[1], metrics);
  if (!metric) return null;
  return { metric: metric.id, op: OP_FROM_SYMBOL[found[2]], min: found[3].replace(/,/g, ''), max: '', join };
}

export function parseQuery(text: string, metrics: MetricDef[]): EditorState | null {
  const source = normalizeOps(text).trim();
  if (!source) return emptyEditor();
  const shielded = source.replace(new RegExp(String.raw`(\bbetween\s+(?:${NUMBER}))\s+and\b`, 'gi'), '$1 §');
  const parts = shielded.split(/\b(AND|OR)\b/i);
  const clauses: Clause[] = [];
  let join: Join = 'AND';
  for (const part of parts) {
    const piece = part.replace(/§/g, 'and').trim();
    if (!piece) continue;
    if (/^(and|or)$/i.test(piece)) {
      join = piece.toUpperCase() as Join;
      continue;
    }
    const clause = parseClause(piece, metrics, clauses.length === 0 ? 'AND' : join);
    if (!clause) return null;
    clauses.push(clause);
    join = 'AND';
  }
  if (!clauses.length) return null;
  return editorFromClauses(clauses);
}

export function opMatches(value: number, clause: Clause): boolean {
  const min = numeric(clause.min);
  const max = numeric(clause.max);
  if (clause.op === 'between') {
    if (min == null || max == null) return false;
    return value >= Math.min(min, max) && value <= Math.max(min, max);
  }
  if (min == null) return false;
  if (clause.op === 'gt') return value > min;
  if (clause.op === 'gte') return value >= min;
  if (clause.op === 'lt') return value < min;
  if (clause.op === 'lte') return value <= min;
  return Math.abs(value - min) < 1e-9;
}

/** AND binds tighter than OR, so `A AND B OR C` is `(A AND B) OR C`. */
export function matchesClauses(values: Record<string, number | null>, clauses: Clause[]): boolean {
  if (!clauses.length) return true;
  const groups: Clause[][] = [];
  for (const clause of clauses) {
    if (!groups.length || clause.join === 'OR') groups.push([clause]);
    else groups[groups.length - 1].push(clause);
  }
  return groups.some((group) =>
    group.every((clause) => {
      const value = values[clause.metric];
      return value != null && opMatches(value, clause);
    }),
  );
}

export function queryTokens(state: EditorState, metrics: MetricDef[]): QueryToken[] {
  const byId = new Map(metrics.map((metric) => [metric.id, metric]));
  const tokens: QueryToken[] = [];
  state.clauses.forEach((clause, index) => {
    if (index > 0) tokens.push({ kind: 'join', text: clause.join });
    const metric = byId.get(clause.metric);
    tokens.push({ kind: 'metric', text: metric?.label ?? clause.metric });
    tokens.push({ kind: 'op', text: opText(clause.op) });
    tokens.push({ kind: 'value', text: clause.min });
    if (clause.op === 'between') {
      tokens.push({ kind: 'op', text: 'and' });
      tokens.push({ kind: 'value', text: clause.max });
    }
    const unit = metric ? unitText(metric.unit) : '';
    if (unit) tokens.push({ kind: 'unit', text: unit });
  });

  if (state.phase === 'metric' && state.clauses.length && !state.metricId) {
    tokens.push({ kind: 'join', text: state.join });
  }
  if (state.metricId && state.phase !== 'metric') {
    if (state.clauses.length) tokens.push({ kind: 'join', text: state.join });
    const metric = byId.get(state.metricId);
    tokens.push({ kind: 'metric', text: metric?.label ?? state.metricId });
    if ((state.phase === 'value' || state.phase === 'value2') && state.op) {
      tokens.push({ kind: 'op', text: opText(state.op) });
    }
    if (state.phase === 'value2') {
      tokens.push({ kind: 'value', text: state.min });
      tokens.push({ kind: 'op', text: 'and' });
    }
  }
  return tokens;
}

export function describeClauses(clauses: Clause[], metrics: MetricDef[]): string {
  if (!clauses.length) return 'No conditions';
  const byId = new Map(metrics.map((metric) => [metric.id, metric]));
  return clauses
    .map((clause, index) => {
      const metric = byId.get(clause.metric);
      const unit = metric ? unitText(metric.unit) : '';
      const value = clause.op === 'between' ? `${clause.min} and ${clause.max}` : clause.min;
      const piece = `${metric?.label ?? clause.metric} ${opText(clause.op)} ${value}${unit ? ` ${unit}` : ''}`;
      return index === 0 ? piece : `${clause.join} ${piece}`;
    })
    .join('   ');
}

export function editorIsBlank(state: EditorState): boolean {
  return state.clauses.length === 0 && !state.metricId && !state.fragment && state.phase === 'metric';
}
