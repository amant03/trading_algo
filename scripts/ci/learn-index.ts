/**
 * Build the compact Learn retrieval index used by the site assistant.
 *
 * The Vercel API compiles each file in frontend/api on its own and cannot
 * import the TypeScript curriculum. This script writes a plain JSON copy to
 * frontend/public/learn-index.json so the assistant can ground concept
 * answers in the same chapters readers see under /learn.
 *
 * Usage: npm run learn:index
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chapterText, flatChapters } from '../../frontend/src/learn/curriculum.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'frontend', 'public', 'learn-index.json');

const chapters = flatChapters().map(({ module, chapter }) => ({
  path: `/learn/${module.slug}/${chapter.slug}`,
  module: module.slug,
  moduleTitle: module.title,
  title: chapter.title,
  strap: chapter.strap,
  terms: (chapter.terms ?? []).map((term) => ({ term: term.term, definition: term.definition })),
  text: chapterText(chapter),
}));

writeFileSync(out, JSON.stringify({ version: 1, chapters }));
console.log(`learn-index: ${chapters.length} chapters -> ${out}`);
