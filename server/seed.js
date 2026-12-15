import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { demoAccounts, demoDoctor } from '../shared/demo-accounts.js';
import { offeringFields } from './offerings.js';

const demoProfiles = [
  { name: 'Nour Hassan', title: 'Registered Nurse', services: ['nursing'], city: 'Cairo', serviceArea: 'New Cairo and Nasr City', priceCents: 30000, bio: 'I support patients and their families during recovery at home, with a focus on attentive follow-up and clear communication.' },
  { name: 'Omar Adel', title: 'Physiotherapist', services: ['physiotherapy', 'post-operative'], city: 'Cairo', serviceArea: 'Maadi and New Cairo', priceCents: 45000, bio: 'I help patients build confidence in movement again with home sessions tailored to their mobility and rehabilitation goals.' },
  { name: 'Salma Fathy', title: 'Home Care Nurse', services: ['nursing', 'post-operative'], city: 'Cairo', serviceArea: 'Heliopolis and Nasr City', priceCents: 35000, bio: 'I provide practical, compassionate nursing support to adults and older patients in the familiar setting of their home.' },
];
const sampleReviews = [
  [[5, 'Nour explained each step and made my mother feel at ease.'], [5, 'Very kind and professional.'], [5, 'The home visit was helpful and well organized.']],
  [[5, 'Omar was patient and made the session easy to follow.'], [5, 'Helpful advice and a thoughtful session.'], [4, 'Easy to arrange a visit.']],
  [[5, 'Salma was attentive and easy to talk to.'], [4, 'The whole process was straightforward.']],
];

const key = (group, number) => `00000000-0000-4000-${group}-${String(number).padStart(12, '0')}`;
const visitDate = (days) => new Date(Date.now() + days * 86_400_000).toISOString();

function exampleCredential() {
  const content = 'BT /F1 20 Tf 42 690 Td (Curiva demo credential) Tj 0 -38 Td /F1 12 Tf (Fictional document for testing provider verification.) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const start = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(pdf);
}

export async function seedDemo(store) {
  const hash = await bcrypt.hash(randomUUID(), 12);
  for (const { id, role, name, email } of demoAccounts) {
    await store.ensure('users', { _id: id, role, name, email, passwordHash: hash });
    await store.update('users', { _id: id, email }, { passwordHash: hash });
  }
  for (const [index, data] of demoProfiles.entries()) {
    const providerId = key(8100, index);
    const userId = index === 0 ? demoAccounts[1].id : key(8200, index);
    if (index > 0) await store.ensure('users', {
      _id: userId, name: data.name, email: `example-provider-${index}@curiva.example`, role: 'provider',
      passwordHash: await bcrypt.hash(randomUUID(), 12),
    });
    await store.ensure('providers', {
      ...data, _id: providerId, userId, cityKey: data.city.toLowerCase(),
      status: 'approved', documents: [], revision: 0,
    });
    if (index === 0) await store.update('providers', { _id: providerId, availability: { $exists: false } }, {
      availability: Array.from({ length: 7 }, (_, day) => ({ day, start: 10, end: 18 })),
    });
    for (const [reviewIndex, [rating, comment]] of sampleReviews[index].entries()) {
      const number = index * 10 + reviewIndex;
      const bookingId = key(8300, number);
      const scheduledAt = visitDate(-number - 2);
      const patientId = key(8500, number);
      const patientName = ['Salma Mahmoud', 'Youssef Nabil', 'Farah Ismail'][reviewIndex % 3];
      const email = `sample-patient-${number}@curiva.example`;
      await store.ensure('users', {
        _id: patientId, name: patientName, email,
        role: 'patient', passwordHash: hash,
      });
      await store.update('users', { _id: patientId, email }, { passwordHash: hash });
      await store.ensure('bookings', {
        _id: bookingId, providerId, providerName: data.name, patientId, patientName,
        service: data.services[0], scheduledAt, address: 'Sample home address', notes: '', status: 'completed',
        paymentStatus: 'paid', priceCents: data.priceCents, commissionRate: 15,
        commissionCents: Math.round(data.priceCents * 0.15), slotReserved: true, createdAt: visitDate(-number - 4),
      });
      await store.ensure('reviews', {
        _id: key(8400, number), providerId, bookingId, rating, comment,
        author: patientName.split(' ')[0], createdAt: scheduledAt,
      });
    }
  }

  const candidate = { name: 'Farida Mansour', title: 'Registered Nurse', services: ['nursing'], city: 'Giza', serviceArea: 'Dokki and Agouza', priceCents: 42000,
    bio: 'I provide planned home nursing visits and follow-up support for patients and their families.' };
  const candidateId = key(8100, 10);
  const candidateUserId = key(8200, 10);
  const fileId = key(8600, 10);
  const file = exampleCredential();
  const doctorOfferings = [
    { service: 'doctor-visit', priceCents: 65000, description: 'A home consultation to discuss your health concerns and next steps.', status: 'approved', enabled: true },
    { service: 'doctor-follow-up', priceCents: 45000, description: 'A follow-up home visit to discuss your progress since a previous consultation.', status: 'approved', enabled: true },
    { service: 'older-adult-care', priceCents: 60000, description: 'A home consultation tailored to the needs of an older adult and their family.', status: 'pending', enabled: true },
  ];
  await store.ensure('providers', {
    _id: key(8100, 3), userId: demoDoctor.id, name: demoDoctor.name, profession: 'doctor', title: 'General Practitioner',
    city: 'Cairo', cityKey: 'cairo', serviceArea: 'Maadi and New Cairo',
    bio: 'I offer home consultations and follow-up visits for adults and older adults in Cairo.',
    status: 'approved', revision: 0, ...offeringFields('doctor', doctorOfferings),
    availability: Array.from({ length: 7 }, (_, day) => ({ day, start: 11, end: 17 })),
    documents: [{ id: fileId, name: 'demo-doctor-credential.pdf', size: file.length, type: 'application/pdf', uploadedAt: visitDate(0) }],
    credentialFiles: { [fileId]: file.toString('base64') },
  });
  await store.ensure('users', { _id: candidateUserId, name: candidate.name, role: 'provider',
    email: 'sample-verification@curiva.example', passwordHash: await bcrypt.hash(randomUUID(), 12) });
  await store.ensure('providers', {
    ...candidate, _id: candidateId, userId: candidateUserId, cityKey: 'giza', status: 'pending', revision: 0,
    documents: [{ id: fileId, name: 'demo-nursing-credential.pdf', size: file.length, type: 'application/pdf', uploadedAt: visitDate(0) }],
    credentialFiles: { [fileId]: file.toString('base64') },
  });
  for (const [index, status] of ['requested', 'accepted'].entries()) {
    await store.ensure('bookings', {
      _id: key(8300, 100 + index), providerId: key(8100, 0), providerName: demoProfiles[0].name,
      patientId: demoAccounts[0].id, patientName: demoAccounts[0].name, service: 'nursing',
      scheduledAt: visitDate(index + 16), createdAt: visitDate(-1), address: 'Demo Apartment, Nasr City, Cairo', notes: '',
      status, priceCents: demoProfiles[0].priceCents, paymentStatus: 'unpaid', slotReserved: status === 'accepted',
    });
  }
}
