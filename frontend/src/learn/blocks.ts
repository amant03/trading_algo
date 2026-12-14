import type { Block, CalloutTone, BarDatum, CandleDatum, PayoffPoint } from './types';

function flattenItems(items: (string | string[])[]): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (Array.isArray(item)) out.push(...item);
    else out.push(item);
  }
  return out;
}

export const p = (text: string): Block => ({ kind: 'p', text });
export const h = (text: string): Block => ({ kind: 'h', text });
export const ul = (...items: (string | string[])[]): Block => ({ kind: 'ul', items: flattenItems(items) });
export const note = (text: string): Block => ({ kind: 'note', text });
export const callout = (tone: CalloutTone, title: string, text: string): Block => ({ kind: 'callout', tone, title, text });

function titled(tone: CalloutTone, fallbackTitle: string, titleOrText: string, text?: string): Block {
  return text != null
    ? { kind: 'callout', tone, title: titleOrText, text }
    : { kind: 'callout', tone, title: fallbackTitle, text: titleOrText };
}

export const keyIdea = (titleOrText: string, text?: string): Block => titled('key', 'Key idea', titleOrText, text);
export const tryIt = (titleOrText: string, text?: string): Block => titled('try', 'Try it', titleOrText, text);
export const watchOut = (titleOrText: string, text?: string): Block => titled('warn', 'Watch out', titleOrText, text);

export const example = (title: string, ...lines: string[]): Block => ({ kind: 'example', title, lines });
export const formula = (title: string | undefined, ...lines: string[]): Block =>
  title ? { kind: 'formula', title, lines } : { kind: 'formula', lines };

type TableRows = string[][];

function normalizeRows(rows: (string[] | TableRows)[]): TableRows {
  if (rows.length === 1 && Array.isArray(rows[0]) && Array.isArray(rows[0][0])) return rows[0] as TableRows;
  return rows as TableRows;
}

export const table = (
  titleOrHeaders: string | string[] | undefined,
  headersOrRows?: string[] | TableRows,
  ...rest: (string[] | TableRows)[]
): Block => {
  if (Array.isArray(titleOrHeaders)) {
    return { kind: 'table', headers: titleOrHeaders, rows: (headersOrRows ?? []) as TableRows };
  }
  const headers = (headersOrRows ?? []) as string[];
  const normalized = normalizeRows(rest);
  return titleOrHeaders
    ? { kind: 'table', title: titleOrHeaders, headers, rows: normalized }
    : { kind: 'table', headers, rows: normalized };
};

export const steps = (titleOrItems: string | string[] | undefined, ...items: (string | string[])[]): Block => {
  if (Array.isArray(titleOrItems)) return { kind: 'steps', items: flattenItems([titleOrItems, ...items]) };
  const flat = flattenItems(items);
  return titleOrItems ? { kind: 'steps', title: titleOrItems, items: flat } : { kind: 'steps', items: flat };
};

export const checklist = (titleOrItems: string | string[] | undefined, ...items: (string | string[])[]): Block => {
  if (Array.isArray(titleOrItems)) return { kind: 'checklist', items: flattenItems([titleOrItems, ...items]) };
  const flat = flattenItems(items);
  return titleOrItems ? { kind: 'checklist', title: titleOrItems, items: flat } : { kind: 'checklist', items: flat };
};

export const bars = (title: string, data: BarDatum[], unit?: string): Block => ({ kind: 'bars', title, unit, bars: data });
export const payoff = (
  title: string,
  xLabel: string,
  yLabel: string,
  points: PayoffPoint[],
  noteText?: string,
): Block => ({ kind: 'payoff', title, xLabel, yLabel, points, note: noteText });
export const candles = (title: string, data: CandleDatum[], noteText?: string): Block =>
  ({ kind: 'candles', title, candles: data, note: noteText });
