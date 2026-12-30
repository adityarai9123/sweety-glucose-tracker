export const labels = {
  morning_fasting: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

export function displayDate(date, long = false) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC', year: 'numeric', month: long ? 'long' : 'short',
    day: 'numeric', weekday: long ? 'long' : undefined,
  }).format(new Date(date + 'T00:00:00Z'));
}

export function shiftDay(date, delta) {
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + delta);
  return [String(day.getUTCFullYear()).padStart(4, '0'), String(day.getUTCMonth() + 1).padStart(2, '0'),
    String(day.getUTCDate()).padStart(2, '0')].join('-');
}

export function validDay(date, today) {
  return /^\d{4}-\d\d-\d\d$/.test(date) && date >= '0001-01-01' && date <= today;
}
