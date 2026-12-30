import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { validateJwtSecret } from '../src/config/env.js';

const origin = 'https://client.example';
const password = '  ' + randomBytes(12).toString('hex') + ' ';
const account = { name: ' Demo ', email: ' Demo@Example.COM ', password };
const profile = { id: '1', name: 'Demo', email: 'demo@example.com' };

async function setup(t, nodeEnv = 'test') {
  const jwtSecret = randomBytes(32).toString('hex');
  const records = new Map();
  const users = {
    async create({ name, email, passwordHash }) {
      if (records.has(email)) return;
      const user = { id: String(records.size + 1), name, email, password_hash: passwordHash };
      records.set(email, user);
      return user;
    },
    async findByEmail(email) { return records.get(email); },
    async findById(id) { return [...records.values()].find(user => user.id === id); },
  };
  const app = createApp(null, { nodeEnv, clientOrigin: origin, jwtSecret }, users);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/auth/`;
  async function request(path, body, headers = {}) {
    const requestHeaders = new Headers({ Origin: origin, 'Content-Type': 'application/json' });
    for (const [key, value] of Object.entries(headers)) {
      if (value === undefined) requestHeaders.delete(key);
      else requestHeaders.set(key, value);
    }
    const response = await fetch(base + path, {
      method: path.startsWith('me') ? 'GET' : 'POST',
      headers: requestHeaders,
      body: JSON.stringify(body),
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response;
  }
  return { request, records, jwtSecret, users };
}

test('registration normalizes, hashes, excludes private fields and handles races', async t => {
  const { request, records } = await setup(t);
  const responses = await Promise.all([
    request('register', account), request('register', { ...account, email: profile.email }),
  ]);
  assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
  const success = responses.find(r => r.status === 201);
  assert.equal(success.headers.has('set-cookie'), false);
  assert.deepEqual(await success.json(), { user: profile });
  const hash = records.get(profile.email).password_hash;
  assert.ok(await bcrypt.compare(password, hash));
  assert.equal(await bcrypt.compare(password.trim(), hash), false);
});

test('JSON, required fields, trimmed names and UTF-8 password limits', async t => {
  const { request } = await setup(t);
  for (const input of [{}, { name: ' ' }, { name: 'a'.repeat(101) }, { email: 'bad' },
    { password: '1234567' }, { password: 'é'.repeat(37) }, { password: 'x'.repeat(73) }]) {
    const body = Object.keys(input).length ? { ...account, ...input } : {};
    assert.equal((await request('register', body)).status, 400);
  }
  for (const path of ['register', 'login']) {
    assert.equal((await request(path, account, { 'Content-Type': 'text/plain' })).status, 415);
  }
  assert.equal((await request('register', { ...account, password: 'é'.repeat(36) })).status, 201);
});

test('normalized email, name and password boundaries apply before storage or login', async t => {
  const { request } = await setup(t);
  const email = 'a'.repeat(64) + '@' + 'b'.repeat(62) + '.' + 'c'.repeat(62) + '.' + 'd'.repeat(63);
  assert.equal(email.length, 254);
  const valid = { ...account, email: ' ' + email + ' ', password: '😀'.repeat(8) };
  for (const path of ['register', 'login']) {
    assert.equal((await request(path, { ...valid, email: 'a' + email })).status, 400);
  }
  assert.equal((await request('register', { ...valid, name: 'A\0B' })).status, 400);
  assert.equal((await request('register', valid)).status, 201);
  assert.equal((await request('login', valid)).status, 200);
  assert.equal((await request('login', { ...valid, password: 'é'.repeat(37) })).status, 400);
});

test('login issues a minimal signed cookie, me trusts only sub, logout is repeatable', async t => {
  const { request, jwtSecret } = await setup(t);
  await request('register', account);
  const result = await request('login', { email: ' DEMO@example.com ', password });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('access-control-allow-credentials'), 'true');
  assert.deepEqual(await result.json(), { user: profile });
  const cookie = result.headers.get('set-cookie');
  for (const attr of ['HttpOnly', 'SameSite=Strict', 'Path=/api', 'Max-Age=28800']) {
    assert.ok(cookie.includes(attr));
  }
  assert.ok(!cookie.includes('Secure'));
  const Cookie = cookie.split(';')[0];
  const claims = jwt.verify(Cookie.split('=')[1], jwtSecret, { algorithms: ['HS256'] });
  assert.deepEqual(Object.keys(claims).sort(), ['exp', 'iat', 'sub']);
  assert.equal(claims.exp - claims.iat, 28800);
  assert.equal(claims.sub, profile.id);
  const me = await request('me?userId=42', undefined, { Cookie });
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { user: profile });
  const expired = jwt.sign({ sub: profile.id }, jwtSecret, { expiresIn: -1 });
  for (const headers of [{ Cookie }, {}, { Cookie: 'sweety_session=invalid' },
    { Cookie: 'sweety_session=' + expired }]) {
    const logout = await request('logout', undefined, headers);
    assert.equal(logout.status, 204);
    const cleared = logout.headers.get('set-cookie');
    assert.ok(cleared.startsWith('sweety_session=;'));
    assert.ok(cleared.includes('1970') && cleared.includes('Path=/api'));
  }
});

test('production cookies require HTTPS and invalid credentials are indistinguishable', async t => {
  const { request } = await setup(t, 'production');
  await request('register', account);
  for (const input of [{ ...account, email: 'missing@example.org' }, { ...account, password: password.trim() }]) {
    const result = await request('login', input);
    assert.equal(result.status, 401);
    assert.deepEqual(await result.json(), { error: 'Invalid email or password' });
    assert.equal(result.headers.has('set-cookie'), false);
  }
  for (const path of ['login', 'logout']) {
    assert.ok((await request(path, account)).headers.get('set-cookie')?.includes('Secure'));
  }
});

test('me rejects missing, corrupt, expired, wrong-key and wrong-algorithm cookies', async t => {
  const { request, jwtSecret, records } = await setup(t);
  records.set(profile.email, profile);
  const payload = { sub: '1' };
  const tokens = [
    'invalid', jwt.sign(payload, jwtSecret, { expiresIn: -1 }),
    jwt.sign(payload, randomBytes(32), { expiresIn: 60 }),
    jwt.sign(payload, jwtSecret, { algorithm: 'HS512', expiresIn: 60 }),
    jwt.sign(payload, jwtSecret),
  ];
  assert.equal((await request('me')).status, 401);
  for (const token of tokens) {
    const result = await request('me', undefined, { Cookie: 'sweety_session=' + token });
    assert.equal(result.status, 401);
  }
});

test('invalid subjects stop before lookup and absent accounts cannot authenticate', async t => {
  const { request, jwtSecret, users } = await setup(t);
  const lookup = t.mock.method(users, 'findById');
  for (const sub of [undefined, 1, '0', '-1', 'abc', '9223372036854775808', '42']) {
    const token = jwt.sign({ sub }, jwtSecret, { expiresIn: 60 });
    const response = await request('me', undefined, { Cookie: 'sweety_session=' + token });
    assert.equal(response.status, 401);
  }
  assert.deepEqual(lookup.mock.calls.map(call => call.arguments), [['42']]);
});

test('repository failures return sanitized 500s without setting a session', async t => {
  const { request, users } = await setup(t);
  const log = t.mock.method(console, 'error', () => {});
  users.create = users.findByEmail = async () => { throw new Error('private database detail'); };
  for (const path of ['register', 'login']) {
    const result = await request(path, account);
    assert.equal(result.status, 500);
    assert.equal(result.headers.has('set-cookie'), false);
    assert.deepEqual(await result.json(), { error: 'Internal server error' });
  }
  for (const call of log.mock.calls) assert.deepEqual(call.arguments, ['Unhandled request error']);
});

test('writes require approved browser origins but allow clients without browser headers', async t => {
  const { request } = await setup(t);
  const logout = headers => request('logout', undefined, headers);
  assert.equal((await logout({ Origin: 'null' })).status, 403);
  assert.equal((await logout({ Origin: undefined })).status, 204);
  for (const site of ['same-origin', 'same-site', 'cross-site', 'none']) {
    assert.equal((await logout({ Origin: undefined, 'Sec-Fetch-Site': site })).status, 403);
  }
  assert.equal((await logout({ 'Sec-Fetch-Site': 'same-origin' })).status, 204);
});

test('origin protection covers writes and rate limits are independent', async t => {
  const { request } = await setup(t);
  for (const path of ['login', 'register', 'logout']) {
    assert.equal((await request(path, {}, { Origin: 'https://other.example' })).status, 403);
  }
  for (const path of ['register', 'login']) {
    for (let i = 0; i < 10; i++) assert.equal((await request(path, {})).status, 400);
    assert.equal((await request(path, {})).status, 429);
  }
});

test('missing or weak signing secrets fail without disclosing values', () => {
  const valid = randomBytes(32).toString('hex');
  for (const value of [undefined, 'change-me', valid.slice(1), valid + '0', 'z' + valid.slice(1),
    '0'.repeat(64), 'deadbeef'.repeat(8), '0123456789abcdef'.repeat(4), valid.slice(0, 32).repeat(2)]) {
    assert.throws(() => validateJwtSecret(value), {
      message: 'Invalid configuration: JWT_SECRET (generate 32 random bytes as 64 hex characters)',
    });
  }
  assert.equal(validateJwtSecret(valid), valid);
});
