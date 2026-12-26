// Size limits, gzipped. `npm run budget`.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file));
const KB = 1024;

/** The page's own scripts and styles, the Compose modules it imports on demand, and all their static imports. */
async function composeFiles() {
  const html = String(await read('index.html'));
  const found = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    if (tag.startsWith('<link') && !/rel="(stylesheet|modulepreload)"/.test(tag)) continue;
    const url = tag.match(/\b(?:src|href)="([^"]+)"/)?.[1];
    if (url && !/^[a-z]+:|^\/\//i.test(url)) found.push(path.posix.normalize(url.split('?')[0].replace(/^\.?\//, '')));
  }
  if (!found.some((f) => f.endsWith('.js'))) throw new Error('index.html loads no local script; budget cannot be measured');
  found.push('assets/js/composer.js', 'assets/js/rd-panel.js', 'assets/css/compose.css');

  const seen = new Set();
  const queue = [...found];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!file.endsWith('.js')) continue;
    const code = String(await read(file));
    // Static imports and re-exports only: import() is loaded later, on demand.
    for (const match of code.matchAll(/^\s*(?:import|export)\s+(?:[^'"()]*?\sfrom\s+)?['"](\.{1,2}\/[^'"]+)['"]/gm)) {
      queue.push(path.posix.join(path.posix.dirname(file), match[1]));
    }
  }
  return [...seen].sort();
}

const listed = async (dir, pattern) => (existsSync(path.join(root, dir))
  ? (await readdir(path.join(root, dir))).filter((f) => pattern.test(f)).map((f) => `${dir}/${f}`).sort()
  : []);

async function measure(name, files, limit) {
  let total = 0;
  const rows = [];
  for (const file of files) {
    const size = gzipSync(await read(file), { level: 9 }).length;
    total += size;
    rows.push(`    ${(size / KB).toFixed(1).padStart(7)} KB  ${file}`);
  }
  const ok = files.length > 0 && total < limit * KB;
  console.log(`${ok ? 'ok  ' : 'OVER'} ${name}: ${(total / KB).toFixed(1)} KB of ${limit} KB`);
  console.log(rows.join('\n') || '    nothing found');
  return ok;
}

const results = [
  await measure('Compose first view, JS and CSS', await composeFiles(), 150),
  await measure('Atlas vendor', await listed('assets/vendor', /\.(js|json)$/), 200),
  await measure('Data files', await listed('data', /\.json$/), 450),
];
if (results.includes(false)) process.exitCode = 1;
