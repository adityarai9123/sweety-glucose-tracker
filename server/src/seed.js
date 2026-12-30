import bcrypt from 'bcrypt';
import { slots, todayIn } from './utils/readings.js';
import { requireLocalUrl, verifyLocalDatabase } from './config/localDatabase.js';

const name = 'Sweety Demo (Fictional)';
const email = 'sweety-demo@example.invalid';
const password = 'Fictional-Sweety-2026!'; // Public local demo only.

export async function seedDemo(client, today) {
  const hash = await bcrypt.hash(password, 12);
  await client.query('BEGIN');
  try {
    await client.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING`, [name, email, hash],
    );
    const { rows: [demo] } = await client.query(
      'SELECT id, name, password_hash FROM users WHERE email = $1 FOR UPDATE', [email],
    );
    if (demo.name !== name || !await bcrypt.compare(password, demo.password_hash)) {
      throw new Error('Demo account collision');
    }

    // Generate integer offsets from the local calendar date, independent of DB timezone.
    const result = await client.query(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_value)
       SELECT $1, $2::date - offset_day, slot, baseline + (offset_day * 7 + baseline) % 29
       FROM generate_series(0, $2::date -
         (date_trunc('month', $2::date::timestamp) - interval '1 month')::date) AS days(offset_day)
       CROSS JOIN unnest($3::text[], $4::int[]) AS meals(slot, baseline)
       ON CONFLICT (user_id, reading_date, time_slot) DO NOTHING`,
      [demo.id, today, slots, [81, 113, 121, 108]],
    );
    await client.query('COMMIT');
    return result.rowCount;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function runLocalSeed(pool, source, timezone) {
  // Check the explicit dotenv/process value, never the API's development default.
  if (source.NODE_ENV !== 'development') {
    throw new Error('Explicit NODE_ENV=development required');
  }
  requireLocalUrl(source.DATABASE_URL, 'sweety');
  const client = await pool.connect();
  try {
    await verifyLocalDatabase(client, 'sweety');
    return await seedDemo(client, todayIn(timezone));
  } finally {
    client.release();
  }
}

if (import.meta.main) {
  const { env, pool } = await import('./config/db.js');
  try {
    const count = await runLocalSeed(pool, process.env, env.timezone);
    console.log('Demo readings added:', count);
  } catch {
    console.error('Seed failed. Check explicit NODE_ENV=development, local sweety target, migrations and demo ownership.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
