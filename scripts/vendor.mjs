// Rebuilds assets/vendor/: a tree-shaken three.js bundle, compact land geometry and licences.
// Run with `npm run vendor`. The output is committed, so the host needs no build step.
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// VENDOR_MODULES lets the script resolve packages installed outside the repo.
const base = process.env.VENDOR_MODULES || root;
const require = createRequire(path.join(base, 'package.json'));
const esbuild = require('esbuild');
const topo = require('topojson-client');
const out = path.join(root, 'assets/vendor');
await mkdir(out, { recursive: true });

const THREE_EXPORTS = [
  'WebGLRenderer', 'Scene', 'PerspectiveCamera', 'SphereGeometry', 'PlaneGeometry',
  'BufferGeometry', 'BufferAttribute', 'InstancedBufferGeometry', 'InstancedBufferAttribute',
  'Mesh', 'LineSegments', 'Points', 'ShaderMaterial', 'CanvasTexture', 'Vector3', 'Color',
  'BackSide', 'DoubleSide', 'AdditiveBlending', 'CustomBlending', 'OneFactor',
  'OneMinusSrcAlphaFactor', 'DynamicDrawUsage', 'LinearFilter', 'LinearMipmapLinearFilter',
];
await esbuild.build({
  stdin: { contents: `export { ${THREE_EXPORTS.join(', ')} } from 'three';`, resolveDir: base },
  nodePaths: [path.join(base, 'node_modules')],
  bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'eof',
  outfile: path.join(out, 'three.bundle.js'),
});

// Land and borders: simplified (about 0.06 degrees), snapped to 0.05 degrees, delta encoded.
const STEP = 20; // units per degree
const atlas = async (name) =>
  JSON.parse(await readFile(require.resolve(`world-atlas/${name}`), 'utf8'));

function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const len = dx * dx + dy * dy;
    let worst = 0;
    let at = 0;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > tolerance * tolerance) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function encode(line) {
  const result = [];
  let x = 0;
  let y = 0;
  for (const [lng, lat] of simplify(line, 0.06)) {
    const nx = Math.round(lng * STEP);
    const ny = Math.round(lat * STEP);
    if (result.length && nx === x && ny === y) continue;
    result.push(nx - x, ny - y);
    x = nx;
    y = ny;
  }
  return result;
}

const land = await atlas('land-50m.json');
const countries = await atlas('countries-50m.json');
const polygons = topo.feature(land, land.objects.land).features
  .flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));
const rings = polygons.flat().map(encode).filter((r) => r.length >= 8);
const borders = topo.mesh(countries, countries.objects.countries, (a, b) => a !== b)
  .coordinates.map(encode).filter((r) => r.length >= 4);
await writeFile(path.join(out, 'land.json'), JSON.stringify({ step: STEP, land: rings, borders }));

const threeDir = path.dirname(require.resolve('three'));
const licence = async (file) => (await readFile(file, 'utf8')).trim();
await writeFile(path.join(out, 'LICENSES.txt'), [
  'three.js (three.bundle.js)', await licence(path.join(threeDir, '..', 'LICENSE')), '',
  'world-atlas (land.json), derived from Natural Earth, which is in the public domain',
  await licence(path.join(path.dirname(require.resolve('world-atlas/land-50m.json')), 'LICENSE')), '',
].join('\n'));
console.log('Vendor files written to assets/vendor/');
