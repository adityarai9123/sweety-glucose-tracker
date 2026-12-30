import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authController } from '../controllers/auth.js';
import { authService } from '../services/auth.js';
import { session } from '../middleware/auth.js';
import { validateBody, registerSchema, loginSchema } from '../validators/auth.js';

function limiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many attempts' },
  });
}

export function authRouter(users, env) {
  const router = Router();
  const cookies = session(env);
  const controller = authController(authService(users), cookies);
  router.post('/register', limiter(), validateBody(registerSchema), controller.register);
  router.post('/login', limiter(), validateBody(loginSchema), controller.login);
  router.get('/me', cookies.requireAuth, controller.me);
  router.post('/logout', cookies.checkLogout, controller.logout);
  return router;
}
