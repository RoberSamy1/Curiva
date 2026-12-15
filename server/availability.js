import { bookingWindowDays, calendarDateAfter, visitLengthMinutes } from '../shared/availability.js';
import { visitInstant, visitLocalParts } from '../shared/catalog.js';
import { decimal, fail } from './validation.js';

const minuteMs = 60_000;
const durationMs = visitLengthMinutes * minuteMs;

export function validateHours(value) {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length > 7) fail(400, 'Choose weekly hours or turn off scheduled times.');
  const seen = new Set();
  return value.map((range) => {
    const day = decimal(range?.day, 'Day of week', 0, 6, 0);
    const start = decimal(range?.start, 'Start hour', 0, 23, 0);
    const end = decimal(range?.end, 'End hour', 1, 24, 0);
    if (end <= start) fail(400, 'Each closing time must be after its opening time.');
    if (seen.has(day)) fail(400, 'Choose one time range per day.');
    seen.add(day);
    return { day, start, end };
  }).sort((first, second) => first.day - second.day);
}

export function validateBookingDate(date, now = Date.now()) {
  const today = visitLocalParts(new Date(now)).date;
  if (!calendarDateAfter(date, 0) || date < today || date > calendarDateAfter(today, bookingWindowDays)) {
    fail(400, `Choose a date within the next ${bookingWindowDays} days.`);
  }
}

export function dailySlots(hours, date, now = Date.now()) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const range = hours.find((entry) => entry.day === day);
  if (!range) return [];
  return Array.from({ length: range.end - range.start }, (_, offset) => {
    const time = `${String(range.start + offset).padStart(2, '0')}:00`;
    return { time, instant: visitInstant(date, time) };
  }).filter(({ instant }) => instant && Date.parse(instant) > now);
}

export async function availableTimes(store, provider, date) {
  const now = Date.now();
  validateBookingDate(date, now);
  const slots = dailySlots(provider.availability, date, now);
  if (!slots.length) return [];
  const accepted = await store.find('bookings', {
    providerId: provider._id, slotReserved: true,
    scheduledAt: {
      $gt: new Date(Date.parse(slots[0].instant) - durationMs).toISOString(),
      $lt: new Date(Date.parse(slots.at(-1).instant) + durationMs).toISOString(),
    },
  });
  return slots.filter(({ instant }) => !accepted.some(({ scheduledAt }) =>
    Math.abs(Date.parse(scheduledAt) - Date.parse(instant)) < durationMs)).map(({ time }) => time);
}

export function reservationMinutes(scheduledAt) {
  const start = Math.floor(Date.parse(scheduledAt) / minuteMs);
  return Array.from({ length: visitLengthMinutes }, (_, minute) => start + minute);
}

// Bookings accepted before minute reservations were introduced still occupy their times.
export function legacyConflict(store, booking) {
  const start = Date.parse(booking.scheduledAt);
  return store.one('bookings', {
    providerId: booking.providerId, slotReserved: true, reservedMinutes: { $exists: false },
    scheduledAt: { $gt: new Date(start - durationMs).toISOString(), $lt: new Date(start + durationMs).toISOString() },
  });
}
