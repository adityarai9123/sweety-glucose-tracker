import { Router } from 'express';
import { reportController } from '../controllers/reports.js';
import { session } from '../middleware/auth.js';
import { reportService } from '../services/reports.js';
import { reportQuery } from '../validators/reports.js';

export function reportRouter(repository, env) {
  const router = Router();
  const generate = reportService(repository);
  router.use(session(env).requireAuth);
  for (const type of ['daily', 'mtd', 'monthly']) {
    router.get('/' + type, reportQuery(env.timezone, type), reportController(generate, type));
  }
  return router;
}
