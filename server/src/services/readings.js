import { slotLabels, slots } from '../utils/readings.js';

export function readingService(repository) {
  // The unique constraint decides conflicts. Only read the day to explain one.
  async function conflict(userId, { date, timeSlot }, excludeId) {
    const day = await repository.list(userId, date);
    if (day.filter(row => row.id !== excludeId).length === slots.length) {
      return { error: 'You can add only 4 readings per day.' };
    }
    const article = timeSlot === 'morning_fasting' ? 'a' : 'an';
    return { error: `You already have ${article} ${slotLabels[timeSlot]} reading for this date.` };
  }

  return {
    async list(userId, { date, page, limit }) {
      if (page === undefined && limit === undefined) {
        return { readings: await repository.list(userId, date) };
      }
      page ??= 1;
      limit ??= 20;
      const { readings, total } = await repository.page(userId, date, limit, (page - 1) * limit);
      return { readings, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    },
    find: repository.find,
    remove: repository.remove,

    async create(userId, input) {
      const reading = await repository.create(userId, input);
      return reading ? { reading } : conflict(userId, input);
    },

    async update(userId, id, changes) {
      const reading = await repository.update(userId, id, changes);
      if (reading === undefined) return undefined;
      if (reading) return { reading };
      const previous = await repository.find(userId, id);
      if (!previous) return { error: 'Reading slot conflict.' };
      return conflict(userId, { ...previous, ...changes }, id);
    },
  };
}
