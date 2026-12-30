import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { startApi } from '../support/http.js';
import { slots, todayIn } from '../src/utils/readings.js';

const sample = { date: '2024-02-29', timeSlot: 'after_lunch', glucoseValue: 105 };

function memoryReadings() {
  const rows = new Map();
  let next = 1;
  function list(user, date) {
    return [...rows.values()].filter(row => row.user === user && (!date || row.date === date))
      .sort((a, b) => b.date.localeCompare(a.date) || slots.indexOf(a.timeSlot) - slots.indexOf(b.timeSlot))
      .map(({ user, ...reading }) => reading);
  }
  function find(user, id) {
    return list(user).find(row => row.id === id);
  }
  function save(user, id, data) {
    if (list(user, data.date).some(row => row.id !== id && row.timeSlot === data.timeSlot)) return null;
    rows.set(id, { user, id, ...data });
    return find(user, id);
  }
  return {
    list, find,
    create: (user, data) => save(user, String(next++), data),
    update(user, id, changes) {
      const current = find(user, id);
      return current && save(user, id, { ...current, ...changes });
    },
    remove: (user, id) => Boolean(find(user, id)) && rows.delete(id),
  };
}

async function setup(t) {
  const { request, env } = await startApi(t, null, memoryReadings());
  return (method, suffix = '', body, user = '1', origin) => {
    const cookie = user && 'sweety_session=' + jwt.sign({ sub: user }, env.jwtSecret, { expiresIn: 60 });
    return request(method, '/readings' + suffix, body, cookie, origin);
  };
}

test('expected identity only rejects mismatches and never authorizes a request', async t => {
  const { request, env } = await startApi(t, null, memoryReadings());
  const cookie = 'sweety_session=' + jwt.sign({ sub: '2' }, env.jwtSecret, { expiresIn: 60 });
  const send = (method, path, expected, session = cookie) =>
    request(method, path, method === 'POST' && path === '/readings' ? sample : undefined,
      session, env.clientOrigin, { 'X-Expected-User-Id': expected });
  assert.equal((await send('GET', '/readings', '2', null)).status, 401);
  for (const [method, path] of [['GET', '/readings'], ['POST', '/readings'],
    ['DELETE', '/readings/1'], ['GET', '/calendar'], ['GET', '/reports/daily'], ['POST', '/auth/logout']]) {
    const result = await send(method, path, '1');
    assert.equal(result.status, 412);
    assert.equal(result.cookie, undefined);
  }
  assert.deepEqual((await send('GET', '/readings', '2')).data.readings, []);
  assert.equal((await send('POST', '/readings', '2')).status, 201);
});

test('calendar day follows the configured timezone at a year boundary', () => {
  const now = new Date('2024-12-31T18:30:00Z');
  assert.equal(todayIn('Asia/Kolkata', new Date(now.getTime() - 1)), '2024-12-31');
  assert.equal(todayIn('Asia/Kolkata', now), '2025-01-01');
  assert.equal(todayIn('America/New_York', now), '2024-12-31');
});

test('all reading routes require authentication and writes check origin', async t => {
  const api = await setup(t);
  for (const [method, path] of [['POST', ''], ['GET', ''], ['GET', '/1'], ['PATCH', '/1'], ['DELETE', '/1']]) {
    assert.equal((await api(method, path, undefined, null)).status, 401);
  }
  assert.equal((await api('POST', '', sample, '1', 'https://other.example')).status, 403);
});

test('glucose is required, numeric and an integer in the inclusive range', async t => {
  const api = await setup(t);
  for (const glucoseValue of [undefined, null, 39, 601]) {
    const result = await api('POST', '', { ...sample, glucoseValue });
    assert.equal(result.status, 400);
    assert.equal(result.data.error, glucoseValue == null ? 'Please enter a glucose value.'
      : 'Value must be between 40 and 600 mg/dl.');
  }
  for (const glucoseValue of [40, 600]) {
    const timeSlot = glucoseValue === 40 ? 'after_lunch' : 'after_dinner';
    assert.equal((await api('POST', '', { ...sample, glucoseValue, timeSlot })).status, 201);
  }
});

test('POST and PATCH distinguish blank, out-of-range and fractional glucose values', async t => {
  const api = await setup(t);
  const created = await api('POST', '', sample);
  const path = '/' + created.data.reading.id;
  const required = 'Please enter a glucose value.';
  const range = 'Value must be between 40 and 600 mg/dl.';
  const whole = 'Value must be a whole number.';
  const invalid = 'Please enter a valid glucose value.';
  for (const [glucoseValue, expected] of [
    [null, required], ['', required], ['  \t\n ', required], ['105', invalid],
    ['abc', invalid], ['95mg', invalid], [true, invalid], [{}, invalid],
    [39.5, range], [600.1, range], [40.1, whole], [95.5, whole], [599.9, whole],
  ]) {
    for (const result of [
      await api('POST', '', { ...sample, glucoseValue }),
      await api('PATCH', path, { glucoseValue }),
    ]) {
      assert.equal(result.status, 400);
      assert.equal(result.data.error, expected);
    }
  }
  assert.deepEqual((await api('GET', path)).data, created.data);
});

test('strict dates, slots, bigint IDs, ownership fields and query validation', async t => {
  const api = await setup(t);
  for (const date of [undefined, '0000-01-01', '2024-2-09', '2023-02-29', '1900-02-29', '2024-04-31', '2024-01-01T00:00Z']) {
    assert.equal((await api('POST', '', { ...sample, date })).status, 400);
  }
  for (const input of [{ timeSlot: 'snack' }, { timeSlot: undefined }, { userId: '2' }]) {
    assert.equal((await api('POST', '', { ...sample, ...input })).status, 400);
  }
  for (const suffix of ['/0', '/-4', '/1.2', '/9223372036854775808', '/abc', '?userId=2',
    '?date=2024-02-30', '?date=2024-01-01&date=2024-01-02']) {
    assert.equal((await api('GET', suffix)).status, 400);
  }
  assert.equal((await api('GET', '/9223372036854775807')).status, 404);
  for (const response of [
    await api('GET', '?date=9999-12-31'), await api('POST', '', { ...sample, date: '9999-12-31' }),
    await api('PATCH', '/1', { date: '9999-12-31' }),
  ]) {
    assert.equal(response.status, 400);
    assert.equal(response.data.error, 'Date cannot be in the future.');
  }
});

test('history rejects invalid and repeated pagination parameters before querying', async t => {
  const api = await setup(t);
  for (const key of ['page', 'limit']) {
    for (const value of ['', '0', '-1', '01', '2.5', '1e2', 'abc', '9007199254740993', '1&' + key + '=2']) {
      assert.equal((await api('GET', '?' + key + '=' + value)).status, 400);
    }
  }
  assert.equal((await api('GET', '?page=1000001')).status, 400);
  assert.equal((await api('GET', '?limit=101')).status, 400);
});

test('CRUD preserves partial fields and isolates users', async t => {
  const api = await setup(t);
  const created = await api('POST', '', sample);
  assert.equal(created.status, 201);
  const path = '/' + created.data.reading.id;
  assert.deepEqual((await api('GET', path)).data, created.data);
  for (const changes of [{}, { userId: '2' }, { glucoseValue: 3.5 }, { timeSlot: 'snack' }, { date: null }]) {
    assert.equal((await api('PATCH', path, changes)).status, 400);
  }
  for (const method of ['GET', 'PATCH', 'DELETE']) {
    assert.equal((await api(method, path, method === 'PATCH' ? sample : undefined, '2')).status, 404);
  }
  assert.deepEqual((await api('GET', '', undefined, '2')).data, { readings: [] });
  assert.equal((await api('POST', '', sample, '2')).status, 201);
  const edited = await api('PATCH', path, { glucoseValue: 123 });
  assert.equal(edited.status, 200);
  assert.deepEqual(edited.data.reading, { ...created.data.reading, glucoseValue: 123 });
  assert.equal((await api('DELETE', path)).status, 204);
  assert.equal((await api('GET', path)).status, 404);
});

test('duplicate messages, chronological filters, full days and moving readings', async t => {
  const api = await setup(t);
  const lunch = (await api('POST', '', sample)).data.reading;
  const duplicate = await api('POST', '', sample);
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.error, 'You already have an After lunch reading for this date.');
  for (const timeSlot of ['after_dinner', 'after_breakfast', 'morning_fasting']) {
    assert.equal((await api('POST', '', { ...sample, timeSlot })).status, 201);
  }
  const next = (await api('POST', '', { ...sample, date: '2024-03-01' })).data.reading;
  const day = (await api('GET', '?date=' + sample.date)).data.readings;
  assert.deepEqual(day.map(row => row.timeSlot), slots);
  assert.equal((await api('GET')).data.readings[0].id, next.id);
  for (const response of [await api('POST', '', sample), await api('PATCH', '/' + next.id, { date: sample.date })]) {
    assert.equal(response.status, 409);
    assert.equal(response.data.error, 'You can add only 4 readings per day.');
  }
  assert.equal((await api('PATCH', '/' + lunch.id, { glucoseValue: 151 })).status, 200);
  const conflict = await api('PATCH', '/' + lunch.id, { timeSlot: 'morning_fasting' });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.data.error, 'You already have a Morning (fasting) reading for this date.');
});
