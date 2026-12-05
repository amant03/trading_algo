import fs from 'node:fs';

const mine = fs.readFileSync('frontend/src/lib/concallMine.ts', 'utf8').replace(/^export /gm, '');
const ai = fs.readFileSync('frontend/src/lib/concallAi.ts', 'utf8')
  .replace(/^import type \{ Swot, Tone \} from '\.\/concallMine';\r?\n\r?\n/, '')
  .replace(/^export /gm, '');
const handler = fs.readFileSync('frontend/src/server/macroHandler.ts', 'utf8')
  .replace(/import \{\r?\n  isFilingError,[\s\S]*?\} from '\.\.\/lib\/concallAi\.ts';\r?\n\r?\n/, '');

const banner = `// The concall reader below is copied from src/lib/concallMine.ts and
// src/lib/concallAi.ts. Vercel compiles each api/*.ts as its own function and
// does not bundle relative imports, so importing those files crashes this
// route before it can answer.

`;

fs.writeFileSync('frontend/api/macro.ts', banner + mine.trimEnd() + '\n\n' + ai.trimEnd() + '\n\n' + handler);
console.log('bytes', fs.statSync('frontend/api/macro.ts').size);
