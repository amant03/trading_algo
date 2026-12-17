// Turns a free-model reply into a concall brief or an industry comparison.
// The network call lives in the stock-page API: a browser POST to the free
// reader is challenged, and this file stays free of that.

import type { Swot, Tone } from './concallMine';

export interface AiBrief {
  summary: string;
  highlights: string[];
  swot: Swot;
  tone: Tone;
  from: 'transcript' | 'extract';
  /** Provider/model that produced the read, when the reader reports it (for example "OpenRouter free"). */
  via?: string;
}

export interface CompareSide {
  symbol: string;
  period: string | null;
  summary: string;
  points: string[];
}

export interface CompareResult {
  industryIssues: string[];
  companyOnly: string[];
  competitorOnly: string[];
  read: string;
}

export const READ_SYSTEM = [
  'You transcribe Indian listed-company earnings calls into a management brief.',
  'Reply with JSON only, no markdown.',
  'Use only facts that appear in the source. Do not invent numbers, names, or plans.',
  'summary: 2 to 4 plain sentences of what management said.',
  'highlights: 3 to 5 short sentences from the call.',
  'swot keys: willDo, willEndure, strengths, weaknesses, opportunities, threats.',
  'Each key is an array of 0 to 3 short lines.',
  'willDo is what they said they will do. willEndure is a pressure they named and how they will handle it.',
  'tone is one of confident, cautious, mixed.',
  'Keep every line under 180 characters.',
].join(' ');

export const QUARTERLY_SYSTEM = [
  'You summarise an Indian listed company quarterly investor presentation or results deck.',
  'Reply with JSON only, no markdown.',
  'Use only facts and figures that appear in the source. Do not invent numbers, names, or plans.',
  'Copy every figure exactly as written in the deck.',
  'summary: 2 to 4 plain sentences covering revenue, profit and margin for the quarter, and any guidance stated.',
  'highlights: 3 to 5 short sentences from the deck, each keeping its figure where the deck gives one.',
  'swot keys: willDo, willEndure, strengths, weaknesses, opportunities, threats.',
  'Each key is an array of 0 to 3 short lines.',
  'willDo is stated guidance or a stated plan. willEndure is a pressure the deck names and the response to it.',
  'tone is one of confident, cautious, mixed.',
  'Keep every line under 180 characters.',
].join(' ');

export const COMPARE_SYSTEM = [
  'You compare earnings-call notes from one company (its latest quarter and the four quarters before it) against competitors in the same industry.',
  'Reply with JSON only, no markdown.',
  'industryIssues: themes that appear both in the company notes and in at least one competitor.',
  'companyOnly: themes only this company raised.',
  'competitorOnly: themes the competitors raised that this company did not.',
  'read: 2 or 3 sentences on the industry picture and how the latest quarter differs across the period.',
  'Use only the notes provided. Do not invent facts. 2 to 5 short lines per list.',
].join(' ');

/** The first complete JSON object. The free reader sometimes pastes the brief twice. */
export function firstJsonObject(raw: string): string | null {
  const start = raw.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return raw.slice(start, i + 1);
    }
  }
  return null;
}

export function parseModelJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = firstJsonObject(fenced ? fenced[1] : trimmed);
  if (!body) return null;
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

function lineOf(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const t = item.replace(/\s+/g, ' ').trim();
    if (t.length < 8) continue;
    out.push(t.length > 220 ? `${t.slice(0, 217).trim()}…` : t);
    if (out.length >= max) break;
  }
  return out;
}

function blankSwot(): Swot {
  return { willDo: [], willEndure: [], strengths: [], weaknesses: [], opportunities: [], threats: [] };
}

export function parseAiBrief(raw: string, from: AiBrief['from']): AiBrief | null {
  const json = parseModelJson(raw);
  if (!json || typeof json !== 'object') return null;
  const row = json as Record<string, unknown>;
  const summary = typeof row.summary === 'string' ? row.summary.replace(/\s+/g, ' ').trim() : '';
  if (summary.length < 40) return null;
  const swotIn = row.swot && typeof row.swot === 'object' ? row.swot as Record<string, unknown> : {};
  const swot = blankSwot();
  (Object.keys(swot) as (keyof Swot)[]).forEach((key) => {
    swot[key] = lineOf(swotIn[key], 3);
  });
  const tone: Tone = row.tone === 'confident' || row.tone === 'cautious' || row.tone === 'mixed' ? row.tone : 'mixed';
  return {
    summary: summary.slice(0, 700),
    highlights: lineOf(row.highlights, 5),
    swot,
    tone,
    from,
  };
}

export function parseAiCompare(raw: string): CompareResult | null {
  const json = parseModelJson(raw);
  if (!json || typeof json !== 'object') return null;
  const row = json as Record<string, unknown>;
  const read = typeof row.read === 'string' ? row.read.replace(/\s+/g, ' ').trim() : '';
  const industryIssues = lineOf(row.industryIssues, 5);
  const companyOnly = lineOf(row.companyOnly, 5);
  const competitorOnly = lineOf(row.competitorOnly, 5);
  if (read.length < 20 && !industryIssues.length && !companyOnly.length && !competitorOnly.length) return null;
  return { industryIssues, companyOnly, competitorOnly, read: read.slice(0, 600) };
}

function clipPoint(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > 180 ? `${t.slice(0, 177).trim()}…` : t;
}

export function comparePrompt(company: CompareSide[], competitors: CompareSide[]): string {
  const block = (side: CompareSide) => {
    const points = side.points.slice(0, 4).map(clipPoint).filter(Boolean);
    return [
      `${side.symbol} ${side.period ?? ''}`.trim(),
      side.summary.replace(/\s+/g, ' ').trim().slice(0, 500),
      points.length ? `Notes: ${points.join(' | ')}` : '',
    ].filter(Boolean).join('\n');
  };
  return [
    `This company (${company[0]?.symbol ?? ''}):`,
    ...company.map(block),
    'Competitors in the same industry:',
    ...competitors.map(block),
  ].join('\n\n');
}
