import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEnv } from '../src/config/env.js';
import { pendingMigrations } from '../src/utils/migrations.js';

const config = { DATABASE_URL: 'postgresql://localhost/example' };

test('direct Neon connections enforce verified TLS without changing local URLs', () => {
  assert.equal(validateEnv(config).databaseUrl, config.DATABASE_URL);
  const direct = 'postgresql://ep-example.us-east-1.aws.neon.tech/example';
  for (const suffix of ['', '?sslmode=require&channel_binding=require', '?sslmode=disable']) {
    const url = new URL(validateEnv({ DATABASE_URL: direct + suffix }).databaseUrl);
    assert.equal(url.searchParams.get('sslmode'), 'verify-full');
  }
  for (const url of [direct.replace('example.', 'example-pooler.'), direct + '?ssl=no-verify']) {
    assert.throws(() => validateEnv({ DATABASE_URL: url }), { message: 'Invalid configuration: DATABASE_URL' });
  }
});

test('configuration defaults and valid overrides', () => {
  assert.equal(validateEnv(config).timezone, 'Asia/Kolkata');
  for (const port of ['1', '65535']) {
    const env = validateEnv({ ...config, PORT: port, CLIENT_ORIGIN: 'https://example.org/' });
    assert.equal(env.port, Number(port));
    assert.equal(env.clientOrigin, 'https://example.org');
  }
});

for (const [key, values] of Object.entries({
  PORT: ['0', '65536', '1.5', '1e3', ''],
  DATABASE_URL: [undefined, 'https://example.org/db', 'postgresql:///db', 'postgres://host', 'private'],
  CLIENT_ORIGIN: ['ftp://example.org', 'https://example.org/path', 'https://user@example.org'],
  NODE_ENV: ['staging', ''],
  TRUST_PROXY_HOPS: ['true', '2', '-1'],
  APP_TIMEZONE: ['Unknown/Zone', '+05:30', ''],
})) {
  test('invalid ' + key + ' reports only the key', () => {
    for (const value of values) {
      assert.throws(() => validateEnv({ ...config, [key]: value }), {
        message: 'Invalid configuration: ' + key,
      });
    }
  });
}

test('migration plan skips applied versions and is repeatable', () => {
  const files = ['001_initial.sql', '002_next.sql'];
  assert.deepEqual(pendingMigrations(files, new Set(['001'])), [
    { version: '002', file: files[1] },
  ]);
  assert.deepEqual(pendingMigrations(files, new Set(['001', '002'])), []);
});

test('migration plan rejects invalid names, duplicates, gaps and inconsistent history', () => {
  const plan = (files, applied = []) => pendingMigrations(files, new Set(applied));
  assert.throws(() => plan(['000_bad.sql']), /Expected/);
  assert.throws(() => plan(['1_bad.sql']), /Expected/);
  assert.throws(() => plan(['001_a.sql', '001_b.sql']), /Duplicate/);
  assert.throws(() => plan(['001_a.sql', '003_c.sql']), /Missing migration version 002/);
  assert.throws(() => plan(['001_a.sql', '002_b.sql'], ['002']), /backfill/);
  assert.throws(() => plan([], ['001']), /missing on disk/);
});
