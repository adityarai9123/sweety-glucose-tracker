import test from 'node:test';
import assert from 'node:assert/strict';
import { requireLocalUrl } from '../src/config/localDatabase.js';
import { runLocalSeed } from '../src/seed.js';

const application = 'postgresql://localhost:5432/sweety';
const isolated = application + '_test';

test('missing or incorrect TEST_DATABASE_URL fails before connecting', () => {
  for (const url of [undefined, '', application, 'postgresql://remote.example/sweety_test',
    isolated + '?database=sweety', isolated + '?host=remote.example']) {
    assert.throws(() => requireLocalUrl(url, 'sweety_test'), /direct local connection/);
  }
  assert.equal(requireLocalUrl(isolated, 'sweety_test'), isolated);
});

test('seed refuses implicit development or a wrong target before connecting', async t => {
  const pool = { connect: t.mock.fn() };
  for (const NODE_ENV of [undefined, '', 'production', 'test']) {
    await assert.rejects(runLocalSeed(pool, { NODE_ENV, DATABASE_URL: application }), /Explicit NODE_ENV/);
  }
  for (const DATABASE_URL of [isolated, 'postgresql://remote.example/sweety', application + '?host=other']) {
    await assert.rejects(runLocalSeed(pool, { NODE_ENV: 'development', DATABASE_URL }), /direct local/);
  }
  assert.equal(pool.connect.mock.callCount(), 0);
});

test('seed checks live database name and address before any mutation', async t => {
  for (const row of [{ name: 'sweety_test', address: '127.0.0.1' }, { name: 'sweety', address: '192.0.2.1' }]) {
    const client = { query: t.mock.fn(async () => ({ rows: [row] })), release: t.mock.fn() };
    const pool = { connect: async () => client };
    await assert.rejects(runLocalSeed(pool, { NODE_ENV: 'development', DATABASE_URL: application }),
      /Unexpected database/);
    assert.equal(client.query.mock.callCount(), 1);
    assert.match(client.query.mock.calls[0].arguments[0], /^SELECT current_database/);
    assert.equal(client.release.mock.callCount(), 1);
  }
});
