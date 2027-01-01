// Regression: main.tsx imported App (which imported ui.css) before index.css
// and design.css. ESM depth-first evaluation emitted ui.css BEFORE the legacy
// sheets in the production bundle, so thousands of ui.css rules silently lost.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const root = fileURLToPath(new URL('../../frontend/src', import.meta.url));
const main = readFileSync(join(root, 'main.tsx'), 'utf8');
const app = readFileSync(join(root, 'App.tsx'), 'utf8');

assert(!/import\s+['"][^'"]+\.css['"]/.test(app), 'App.tsx must not import CSS; main.tsx owns global stylesheet order');

const globalSheets = [
  './fonts-face.css',
  './index.css',
  './design.css',
  './learn.css',
  './insights.css',
  './pages/home.css',
  './ui.css',
];

const positions = globalSheets.map((sheet) => {
  const pos = main.indexOf(`import '${sheet}';`);
  assert(pos >= 0, `main.tsx imports ${sheet}`);
  return pos;
});
for (let i = 1; i < positions.length; i++) {
  assert(positions[i]! > positions[i - 1]!, `${globalSheets[i]} is imported after ${globalSheets[i - 1]}`);
}
const appImport = main.indexOf("import App from './App';");
assert(appImport > positions[positions.length - 1]!, 'App (and all lazy/component modules) is imported after ui.css');
console.log('global stylesheet order ok');
