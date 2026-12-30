import { Router } from 'express';
import { readingController } from '../controllers/readings.js';
import { session } from '../middleware/auth.js';
import { readingService } from '../services/readings.js';
import { readingValidators } from '../validators/readings.js';

export function readingRouter(repository, env) {
  const router = Router();
  const validate = readingValidators(env.timezone);
  const controller = readingController(readingService(repository));
  router.use(session(env).requireAuth);
  router.post('/', validate.create, controller.create);
  router.get('/', validate.list, controller.list);
  router.get('/:id', validate.id, controller.find);
  router.patch('/:id', validate.id, validate.patch, controller.update);
  router.delete('/:id', validate.id, controller.remove);
  return router;
}
