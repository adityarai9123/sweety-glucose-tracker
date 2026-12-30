// Input is a validated calendar date. No timestamp conversion is needed.
export function reportRange(type, selectedDate) {
  if (type === 'daily') return { startDate: selectedDate, endDate: selectedDate };
  if (type === 'mtd') return { startDate: selectedDate.slice(0, 8) + '01', endDate: selectedDate };
  if (type !== 'monthly') throw new Error('Unknown report type');

  const [year, month] = selectedDate.split('-').map(Number);
  const previousYear = month === 1 ? year - 1 : year;
  const previousMonth = month === 1 ? 12 : month - 1;
  const leap = previousYear % 4 === 0 && (previousYear % 100 !== 0 || previousYear % 400 === 0);
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const prefix = String(previousYear).padStart(4, '0') + '-' + String(previousMonth).padStart(2, '0');
  return { startDate: prefix + '-01', endDate: prefix + '-' + lengths[previousMonth - 1] };
}
