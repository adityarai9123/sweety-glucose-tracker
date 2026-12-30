import { z } from 'zod';
import { slots, todayIn } from '../utils/readings.js';

const range = 'Value must be between 40 and 600 mg/dl.';
const glucoseValue = z.number({
  error: ({ input }) => {
    const blank = input == null || (typeof input === 'string' && input.trim() === '');
    return blank ? 'Please enter a glucose value.' : range;
  },
}).int(range).min(40, range).max(600, range);

const params = z.object({
  id: z.string().regex(/^[1-9]\d{0,18}$/)
    .refine(id => id.length < 19 || id <= '9223372036854775807'),
});

export function readingValidators(timezone) {
  const date = z.iso.date({ error: 'Enter a valid date in YYYY-MM-DD format.' })
    .refine(value => !value.startsWith('0000'), 'Invalid calendar date.')
    .refine(value => value <= todayIn(timezone), 'Date cannot be in the future.');
  const create = z.strictObject({
    glucoseValue, date, timeSlot: z.enum(slots, { error: 'Invalid time slot.' }),
  });
  const patch = create.partial().refine(data => Object.keys(data).length > 0,
    'Provide at least one reading field.');
  const query = z.strictObject({ date: date.optional() });

  function validate(schema, source) {
    return (req, res, next) => {
      const result = schema.safeParse(req[source]);
      if (!result.success) {
        const issue = result.error.issues[0];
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
