import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/openrouter.ts';

const MIX = { top: ['Bergamot'], heart: ['Rose'], base: ['Cedar'] };
const SECRET = 'sk-test-secret-value';

function response() {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    status(code) { res.statusCode = code; return res; },
    json(body) { res.body = body; return res; },
    send(body) { res.body = body; return res; },
    end(body) { res.body ??= body; return res; },
    setHeader(name, value) { res.headers[name.toLowerCase()] = value; return res; },
  };
  return res;
}

const upstream = (content, status = 200) =>
  new Response(JSON.stringify(status === 200 ? { choices: [{ message: { content } }] } : { error: { message: content } }), { status });

async function call(t, body, { method = 'POST', reply, key = SECRET } = {}) {
  const fetched = t.mock.method(globalThis, 'fetch', reply ?? (async () => upstream('{"name":"A","description":"B","critique":"C"}')));
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  const before = process.env.OPENROUTER_API_KEY;
  if (key) process.env.OPENROUTER_API_KEY = key;
  else delete process.env.OPENROUTER_API_KEY;
  t.after(() => {
    mock.restoreAll();
    if (before === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = before;
  });
  const res = response();
  const headers = { 'content-type': 'application/json', 'content-length': String(JSON.stringify(body ?? '').length) };
  await handler({ method, body, headers, socket: {} }, res);
  return { res, fetched };
}

const sent = (fetched) => JSON.parse(fetched.mock.calls[0].arguments[1].body);

test('dream returns a name and description', async (t) => {
  const { res } = await call(t, { task: 'dream', mix: MIX }, { reply: async () => upstream('{"name":"Dusk","description":"A warm room."}') });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.name, 'Dusk');
  assert.equal(res.body.description, 'A warm room.');
});

test('critique returns the critique text', async (t) => {
  const { res } = await call(t, { task: 'critique', mix: MIX }, { reply: async () => upstream('{"critique":"Add something green."}') });
  assert.equal(res.statusCode, 200);
  assert.match(res.body.critique, /Add something green/);
});

test('the server chooses the model and writes the prompt', async (t) => {
  const { fetched } = await call(t, { task: 'dream', mix: MIX });
  const body = sent(fetched);
  assert.match(body.model, /free/);
  assert.match(JSON.stringify(body.messages), /Bergamot/);
  assert.doesNotMatch(JSON.stringify(body), new RegExp(SECRET));
});

const REJECTED = {
  'a raw chat request': { model: 'expensive/model', messages: [{ role: 'user', content: 'hi' }] },
  'a chosen model': { task: 'dream', mix: MIX, model: 'expensive/model' },
  'an unknown task': { task: 'translate', mix: MIX },
  'no mix': { task: 'dream' },
  'a mix that is not lists': { task: 'dream', mix: { top: 'Rose', heart: [], base: [] } },
  'an empty mix': { task: 'dream', mix: { top: [], heart: [], base: [] } },
  'too many notes': { task: 'dream', mix: { top: Array(500).fill('Rose'), heart: [], base: [] } },
  'an oversize note': { task: 'dream', mix: { top: ['x'.repeat(20000)], heart: [], base: [] } },
  'no body': undefined,
};

for (const [what, body] of Object.entries(REJECTED)) {
  test(`does not forward ${what}`, async (t) => {
    const { res, fetched } = await call(t, body);
    // An extra "model" may be ignored instead of refused, but it must never reach the service.
    if (what === 'a chosen model' && res.statusCode === 200) return assert.notEqual(sent(fetched).model, body.model);
    assert.ok(res.statusCode >= 400 && res.statusCode < 500, `status ${res.statusCode}`);
    assert.equal(fetched.mock.callCount(), 0);
  });
}

test('only POST is accepted', async (t) => {
  const { res, fetched } = await call(t, undefined, { method: 'GET' });
  assert.equal(res.statusCode, 405);
  assert.equal(fetched.mock.callCount(), 0);
});

test('without a key it says it is not set up', async (t) => {
  const { res, fetched } = await call(t, { task: 'dream', mix: MIX }, { key: null });
  assert.ok(res.statusCode >= 500);
  assert.equal(fetched.mock.callCount(), 0);
});

const FAILURES = {
  'an upstream error': async () => upstream(`account ${SECRET} is out of credit`, 402),
  'a rate limit': async () => upstream('internal-detail', 429),
  'a network failure': async () => { throw new Error(`connect failed with ${SECRET}`); },
  'an unreadable reply': async () => new Response('<html>internal-detail</html>', { status: 200 }),
};

for (const [what, reply] of Object.entries(FAILURES)) {
  test(`does not leak ${what}`, async (t) => {
    const { res } = await call(t, { task: 'dream', mix: MIX }, { reply });
    assert.ok(res.statusCode >= 400, `status ${res.statusCode}`);
    assert.doesNotMatch(JSON.stringify(res.body), /sk-test|out of credit|internal-detail|connect failed/);
  });
}
