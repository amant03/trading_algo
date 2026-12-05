import fs from 'node:fs';
const h = fs.readFileSync('.scratch/actions.html', 'utf8');
const nums = [...h.matchAll(/runNumber\\":(\d+)/g)].map((m) => m[1]);
console.log('runs', nums.slice(0, 12).join(','));
const titles = [...h.matchAll(/"title":"([^"]{0,90})/g)].map((m) => m[1]);
console.log(titles.slice(0, 8).join('\n'));
