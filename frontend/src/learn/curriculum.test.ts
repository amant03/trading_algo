import { curriculumErrors, curriculumTotals, glossary, MODULES, flatChapters } from './curriculum.ts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const errors = curriculumErrors();
assert(errors.length === 0, errors.join('\n'));

const flat = flatChapters();
assert(flat.length === MODULES.reduce((n, m) => n + m.chapters.length, 0), 'flat chapter count');
assert(new Set(flat.map((h) => `${h.module.slug}/${h.chapter.slug}`)).size === flat.length, 'chapter ids unique');
assert(MODULES.length >= 11, 'eleven modules');
assert(flat.length >= 74, 'a full course, not a stub');

const totals = curriculumTotals();
assert(totals.words >= 30000, `expected a deep course (>=30k words), found ${totals.words}`);
assert(totals.questions >= flat.length * 3, 'at least three checks per chapter');
assert(glossary().length >= 120, 'a real glossary, not a handful of terms');

for (const mod of MODULES) {
  assert(mod.chapters.length >= 6, `${mod.slug} needs at least six chapters`);
  assert(mod.outcome.trim().length > 20, `${mod.slug} needs a real outcome`);
}
