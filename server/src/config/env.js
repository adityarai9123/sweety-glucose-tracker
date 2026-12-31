import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

function parseUrl(value) {
  return URL.canParse(value) ? new URL(value) : null;
}

export function validateEnv(source) {
  const {
    PORT = '3000', DATABASE_URL, CLIENT_ORIGIN = 'http://localhost:5173',
    NODE_ENV = 'development', APP_TIMEZONE = 'Asia/Kolkata',
    TRUST_PROXY_HOPS = '0',
  } = source;
  const invalid = [];
  if (!['0', '1'].includes(TRUST_PROXY_HOPS)) invalid.push('TRUST_PROXY_HOPS');
  const port = Number(PORT);
  if (!/^\d+$/.test(PORT) || port < 1 || port > 65535) invalid.push('PORT');

  const db = parseUrl(DATABASE_URL);
  if (!db || !['postgres:', 'postgresql:'].includes(db.protocol) ||
      !db.hostname || db.pathname.length < 2 || db.port === '0' ||
      /[\s#]|%(?![\da-f]{2})/i.test(DATABASE_URL)) {
    invalid.push('DATABASE_URL');
  }

  // Use one direct Neon endpoint for the application pool and migration session.
  const hostname = db?.hostname.toLowerCase().replace(/\.$/, '');
  const neon = hostname?.endsWith('.neon.tech');
  if (neon) {
    const options = db.searchParams;
    if (hostname.split('.')[0].endsWith('-pooler') ||
        [...options.keys()].some(key => !['sslmode', 'channel_binding'].includes(key))) {
      invalid.push('DATABASE_URL');
    }
    options.set('sslmode', 'verify-full');
  }

  const origin = parseUrl(CLIENT_ORIGIN);
  if (!origin || !/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(CLIENT_ORIGIN)) {
    invalid.push('CLIENT_ORIGIN');
  }
  if (!['development', 'production', 'test'].includes(NODE_ENV)) invalid.push('NODE_ENV');

  try {
    // Intl also accepts numeric offsets, which are not named IANA zones.
    if (/^[+-]/.test(APP_TIMEZONE)) throw new RangeError();
    new Intl.DateTimeFormat('en', { timeZone: APP_TIMEZONE });
  } catch {
    invalid.push('APP_TIMEZONE');
  }

  if (invalid.length) throw new Error('Invalid configuration: ' + invalid.join(', '));
  return {
    port, databaseUrl: neon ? db.href : DATABASE_URL, clientOrigin: origin.origin,
    trustProxyHops: Number(TRUST_PROXY_HOPS),
    nodeEnv: NODE_ENV, timezone: APP_TIMEZONE,
  };
}

export function validateJwtSecret(secret) {
  if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/i.test(secret) || /^(.+)\1+$/i.test(secret)) {
    throw new Error('Invalid configuration: JWT_SECRET (generate 32 random bytes as 64 hex characters)');
  }
  return secret;
}

export function loadEnv() {
  dotenv.config({
    path: fileURLToPath(new URL('../../../.env', import.meta.url)),
    quiet: true,
  });
  return validateEnv(process.env);
}
