import { Router } from 'express';

export function healthRouter(db) {
  const router = Router();
  router.get('/', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await db.query({ text: 'SELECT 1', query_timeout: 3000 });
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });
  return router;
}
