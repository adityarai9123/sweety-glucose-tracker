import { createApp } from './app.js';
import { env, pool } from './config/db.js';
import { validateJwtSecret } from './config/env.js';

let server;
let closing = false;

async function shutdown() {
  if (closing) return;
  closing = true;
  const deadline = setTimeout(() => {
    console.error('Shutdown exceeded 10 seconds.');
    process.exit(1);
  }, 10_000);

  if (server?.listening) {
    try {
      await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    } catch {
      console.error('HTTP shutdown failed.');
      process.exitCode = 1;
    }
  }

  try {
    await pool.end();
  } catch {
    console.error('Database pool shutdown failed.');
    process.exitCode = 1;
  } finally {
    deadline.unref();
  }
}

function startupFailed(error) {
  console.error(error.code === 'EADDRINUSE'
    ? 'API startup failed: port already in use.'
    : 'API startup failed.');
  process.exitCode = 1;
  void shutdown();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

try {
  const jwtSecret = validateJwtSecret(process.env.JWT_SECRET);
  server = createApp(pool, { ...env, jwtSecret }).listen(env.port, '0.0.0.0', error => {
    if (error) return startupFailed(error);
    if (!closing) console.log('Sweety API listening on port', env.port);
  });
} catch (error) {
  if (error.message.startsWith('Invalid configuration: JWT_SECRET')) console.error(error.message);
  startupFailed(error);
}
