import { readdir, readFile } from 'node:fs/promises';
import { pool } from './config/db.js';
import { MigrationError, pendingMigrations } from './utils/migrations.js';

const directory = new URL('../../database/migrations/', import.meta.url);

async function migrate(client) {
  const files = (await readdir(directory)).filter(file => /\.sql$/i.test(file)).sort();

  await client.query('BEGIN');
  try {
    // Serialize concurrent runners until this transaction ends.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('sweety:migrations'))");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const { rows } = await client.query('SELECT version FROM schema_migrations');
    const applied = new Set(rows.map(row => row.version));

    for (const { version, file } of pendingMigrations(files, applied)) {
      console.log('Applying', file);
      await client.query(await readFile(new URL(file, directory), 'utf8'));
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

try {
  const client = await pool.connect();
  try {
    await migrate(client);
    console.log('Database schema is up to date.');
  } finally {
    client.release();
  }
} catch (error) {
  const reason = error instanceof MigrationError ? error.message
    : 'Check database connectivity, permissions and migration SQL.';
  console.error('Migration failed.', reason);
  process.exitCode = 1;
} finally {
  await pool.end();
}
