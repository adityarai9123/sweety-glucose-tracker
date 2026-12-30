import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { startApi } from '../support/http.js';
import { reportRange } from '../src/utils/reportRange.js';

const types = ['daily', 'mtd', 'monthly'];

async function setup(t, query) {
  const { request, env } = await startApi(t, { query });
  return async (type, suffix, user = '7') => {
    const cookie = user && 'sweety_session=' + jwt.sign({ sub: user }, env.jwtSecret, { expiresIn: 60 });
    const result = await request('GET', '/reports/' + type + suffix, undefined, cookie);
    assert.equal(result.cacheControl, 'no-store');
    return result;
  };
}

test('daily and MTD stay inclusive on first, middle and last days', () => {
  for (const date of ['2024-02-01', '2024-02-15', '2024-02-29']) {
    assert.deepEqual(reportRange('daily', date), { startDate: date, endDate: date });
    assert.deepEqual(reportRange('mtd', date), { startDate: '2024-02-01', endDate: date });
  }
});

test('monthly handles year rollover, Gregorian leap rules and all month lengths', () => {
  for (const [date, endDate] of [
    ['2024-01-01', '2023-12-31'], ['2024-03-31', '2024-02-29'],
    ['2023-03-15', '2023-02-28'], ['1900-03-01', '1900-02-28'],
    ['2000-03-01', '2000-02-29'], ['2024-10-15', '2024-09-30'],
    ['2024-09-30', '2024-08-31'], ['0100-01-31', '0099-12-31'],
  ]) {
    assert.deepEqual(reportRange('monthly', date), { startDate: endDate.slice(0, 8) + '01', endDate });
  }
});

test('every report requires a session and exactly one valid nonfuture date', async t => {
  const query = t.mock.fn();
  const get = await setup(t, query);
  for (const type of types) {
    assert.equal((await get(type, '?date=2024-01-01', null)).status, 401);
    for (const suffix of ['', '?date=', '?date=0000-01-01', '?date=2024-2-01',
      '?date=2023-02-29', '?date=2024-04-31', '?date=2024-01-01&userId=8',
      '?date=2024-01-01&date=2024-01-02', '?date=2024-01-01T00:00:00Z']) {
      assert.equal((await get(type, suffix)).status, 400);
    }
    const future = await get(type, '?date=9999-01-01');
    assert.equal(future.status, 400);
    assert.deepEqual(future.data, { error: 'Date cannot be in the future.' });
  }
  assert.equal((await get('monthly', '?date=0001-01-01')).status, 400);
  assert.equal(query.mock.callCount(), 0);
});

test('daily uses one query for the signed-in user and returns ordered reading details', async t => {
  const date = '2024-05-01';
  const readings = [
    { id: '9007199254740993', date, timeSlot: 'morning_fasting', glucoseValue: 95 },
    { id: '2', date, timeSlot: 'after_dinner', glucoseValue: 180 },
  ];
  const row = { highest: 180, lowest: 95, count: 2, average: 137.5, readings };
  const query = t.mock.fn(async () => ({ rows: [row] }));
  const get = await setup(t, query);
  const result = await get('daily', '?date=' + date, '23');
  assert.equal(result.status, 200);
  assert.deepEqual(result.data, {
    report: { type: 'daily', selectedDate: date, startDate: date, endDate: date, ...row },
  });
  assert.equal(query.mock.callCount(), 1);
  assert.deepEqual(query.mock.calls[0].arguments[1], ['23', date, date,
    ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner']]);
});

test('empty summaries retain null statistics and bind the correct user and range', async t => {
  const empty = { highest: null, lowest: null, count: 0, average: null, trend: [] };
  const query = t.mock.fn(async () => ({ rows: [empty] }));
  const get = await setup(t, query);
  for (const [type, user, startDate, endDate] of [
    ['monthly', '7', '2023-12-01', '2023-12-31'], ['mtd', '8', '2024-01-01', '2024-01-15'],
  ]) {
    const result = await get(type, '?date=2024-01-15', user);
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.report, { type, selectedDate: '2024-01-15', startDate, endDate, ...empty });
    assert.deepEqual(query.mock.calls.at(-1).arguments[1], [user, startDate, endDate]);
  }
});

test('report query errors are sanitized in responses and logs', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const get = await setup(t, async () => { throw new Error('private query detail'); });
  for (const type of types) {
    const result = await get(type, '?date=2024-01-01');
    assert.equal(result.status, 500);
    assert.deepEqual(result.data, { error: 'Internal server error' });
  }
  for (const call of log.mock.calls) assert.deepEqual(call.arguments, ['Unhandled request error']);
});
