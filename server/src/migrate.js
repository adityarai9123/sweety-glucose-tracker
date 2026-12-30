import { pool } from './config/db.js';
import { MigrationError } from './utils/migrations.js';
import { migrate } from './runMigrations.js';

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
