export const services = [
  { id: 'nursing', name: 'Nursing care', description: 'In-home care from a qualified nurse.' },
  { id: 'physiotherapy', name: 'Physiotherapy', description: 'Hands-on support for movement and recovery.' },
  { id: 'post-operative', name: 'Post-operative support', description: 'Practical support as you recover at home.' },
  { id: 'doctor-visit', name: 'Doctor home visit', description: 'Arrange an in-person home consultation with a verified doctor.', doctorOnly: true },
  { id: 'doctor-follow-up', name: 'Doctor follow-up', description: 'Book a follow-up home visit with a verified doctor.', doctorOnly: true },
  { id: 'older-adult-care', name: 'Older adult care', description: 'Find a provider who offers visits tailored to older adults.' },
];

export const professions = [
  ['doctor', 'Doctor'], ['nurse', 'Nurse'], ['physiotherapist', 'Physiotherapist'], ['other', 'Other care professional'],
];

export const professionName = (id) => professions.find(([value]) => value === id)?.[1] ?? 'Care provider';
export const serviceIds = services.map(({ id }) => id);
export const canOfferService = (profession, serviceId) =>
  services.some(({ id, doctorOnly }) => id === serviceId && (!doctorOnly || profession === 'doctor'));

export const cities = ['Cairo', 'Giza', 'Alexandria'];
export const visitTimeZone = 'Africa/Cairo';
export const serviceName = (id) => services.find((service) => service.id === id)?.name ?? id;

const cairoClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: visitTimeZone,
  hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});

export function visitLocalParts(instant) {
  const parts = Object.fromEntries(cairoClock.formatToParts(instant).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export function visitInstant(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const wallClock = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(wallClock)) return null;

  for (const utcOffset of [2, 3]) {
    const candidate = new Date(wallClock - utcOffset * 3_600_000);
    const actual = visitLocalParts(candidate);
    if (actual.date === date && actual.time === time) return candidate.toISOString();
  }
  return null;
}
