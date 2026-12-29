import assert from 'node:assert/strict';
import { cleanEntitiesDeep } from './clean-entities.ts';

assert.deepEqual(
  cleanEntitiesDeep({
    name: 'M&amp;M',
    sector: 'Pharmaceuticals &amp; Biotechnology',
    list: ['Research &amp; Development', '&#39;quoted&#39;', 'Rs &#x20b9; 10'],
  }),
  {
    name: 'M&M',
    sector: 'Pharmaceuticals & Biotechnology',
    list: ['Research & Development', "'quoted'", 'Rs ₹ 10'],
  },
);

console.log('clean entities: ok');
