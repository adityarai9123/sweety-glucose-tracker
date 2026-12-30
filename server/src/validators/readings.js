import { z } from 'zod';
import { slots } from '../utils/readings.js';
import { calendarDate } from './date.js';

const range = 'Value must be between 40 and 600 mg/dl.';
const glucoseValue = z.number({
  error: ({ input }) => {
    const blank = input == null || (typeof input === 'string' && input.trim() === '');
    return blank ? 'Please enter a glucose value.' : 'Please enter a valid glucose value.';
  },
}).min(40, range).max(600, range)
  .refine(Number.isInteger, 'Value must be a whole number.');

const params = z.object({
  id: z.string().regex(/^[1-9]\d{0,18}$/)
    .refine(id => id.length < 19 || id <= '9223372036854775807'),
});

// Bound both operands before computing the offset, including for very long strings.
const positiveInt = max => z.string().max(7).regex(/^[1-9]\d*$/)
  .transform(Number).pipe(z.int().max(max));

export function readingValidators(timezone) {
  const date = calendarDate(timezone);
  const create = z.strictObject({
    glucoseValue, date, timeSlot: z.enum(slots, { error: 'Invalid time slot.' }),
  });
  const patch = create.partial().refine(data => Object.keys(data).length > 0,
    'Provide at least one reading field.');
  const query = z.strictObject({
    date: date.optional(),
    page: positiveInt(1_000_000).optional(),
    limit: positiveInt(100).optional(),
  });

  function validate(schema, source) {
    return (req, res, next) => {
      const result = schema.safeParse(req[source]);
      if (!result.success) {
        const issue = result.error.issues[0];
        if (['page', 'limit'].includes(issue.path[0])) {
          return res.status(400).json({ error: 'Invalid pagination parameters.' });
        }
        const error = source === 'params' ? 'Invalid reading ID.'
          : issue.path.length || issue.code === 'custom' ? issue.message : 'Invalid request';
        return res.status(400).json({ error });
      }
      res.locals[source] = result.data;
      next();
    };
  }
  return {
    create: validate(create, 'body'), patch: validate(patch, 'body'),
    id: validate(params, 'params'), list: validate(query, 'query'),
  };
}
