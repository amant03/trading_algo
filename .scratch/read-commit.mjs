import fs from 'node:fs';
const h = fs.readFileSync('.scratch/commit.html', 'utf8');
const keys = ['statusCheck', 'checkRun', 'Deploy Frontend', 'no checks', 'conclusion', 'workflow'];
for (const k of keys) {
  const i = h.indexOf(k);
  console.log(k, i === -1 ? 'missing' : h.slice(Math.max(0, i - 80), i + 160).replace(/\s+/g, ' '));
}
