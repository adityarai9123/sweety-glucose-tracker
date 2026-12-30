import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { migrate } from '../src/runMigrations.js';
import { requireLocalUrl, verifyLocalDatabase } from '../src/config/localDatabase.js';
import { seedDemo } from '../src/seed.js';
import { startApi } from '../support/http.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

function testPool() {
  const connectionString = requireLocalUrl(process.env.TEST_DATABASE_URL, 'sweety_test');
  return new pg.Pool({
    connectionString, connectionTimeoutMillis: 5000,
    onConnect: client => verifyLocalDatabase(client, 'sweety_test'),
  });
}

test('isolated PostgreSQL reading and account contracts', async t => {
  const db = testPool();
  const ids = [];
  const accounts = [1, 2].map(() => ({
    name: 'Integration fixture', email: randomUUID() + '@example.invalid',
    password: randomBytes(24).toString('hex'),
  }));
  t.after(async () => {
    try {
      // A registration can commit even if the HTTP response never arrives.
      const { rows } = await db.query('SELECT id FROM users WHERE email = ANY($1::text[])',
        [accounts.map(account => account.email)]);
      for (const { id } of rows) {
        await db.query('DELETE FROM glucose_readings WHERE user_id = $1', [id]);
        await db.query('DELETE FROM users WHERE id = $1', [id]);
      }
    } finally {
      await db.end();
    }
  });

  const client = await db.connect();
  try {
    await verifyLocalDatabase(client, 'sweety_test');
    await migrate(client);
  } finally {
    client.release();
  }
  const { request } = await startApi(t, db);
  await t.test('demo seed covers leap February and March to date without overwriting edits', async () => {
    const temp = await db.connect();
    try {
      await temp.query('CREATE TEMP TABLE users (LIKE public.users INCLUDING ALL)');
      await temp.query('CREATE TEMP TABLE glucose_readings (LIKE public.glucose_readings INCLUDING ALL)');
      assert.equal(await seedDemo(temp, '2024-03-02'), 31 * 4);
      await temp.query('UPDATE pg_temp.glucose_readings SET glucose_value = 200');
      assert.equal(await seedDemo(temp, '2024-03-02'), 0);
      const { rows } = await temp.query(`
        SELECT min(reading_date)::text AS first, max(reading_date)::text AS last,
               count(*)::int AS total, min(glucose_value) AS minimum
        FROM pg_temp.glucose_readings`);
      assert.deepEqual(rows[0], { first: '2024-02-01', last: '2024-03-02', total: 124, minimum: 200 });
      assert.equal(await seedDemo(temp, '2025-01-01'), 32 * 4);
      const year = await temp.query(`
        SELECT count(*)::int AS total FROM pg_temp.glucose_readings
        WHERE reading_date BETWEEN DATE '2024-12-01' AND DATE '2025-01-01'`);
      assert.equal(year.rows[0].total, 128);
    } finally {
      temp.release(true); // Drop the temporary tables with their dedicated connection.
    }
  });
  async function register(account) {
    const response = await request('POST', '/auth/register', account);
    if (response.status === 201) ids.push(response.data.user.id);
    return response.status;
  }

  await t.test('concurrent registration', async () => {
    const statuses = await Promise.all([register(accounts[0]), register(accounts[0])]);
    assert.deepEqual(statuses.sort(), [201, 409]);
    assert.equal(await register(accounts[1]), 201);
  });
  assert.equal(ids.length, 2);

  await t.test('negative email, foreign key, glucose and slot checks always roll back', async () => {
    const probe = await db.connect();
    async function expectViolation(sql, values, code) {
      await probe.query('SAVEPOINT negative_case');
      try {
        await assert.rejects(probe.query(sql, values), { code });
      } finally {
        await probe.query('ROLLBACK TO SAVEPOINT negative_case');
        await probe.query('RELEASE SAVEPOINT negative_case');
      }
    }
    try {
      await probe.query('BEGIN');
      await expectViolation(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)',
        ['Duplicate fixture', accounts[0].email, 'unused'], '23505',
      );
      const insert = `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_value)
                      VALUES ($1, $2, $3, $4)`;
      await expectViolation(insert, ['-1', '2020-01-01', 'after_lunch', 100], '23503');
      for (const value of [39, 601]) {
        await expectViolation(insert, [ids[0], '2020-01-01', 'after_lunch', value], '23514');
      }
      await expectViolation(insert, [ids[0], '2020-01-01', 'unknown', 100], '23514');
    } finally {
      try {
        await probe.query('ROLLBACK');
      } finally {
        probe.release(true);
      }
    }
  });

  async function login(account) {
    const result = await request('POST', '/auth/login', account);
    assert.equal(result.status, 200);
    assert.ok(result.cookie);
    return {
      readings: (method, suffix = '', body) => request(method, '/readings' + suffix, body, result.cookie),
      async report(type, date) {
        const response = await request('GET', '/reports/' + type + '?date=' + date, undefined, result.cookie);
        assert.equal(response.status, 200);
        assert.equal(response.cacheControl, 'no-store');
        return response.data.report;
      },
    };
  }
  const { readings: owner, report } = await login(accounts[0]);
  const { readings: other, report: otherReport } = await login(accounts[1]);
  const input = { date: '2020-02-29', timeSlot: 'after_lunch', glucoseValue: 40 };
  const attempts = await Promise.all([owner('POST', '', input), owner('POST', '', input)]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [201, 409]);
  const { id } = attempts.find(r => r.status === 201).data.reading;
  const path = '/' + id;

  await t.test('authenticated reads and user isolation', async () => {
    assert.deepEqual((await owner('GET', path)).data, { reading: { id, ...input } });
    assert.deepEqual((await other('GET')).data, { readings: [] });
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      assert.equal((await other(method, path, method === 'PATCH' ? { glucoseValue: 90 } : undefined)).status, 404);
    }
    assert.equal((await other('POST', '', input)).status, 201);
  });

  await t.test('concurrent partial edits preserve distinct fields', async () => {
    const timestamp = async () => (await db.query(
      'SELECT updated_at FROM glucose_readings WHERE user_id = $1 AND id = $2', [ids[0], id],
    )).rows[0].updated_at;
    const before = await timestamp();
    const updates = await Promise.all([
      owner('PATCH', path, { glucoseValue: 600 }),
      owner('PATCH', path, { date: '2020-03-01' }),
    ]);
    assert.deepEqual(updates.map(r => r.status), [200, 200]);
    assert.ok(await timestamp() > before);
    assert.deepEqual((await owner('GET', path)).data.reading,
      { id, ...input, date: '2020-03-01', glucoseValue: 600 });
  });

  await t.test('two moves to a free slot on a partially filled date have one winner', async () => {
    const source = '2020-01-10';
    const paths = [];
    for (const timeSlot of ['after_breakfast', 'after_dinner']) {
      const created = await owner('POST', '', { ...input, date: source, timeSlot });
      assert.equal(created.status, 201);
      paths.push('/' + created.data.reading.id);
    }
    const target = { date: '2020-03-01', timeSlot: 'morning_fasting' };
    const results = await Promise.all(paths.map(p => owner('PATCH', p, target)));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    assert.equal(results.find(r => r.status === 409).data.error,
      'You already have a Morning (fasting) reading for this date.');
    assert.equal((await owner('GET', '?date=' + source)).data.readings.length, 1);
    assert.equal((await owner('GET', '?date=' + target.date)).data.readings.length, 2);
    for (const p of paths) assert.equal((await owner('DELETE', p)).status, 204);
  });

  await t.test('full days, ordered filtering, edit conflicts and deletion', async () => {
    const slots = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
    for (const timeSlot of [...slots].reverse()) {
      assert.equal((await owner('POST', '', { ...input, timeSlot })).status, 201);
    }
    const day = (await owner('GET', '?date=' + input.date)).data.readings;
    assert.deepEqual(day.map(row => row.timeSlot), slots);
    assert.equal((await owner('GET')).data.readings[0].id, id);
    assert.equal((await owner('PATCH', '/' + day[0].id, { glucoseValue: 100 })).status, 200);
    const duplicate = await owner('PATCH', '/' + day[0].id, { timeSlot: 'after_lunch' });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.data.error, 'You already have an After lunch reading for this date.');
    const full = await owner('PATCH', path, { date: input.date });
    assert.equal(full.status, 409);
    assert.equal(full.data.error, 'You can add only 4 readings per day.');
    assert.equal((await owner('DELETE', path)).status, 204);
    assert.equal((await owner('GET', path)).status, 404);
    assert.equal((await other('GET')).data.readings.length, 1);
  });

  await t.test('daily snapshots reflect CRUD, preserve slot order and isolate users', async () => {
    const date = '2024-02-15';
    const empty = {
      type: 'daily', selectedDate: date, startDate: date, endDate: date,
      highest: null, lowest: null, average: null, count: 0, readings: [],
    };
    assert.deepEqual(await report('daily', date), empty);
    assert.equal((await other('POST', '', { ...input, date })).status, 201);
    assert.deepEqual(await report('daily', date), empty);
    const readings = [];
    for (const [timeSlot, glucoseValue] of [
      ['after_dinner', 180], ['after_lunch', 138], ['after_breakfast', 128], ['morning_fasting', 95],
    ]) {
      const result = await owner('POST', '', { date, timeSlot, glucoseValue });
      assert.equal(result.status, 201);
      readings.unshift(result.data.reading);
    }
    assert.deepEqual(await report('daily', date), {
      ...empty, highest: 180, lowest: 95, average: 135.3, count: 4, readings,
    });
    assert.equal((await otherReport('daily', date)).count, 1);
    const path = '/' + readings[3].id;
    assert.equal((await owner('PATCH', path, { glucoseValue: 199 })).status, 200);
    const edited = await report('daily', date);
    assert.equal(edited.highest, 199);
    assert.equal(edited.average, 140);
    assert.equal(edited.readings[3].glucoseValue, 199);
    assert.equal((await owner('DELETE', path)).status, 204);
    assert.deepEqual(await report('daily', date), {
      ...empty, highest: 138, lowest: 95, average: 120.3, count: 3, readings: readings.slice(0, 3),
    });
  });

  await t.test('MTD stops at the selection and monthly includes leap day with both boundaries', async () => {
    const points = [
      ['2016-02-01', 90], ['2016-02-15', 111], ['2016-02-16', 160], ['2016-02-29', 180],
    ].map(([date, value]) => ({ date, average: value, lowest: value, highest: value, count: 1 }));
    for (const [date, glucoseValue] of [
      ['2016-01-31', 500], ['2016-02-01', 90], ['2016-02-15', 111],
      ['2016-02-16', 160], ['2016-02-29', 180], ['2016-03-01', 600],
    ]) {
      assert.equal((await owner('POST', '', { ...input, date, glucoseValue })).status, 201);
    }
    assert.equal((await other('POST', '', { ...input, date: '2016-02-01' })).status, 201);
    assert.deepEqual(await report('mtd', '2016-02-15'), {
      type: 'mtd', selectedDate: '2016-02-15', startDate: '2016-02-01', endDate: '2016-02-15',
      highest: 111, lowest: 90, average: 100.5, count: 2,
      trend: points.slice(0, 2),
    });
    assert.deepEqual(await report('monthly', '2016-03-22'), {
      type: 'monthly', selectedDate: '2016-03-22', startDate: '2016-02-01', endDate: '2016-02-29',
      highest: 180, lowest: 90, average: 135.3, count: 4,
      trend: points,
    });
    assert.equal((await otherReport('monthly', '2016-03-01')).count, 1);
    for (const type of ['mtd', 'monthly']) {
      const result = await report(type, '2015-05-10');
      assert.equal(result.count, 0);
      assert.equal(result.average, null);
      assert.equal(result.highest, null);
      assert.equal(result.lowest, null);
      assert.equal('readings' in result, false);
      assert.deepEqual(result.trend, []);
    }
  });

  await t.test('January reports cover December and weight each individual reading', async () => {
    for (const [date, timeSlot, glucoseValue] of [
      ['2022-11-30', 'after_lunch', 600], ['2022-12-31', 'after_lunch', 180],
      ['2022-12-01', 'morning_fasting', 80], ['2022-12-01', 'after_breakfast', 100],
      ['2022-12-01', 'after_lunch', 101], ['2023-01-01', 'after_lunch', 40],
    ]) {
      assert.equal((await owner('POST', '', { date, timeSlot, glucoseValue })).status, 201);
    }
    assert.equal((await other('POST', '', { ...input, date: '2022-12-20' })).status, 201);
    const december = await report('monthly', '2023-01-10');
    assert.deepEqual(december, {
      type: 'monthly', selectedDate: '2023-01-10', startDate: '2022-12-01', endDate: '2022-12-31',
      highest: 180, lowest: 80, average: 115.3, count: 4,
      trend: [
        { date: '2022-12-01', highest: 101, lowest: 80, average: 93.7, count: 3 },
        { date: '2022-12-31', highest: 180, lowest: 180, average: 180, count: 1 },
      ],
    });
    assert.deepEqual((await report('mtd', '2022-12-31')).trend, december.trend);
  });

  await t.test('pagination matches full history order, filtering, totals and account boundaries', async () => {
    const full = (await owner('GET')).data;
    assert.equal('pagination' in full, false);
    const total = full.readings.length;
    const first = (await owner('GET', '?page=1')).data;
    assert.deepEqual(first.pagination, { page: 1, limit: 20, total, totalPages: Math.ceil(total / 20) });
    assert.deepEqual(first.readings, full.readings.slice(0, 20));
    const next = (await owner('GET', '?limit=3&page=2')).data;
    assert.deepEqual(next.readings, full.readings.slice(3, 6));
    const filtered = (await owner('GET', '?date=2022-12-01&limit=2')).data;
    assert.deepEqual(filtered.pagination, { page: 1, limit: 2, total: 3, totalPages: 2 });
    assert.deepEqual(filtered.readings.map(r => r.timeSlot), ['morning_fasting', 'after_breakfast']);
    const last = (await owner('GET', '?date=2022-12-01&limit=2&page=2')).data;
    assert.deepEqual(last.readings.map(r => r.timeSlot), ['after_lunch']);
    const beyond = (await owner('GET', '?date=2022-12-01&limit=2&page=3')).data;
    assert.deepEqual(beyond.readings, []);
    assert.equal(beyond.pagination.total, 3);
    const isolated = (await other('GET', '?date=2022-12-01&page=1')).data;
    assert.deepEqual(isolated, { readings: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    assert.equal((await other('GET', '?limit=100')).data.pagination.total, (await other('GET')).data.readings.length);
  });
});
