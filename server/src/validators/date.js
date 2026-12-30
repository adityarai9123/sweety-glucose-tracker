import { z } from 'zod';
import { todayIn } from '../utils/readings.js';

export function calendarDate(timezone) {
  return z.iso.date({ error: 'Enter a valid date in YYYY-MM-DD format.' })
    .refine(value => !value.startsWith('0000'), 'Invalid calendar date.')
    .refine(value => value <= todayIn(timezone), 'Date cannot be in the future.');
}
