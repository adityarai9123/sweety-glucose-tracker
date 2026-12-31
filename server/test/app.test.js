import test from 'node:test';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { handleError } from '../src/middleware/errors.js';
import jwt from 'jsonwebtoken';
import { todayIn } from '../src/utils/readings.js';

const env = {
  nodeEnv: 'test', timezone: 'Asia/Kolkata', clientOrigin: 'https://allowed.example', jwtSecret: randomBytes(32).toString('hex'),
};

async function start(t, query, settings = env, dist) {
  const server = createApp({ query }, settings, undefined, undefined, dist).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}/api`;
}

test('production serves browser routes and assets while keeping API errors JSON', async t => {
  const dist = await mkdtemp(join(tmpdir(), 'sweety-client-'));
  t.after(() => rm(dist, { recursive: true, force: true }));
  await writeFile(join(dist, 'index.html'), '<main>Sweety</main>');
  await writeFile(join(dist, 'app.js'), 'void 0');
  const api = await start(t, async () => {}, { ...env, nodeEnv: 'production' }, dist);
  const { origin } = new URL(api);
  for (const path of ['/', '/login', '/register', '/dashboard', '/readings', '/reports?date=2024-02-29']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    assert.ok(response.headers.has('content-security-policy'));
    assert.equal(await response.text(), '<main>Sweety</main>');
  }
  assert.equal(await (await fetch(origin + '/app.js')).text(), 'void 0');
  assert.equal((await fetch(origin + '/missing.js')).status, 404);
  assert.equal((await fetch(api + '/health')).status, 200);
  assert.equal((await fetch(api + '/readings')).status, 401);
  for (const path of ['/api', '/api/unknown', '/api/auth/missing']) {
    const response = await fetch(origin + path, { headers: { Accept: 'text/html' } });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Not found' });
  }
  const dev = await start(t, undefined, env, dist);
  assert.equal((await fetch(new URL('/login', dev))).status, 404);
});

test('only explicit single-hop production proxy trust is enabled', () => {
  const production = { ...env, nodeEnv: 'production' };
  assert.equal(createApp({}, production).get('trust proxy'), false);
  assert.equal(createApp({}, { ...env, trustProxyHops: 1 }).get('trust proxy'), false);
  assert.equal(createApp({}, { ...production, trustProxyHops: 1 }).get('trust proxy'), 1);
});

test('calendar requires a session and only exposes the local day and timezone', async t => {
  const api = await start(t);
  assert.equal((await fetch(api + '/calendar')).status, 401);
  const token = jwt.sign({ sub: '1' }, env.jwtSecret, { expiresIn: 60 });
  const response = await fetch(api + '/calendar', { headers: { Cookie: 'sweety_session=' + token } });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { today: todayIn(env.timezone), timezone: env.timezone });
});

test('health checks the database', async t => {
  let sql;
  const api = await start(t, async query => { sql = query.text; });
  const response = await fetch(api + '/health');
  assert.equal(sql, 'SELECT 1');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('health hides connection errors', async t => {
  const api = await start(t, async () => { throw new Error('private details'); });
  const response = await fetch(api + '/health');
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { status: 'unavailable' });
});

test('unknown routes and malformed JSON return safe errors', async t => {
  const api = await start(t);
  assert.equal((await fetch(api)).status, 404);
  const response = await fetch(api, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Invalid request' });
});

test('CORS grants only the configured origin and Helmet sets security headers', async t => {
  const api = await start(t, async () => {});
  const allowed = await fetch(api + '/health', { headers: { Origin: env.clientOrigin } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), env.clientOrigin);
  assert.equal(allowed.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(allowed.headers.has('content-security-policy'));
  assert.equal(allowed.headers.has('x-powered-by'), false);
  const denied = await fetch(api + '/health', { headers: { Origin: 'https://other.example' } });
  assert.equal(denied.headers.has('access-control-allow-origin'), false);
});

test('internal errors expose no private details in responses or logs', t => {
  const log = t.mock.method(console, 'error', () => {});
  const response = {
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
  handleError(new Error('private details'), {}, response);
  assert.equal(response.code, 500);
  assert.deepEqual(response.body, { error: 'Internal server error' });
  assert.deepEqual(log.mock.calls[0].arguments, ['Unhandled request error']);
});
