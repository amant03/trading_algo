import type { Chapter, GlossaryTerm, LearningPath, Module } from './types';
import { market } from './modules/market';
import { charts } from './modules/charts';
import { business } from './modules/business';
import { money } from './modules/money';
import { futures } from './modules/futures';
import { options } from './modules/options';
import { optionStrategies } from './modules/optionStrategies';
import { globalMarkets } from './modules/globalMarkets';
import { risk } from './modules/risk';
import { systems } from './modules/systems';
import { terminal } from './modules/terminal';

export const MODULES: Module[] = [
  market,
  charts,
  business,
  money,
  futures,
  options,
  optionStrategies,
  globalMarkets,
  risk,
  systems,
  terminal,
];

export const LEARNING_PATHS: LearningPath[] = [
  {
    slug: 'start-here',
    title: 'Start here',
    blurb: 'How prices, orders and ownership work — then the money habits that keep a beginner safe.',
    audience: 'First 2–3 weeks',
    moduleSlugs: ['market', 'business', 'money', 'risk'],
  },
  {
    slug: 'become-an-investor',
    title: 'Become an investor',
    blurb: 'Read businesses, value them calmly, and build a boring portfolio you can actually maintain.',
    audience: 'After the basics',
    moduleSlugs: ['business', 'money', 'terminal', 'risk'],
  },
  {
    slug: 'trade-with-a-system',
    title: 'Trade with a system',
    blurb: 'Charts, risk sheets and backtests — then paper-trade the rule before real money touches it.',
    audience: 'Active learners',
    moduleSlugs: ['market', 'charts', 'risk', 'systems', 'terminal'],
  },
  {
    slug: 'derivatives-with-defined-risk',
    title: 'Derivatives, defined risk first',
    blurb: 'Futures and options from contract mechanics to spreads, hedging and expiry discipline.',
    audience: 'Proceed slowly',
    moduleSlugs: ['futures', 'options', 'option-strategies', 'risk', 'global-markets'],
  },
];

export function chapterKey(moduleSlug: string, chapterSlug: string): string {
  return `${moduleSlug}/${chapterSlug}`;
}

export function moduleMinutes(mod: Module): number {
  return mod.chapters.reduce((sum, ch) => sum + ch.minutes, 0);
}

export function findModule(slug: string | undefined): Module | undefined {
  if (!slug) return undefined;
  return MODULES.find((m) => m.slug === slug);
}

export interface ChapterHit {
  module: Module;
  chapter: Chapter;
  index: number;
  moduleIndex: number;
}

export function findChapter(moduleSlug: string | undefined, chapterSlug: string | undefined): ChapterHit | undefined {
  const moduleIndex = MODULES.findIndex((m) => m.slug === moduleSlug);
  if (moduleIndex < 0) return undefined;
  const mod = MODULES[moduleIndex];
  const index = mod.chapters.findIndex((c) => c.slug === chapterSlug);
  if (index < 0) return undefined;
  return { module: mod, chapter: mod.chapters[index], index, moduleIndex };
}

export function flatChapters(): ChapterHit[] {
  const out: ChapterHit[] = [];
  MODULES.forEach((mod, moduleIndex) => {
    mod.chapters.forEach((chapter, index) => {
      out.push({ module: mod, chapter, index, moduleIndex });
    });
  });
  return out;
}

function blockText(block: Chapter['blocks'][number]): string {
  switch (block.kind) {
    case 'p':
    case 'h':
    case 'note':
      return block.text;
    case 'callout':
      return `${block.title} ${block.text}`;
    case 'ul':
    case 'steps':
    case 'checklist':
      return block.items.join(' ');
    case 'example':
    case 'formula':
      return `${block.title ?? ''} ${block.lines.join(' ')}`;
    case 'table':
      return `${block.title ?? ''} ${block.headers.join(' ')} ${block.rows.flat().join(' ')}`;
    case 'bars':
      return `${block.title} ${block.bars.map((bar) => `${bar.label} ${bar.display ?? bar.value}`).join(' ')}`;
    case 'payoff':
      return `${block.title} ${block.note ?? ''}`;
    case 'candles':
      return `${block.title} ${block.note ?? ''}`;
    default:
      return '';
  }
}

export function chapterText(ch: Chapter): string {
  const parts = [
    ch.title,
    ch.strap ?? '',
    ...(ch.outcomes ?? []),
    ...(ch.takeaways ?? []),
    ...(ch.terms ?? []).flatMap((term) => [term.term, term.definition]),
    ...(ch.practice ?? []),
    ...ch.blocks.map(blockText),
  ];
  return parts.join('\n');
}

export function chapterWords(ch: Chapter): number {
  return chapterText(ch).split(/\s+/).filter(Boolean).length;
}

export function moduleWords(mod: Module): number {
  return mod.chapters.reduce((sum, ch) => sum + chapterWords(ch), 0);
}

export interface CurriculumTotals {
  modules: number;
  chapters: number;
  minutes: number;
  words: number;
  questions: number;
  terms: number;
}

export function curriculumTotals(): CurriculumTotals {
  return {
    modules: MODULES.length,
    chapters: flatChapters().length,
    minutes: MODULES.reduce((sum, mod) => sum + moduleMinutes(mod), 0),
    words: MODULES.reduce((sum, mod) => sum + moduleWords(mod), 0),
    questions: flatChapters().reduce((sum, hit) => sum + hit.chapter.quiz.length, 0),
    terms: glossary().length,
  };
}

export interface SearchHit extends ChapterHit {
  score: number;
  snippet: string;
}

export function searchChapters(query: string, limit = 14): SearchHit[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];
  const words = needle.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (const hit of flatChapters()) {
    const { module: mod, chapter: ch } = hit;
    const title = ch.title.toLowerCase();
    const moduleTitle = mod.title.toLowerCase();
    const strapline = (ch.strap ?? '').toLowerCase();
    const outcomes = (ch.outcomes ?? []).join(' ').toLowerCase();
    const terms = (ch.terms ?? []).map((term) => term.term.toLowerCase()).join(' ');
    const body = ch.blocks.map(blockText).join('\n').toLowerCase();

    let score = 0;
    if (title.includes(needle)) score += 40;
    if (moduleTitle.includes(needle)) score += 14;
    if (strapline.includes(needle)) score += 18;
    if (outcomes.includes(needle)) score += 12;
    if (terms.includes(needle)) score += 16;
    if (body.includes(needle)) score += 8;
    for (const word of words) {
      if (word.length < 3) continue;
      if (title.includes(word)) score += 6;
      if (terms.includes(word)) score += 4;
      if (outcomes.includes(word)) score += 3;
      if (body.includes(word)) score += 1;
    }
    if (!score) continue;

    let snippet = ch.strap ?? ch.title;
    const lowerBody = ch.blocks.map(blockText).join(' ');
    const at = lowerBody.toLowerCase().indexOf(words[0] ?? needle);
    if (at >= 0) snippet = `…${lowerBody.slice(Math.max(0, at - 70), at + 150).trim()}…`;

    hits.push({ ...hit, score, snippet });
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

export interface GlossaryEntry extends GlossaryTerm {
  moduleSlug: string;
  chapterSlug: string;
  chapterTitle: string;
}

export function glossary(): GlossaryEntry[] {
  const byTerm = new Map<string, GlossaryEntry>();
  for (const hit of flatChapters()) {
    for (const term of hit.chapter.terms ?? []) {
      const key = term.term.trim().toLowerCase();
      if (!key) continue;
      const entry: GlossaryEntry = {
        term: term.term.trim(),
        definition: term.definition.trim(),
        moduleSlug: hit.module.slug,
        chapterSlug: hit.chapter.slug,
        chapterTitle: hit.chapter.title,
      };
      const existing = byTerm.get(key);
      if (!existing) byTerm.set(key, entry);
    }
  }
  return [...byTerm.values()].sort((a, b) => a.term.localeCompare(b.term));
}

const RICH_KINDS = new Set(['example', 'table', 'formula', 'steps', 'checklist', 'bars', 'payoff', 'candles']);

export function curriculumErrors(modules: Module[] = MODULES): string[] {
  const errors: string[] = [];
  const slugs = new Set<string>();

  if (modules.length < 10) errors.push(`expected at least 10 modules, found ${modules.length}`);

  for (const mod of modules) {
    if (!/^[a-z0-9-]+$/.test(mod.slug)) errors.push(`bad module slug ${mod.slug}`);
    if (slugs.has(mod.slug)) errors.push(`duplicate module ${mod.slug}`);
    slugs.add(mod.slug);
    if (mod.chapters.length < 6) errors.push(`${mod.slug} needs at least 6 chapters`);
    if (!(mod.outcome ?? '').trim()) errors.push(`${mod.slug} needs a module outcome`);
    if (!Array.isArray(mod.prereqs)) errors.push(`${mod.slug} needs a prerequisites list`);
    if (!mod.project?.title.trim() || !mod.project?.description.trim()) errors.push(`${mod.slug} needs a project`);

    const seen = new Set<string>();
    for (const ch of mod.chapters) {
      const id = chapterKey(mod.slug, ch.slug);
      if (!/^[a-z0-9-]+$/.test(ch.slug)) errors.push(`bad chapter slug ${id}`);
      if (seen.has(ch.slug)) errors.push(`duplicate chapter ${id}`);
      seen.add(ch.slug);

      if (ch.blocks.length < 9) errors.push(`${id} is too thin (${ch.blocks.length} blocks)`);
      if (!ch.blocks.some((block) => RICH_KINDS.has(block.kind))) errors.push(`${id} needs a worked example, table or visual`);
      if (chapterWords(ch) < 420) errors.push(`${id} needs more depth (${chapterWords(ch)} words)`);
      if (ch.minutes < 5 || ch.minutes > 28) errors.push(`${id} minutes ${ch.minutes}`);
      if (!(ch.strap ?? '').trim()) errors.push(`${id} needs a strap`);
      if ((ch.outcomes ?? []).length < 2) errors.push(`${id} needs at least two outcomes`);
      if ((ch.takeaways ?? []).length < 3) errors.push(`${id} needs at least three takeaways`);
      if ((ch.terms ?? []).length < 2) errors.push(`${id} needs at least two glossary terms`);
      if ((ch.practice ?? []).length < 2) errors.push(`${id} needs at least two practice tasks`);
      if (ch.quiz.length < 3) errors.push(`${id} needs three checks`);

      ch.blocks.forEach((block, bi) => {
        if (block.kind === 'payoff') {
          if (block.points.length < 3) errors.push(`${id} block ${bi} payoff needs at least three points`);
          const xs = block.points.map((point) => point.x);
          if (!xs.every((x, i) => i === 0 || x > xs[i - 1])) errors.push(`${id} block ${bi} payoff x values must increase`);
          if (!block.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))) {
            errors.push(`${id} block ${bi} payoff has a non-finite point`);
          }
        }
        if (block.kind === 'candles') {
          if (block.candles.length < 2) errors.push(`${id} block ${bi} candles needs at least two candles`);
          if (!block.candles.every((c) => c.high >= Math.max(c.open, c.close) && c.low <= Math.min(c.open, c.close))) {
            errors.push(`${id} block ${bi} candle high/low is inconsistent`);
          }
        }
        if (block.kind === 'bars' && block.bars.length < 2) errors.push(`${id} block ${bi} bars needs at least two bars`);
        if (block.kind === 'table' && block.rows.some((row) => row.length !== block.headers.length)) {
          errors.push(`${id} block ${bi} table row width does not match headers`);
        }
      });

      ch.quiz.forEach((q, i) => {
        if (q.choices.length !== 4) errors.push(`${id}#${i} choices`);
        if (q.answer < 0 || q.answer > 3) errors.push(`${id}#${i} answer`);
        const unique = new Set(q.choices);
        if (unique.size !== 4) errors.push(`${id}#${i} duplicate choice`);
        if (!q.why.trim() || !q.prompt.trim()) errors.push(`${id}#${i} empty prompt`);
      });
    }
  }

  const totalChapters = modules.reduce((sum, mod) => sum + mod.chapters.length, 0);
  if (totalChapters < 74) errors.push(`expected at least 74 chapters, found ${totalChapters}`);
  return errors;
}
