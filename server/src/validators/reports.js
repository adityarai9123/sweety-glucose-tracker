import { z } from 'zod';
import { calendarDate } from './date.js';

export function reportQuery(timezone, type) {
  const schema = z.strictObject({ date: calendarDate(timezone) });
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const issue = result.error.issues[0];
      const error = issue.path[0] === 'date' ? issue.message : 'Invalid request';
      return res.status(400).json({ error });
    }
    // January of year 1 has no preceding month in our supported date format.
    if (type === 'monthly' && result.data.date.startsWith('0001-01')) {
      return res.status(400).json({ error: 'Previous month is outside the supported date range.' });
    }
    res.locals.selectedDate = result.data.date;
    next();
  };
}
