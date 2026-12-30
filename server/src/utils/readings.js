export const slotLabels = {
  morning_fasting: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};
export const slots = Object.keys(slotLabels);

export function todayIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone, calendar: 'gregory', numberingSystem: 'latn',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${year.padStart(4, '0')}-${month}-${day}`;
}
