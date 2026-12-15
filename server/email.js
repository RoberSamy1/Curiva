import nodemailer from 'nodemailer';
import { serviceName } from '../shared/catalog.js';

export function bookingMailer(store) {
  if (!process.env.SMTP_URL || !process.env.SMTP_FROM) return async () => {};
  const transport = nodemailer.createTransport(process.env.SMTP_URL, {
    disableFileAccess: true, disableUrlAccess: true, socketTimeout: 15_000,
  });
  return async (booking) => {
    const profile = await store.one('providers', { _id: booking.providerId }, { projection: { credentialFiles: 0 } });
    const users = await store.find('users', { _id: { $in: [booking.patientId, profile?.userId].filter(Boolean) } });
    await Promise.all(users.map(({ email }) => transport.sendMail({
      from: process.env.SMTP_FROM,
      to: email,
      subject: `Curiva visit ${booking.status}`,
      text: `Your ${serviceName(booking.service).toLowerCase()} booking is ${booking.status}. Sign in to Curiva to view the details.`,
    })));
  };
}
