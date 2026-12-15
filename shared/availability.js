export const visitLengthMinutes = 60;
export const bookingWindowDays = 60;

export const weekdays = [
  [0, 'Sunday'], [1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'],
  [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'],
];

export function calendarDateAfter(date, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return null;
  const day = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null;
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function hourLabel(hour) {
  if (hour === 24) return 'Midnight (next day)';
  return `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`;
}
