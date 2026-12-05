import fs from 'fs';

const macroPath = 'frontend/api/macro.ts';
let macro = fs.readFileSync(macroPath, 'utf8');
macro = macro.replace("import { peersResponse } from '../src/lib/peersRoute';\n\n", '');
const profile = fs.readFileSync('frontend/src/lib/companyProfile.ts', 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '');
const table = fs.readFileSync('frontend/src/lib/peerTable.ts', 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '');
let route = fs.readFileSync('frontend/src/lib/peersRoute.ts', 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '');
route = route
  .replace(/\bTTL_MS\b/g, 'PEERS_TTL')
  .replace(/\bSYM_RE\b/g, 'PEERS_SYM')
  .replace(/\bUA\b/g, 'PEERS_UA')
  .replace(/function json\b/g, 'function peersJson')
  .replace(/\breturn json\(/g, 'return peersJson(');
const block = `
// Inlined on purpose. Vercel does not ship relative imports with this function,
// and a separate api file would be a 13th serverless function.
${profile}
${table}
${route}
`;
if (macro.includes('function peersResponse')) throw new Error('already inlined');
fs.writeFileSync(macroPath, macro.trimEnd() + '\n' + block);
console.log('macro bytes', fs.statSync(macroPath).size);
