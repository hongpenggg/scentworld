// Requests every source URL and reports the ones that do not answer. It never fails the run:
// many sites refuse automated requests, so a person has to look. `npm run check:links`.
import { appendFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const file = process.argv[2] || fileURLToPath(new URL('../data/sources.json', import.meta.url));
const sources = Object.entries(JSON.parse(await readFile(file, 'utf8')));
const AGENT = 'Mozilla/5.0 (compatible; LinkCheck/1.0)';

async function request(url, method) {
  const response = await fetch(url, {
    method, redirect: 'follow', headers: { 'User-Agent': AGENT, Accept: 'text/html,*/*' }, signal: AbortSignal.timeout(20000),
  });
  await response.body?.cancel();
  return response.status;
}

async function check(url) {
  try {
    // Plenty of servers answer HEAD wrongly, so anything but success is retried with GET.
    const head = await request(url, 'HEAD').catch(() => 0);
    const status = head >= 200 && head < 400 ? head : await request(url, 'GET');
    return status < 400 ? null : `HTTP ${status}`;
  } catch (error) {
    return error.cause?.code || error.name;
  }
}

const failures = [];
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < sources.length) {
    const [id, source] = sources[next++];
    const problem = await check(source.url);
    if (problem) failures.push({ id, url: source.url, problem });
  }
}));
failures.sort((a, b) => a.id.localeCompare(b.id));

const cell = (s) => String(s).replace(/\|/g, '%7C').replace(/[\r\n<>]/g, ' ');
const report = [
  '## Source links', '',
  `${sources.length} checked, ${failures.length} did not answer normally.`, '',
  ...(failures.length
    ? ['| Source | Result | URL |', '|---|---|---|', ...failures.map((f) => `| ${cell(f.id)} | ${cell(f.problem)} | ${cell(f.url)} |`)]
    : []),
  '',
].join('\n');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, report);
