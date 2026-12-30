import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { healthRouter } from './routes/health.js';
import { handleError, notFound } from './middleware/errors.js';

export function createApp(db, env) {
  const app = express();
  app.set('env', env.nodeEnv);
  app.use(helmet());
  app.use(cors({ origin: [env.clientOrigin] }));
  app.use(express.json());
  app.use('/api/health', healthRouter(db));
  app.use(notFound);
  app.use(handleError);
  return app;
}
