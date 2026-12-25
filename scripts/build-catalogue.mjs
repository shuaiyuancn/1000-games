// Turns plan/catalogue.csv into src/data/catalogue.json. Usage: node scripts/build-catalogue.mjs <catalogue.csv>
import { readFileSync, writeFileSync } from 'node:fs';
const src = process.argv[2] || 'plan/catalogue.csv';
const lines = readFileSync(src, 'utf8').trim().split(/\r?\n/);
const parse = (l) => { const o = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i];
  if (q) { if (ch === '"' && l[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
  else if (ch === '"') q = true; else if (ch === ',') { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rows = lines.slice(1).map(parse).map(([n, genre, core, how, title, slug, change]) =>
  ({ n: +n, genre, core, coreId: slugify(core), how, title, slug, change }));
writeFileSync('src/data/catalogue.json', JSON.stringify(rows) + '\n');
console.log(rows.length, 'games');
