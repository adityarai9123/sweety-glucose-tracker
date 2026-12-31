import express from 'express';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.js';
import { readingRouter } from './routes/readings.js';
import { reportRouter } from './routes/reports.js';
import { reportRepository } from './repositories/reports.js';
import { readingRepository } from './repositories/readings.js';
import { userRepository } from './repositories/users.js';
import { checkOrigin, session } from './middleware/auth.js';
import { todayIn } from './utils/readings.js';
import { healthRouter } from './routes/health.js';
import { handleError, notFound } from './middleware/errors.js';

const clientBuild = fileURLToPath(new URL('../../client/dist/', import.meta.url));

export function createApp(db, env, users = userRepository(db), readings = readingRepository(db), dist = clientBuild) {
  const app = express();
  app.set('env', env.nodeEnv);
  if (env.nodeEnv === 'production' && env.trustProxyHops === 1) app.set('trust proxy', 1);
  app.use(helmet());
  app.use(['/api/auth', '/api/readings', '/api/reports', '/api/calendar'], (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(cors({ origin: [env.clientOrigin], credentials: true }));
  app.use('/api', checkOrigin(env.clientOrigin));
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api/auth', authRouter(users, env));
  app.get('/api/calendar', session(env).requireAuth, (req, res) => {
    res.json({ timezone: env.timezone, today: todayIn(env.timezone) });
  });
  app.use('/api/readings', readingRouter(readings, env));
  app.use('/api/reports', reportRouter(reportRepository(db), env));
  app.use('/api/health', healthRouter(db));
  app.use('/api', notFound);
  if (env.nodeEnv === 'production') {
    app.use(express.static(dist, { index: false, redirect: false }));
    // React Router owns extensionless navigation. Missing assets must stay 404s.
    app.get('/{*path}', (req, res, next) => {
      if (req.path.includes('.') || !req.accepts('html')) return next();
      res.sendFile(join(dist, 'index.html'));
    });
  }
  app.use(notFound);
  app.use(handleError);
  return app;
}
