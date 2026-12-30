import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string()
    .refine(value => [...value].length >= 8 && value.isWellFormed())
    .refine(value => Buffer.byteLength(value, 'utf8') <= 72),
});

export const registerSchema = loginSchema.extend({
  name: z.string().trim().min(1).max(100).refine(value => !value.includes('\0')),
});

export function validateBody(schema) {
  return (req, res, next) => {
    if (!req.is('application/json')) return res.status(415).json({ error: 'JSON required' });
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const fields = [...new Set(result.error.issues.map(issue => issue.path[0] ?? 'body'))];
      return res.status(400).json({ error: 'Invalid input', fields });
    }
    req.body = result.data;
    next();
  };
}
