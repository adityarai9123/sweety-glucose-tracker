import { reportRange } from '../utils/reportRange.js';

export function reportService(repository) {
  return async (userId, type, selectedDate) => {
    const range = reportRange(type, selectedDate);
    const stats = await repository.aggregate(userId, range, type === 'daily');
    return { type, selectedDate, ...range, ...stats };
  };
}
