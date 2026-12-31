import pg from 'pg';
import { loadEnv } from './env.js';

export const env = loadEnv();

export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  enableChannelBinding: env.nodeEnv === 'production',
  connectionTimeoutMillis: env.nodeEnv === 'production' ? 10000 : 3000,
});

pool.on('error', () => console.error('Idle database connection failed.'));
