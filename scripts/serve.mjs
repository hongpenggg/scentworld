// Local static server that sends the headers from vercel.json, so CSP breakage shows up
// before deployment. `npm run dev`, or `node scripts/serve.mjs --port 4000`.
// There is no AI function here: /api/* answers 404, as on any static host.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8',
};

/** vercel.json "source" patterns used here are literal text plus "(.*)". */
const matcher = (source) => new RegExp(`^${source.split('(.*)').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);

const config = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8'));
const rules = (config.headers || []).map((rule) => ({ test: matcher(rule.source), headers: rule.headers }));

async function locate(pathname) {
  const file = path.join(root, pathname);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  if (/(^|\/)(\.|node_modules(\/|$)|api(\/|$))/.test(pathname)) return null;
  const info = await stat(file).catch(() => null);
  if (info?.isDirectory()) {
    return pathname.endsWith('/') ? locate(`${pathname}index.html`) : { redirect: `${pathname}/` };
  }
  return info ? { file } : null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return res.writeHead(400).end();
  }
  for (const rule of rules) {
    if (rule.test.test(pathname)) for (const { key, value } of rule.headers) res.setHeader(key, value);
  }
  res.setHeader('Cache-Control', 'no-store');
  const found = await locate(pathname);
  if (found?.redirect) return res.writeHead(308, { Location: found.redirect + url.search }).end();
  if (!found) return res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  const body = await readFile(found.file);
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(found.file)] || 'application/octet-stream',
    'Content-Length': body.length,
  }).end(req.method === 'HEAD' ? undefined : body);
});

const flag = process.argv.indexOf('--port');
const port = Number(flag === -1 ? process.env.PORT || 3000 : process.argv[flag + 1]);
server.listen(port, '127.0.0.1', () => console.log(`ScentWorld at http://localhost:${port}`));
