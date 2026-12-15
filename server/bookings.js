import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { visitInstant } from '../shared/catalog.js';
import { availableTimes, legacyConflict, reservationMinutes } from './availability.js';
import { activeOfferings } from './offerings.js';
import { choice, decimal, fail, id, optional, string } from './validation.js';

export const settingsId = 'commission';
export const defaultCommissionRate = 15;
export async function commissionRate(store) {
  return (await store.one('settings', { _id: settingsId }))?.rate ?? defaultCommissionRate;
}

function bookingView(row, reviewed = false, role = 'admin') {
  const canSeeVisit = role !== 'provider' || ['accepted', 'completed'].includes(row.status);
  const canSeeCommission = role !== 'patient';
  return {
    id: row._id, providerId: row.providerId, providerName: row.providerName,
    patientName: row.patientName, service: row.service, scheduledAt: row.scheduledAt,
    address: canSeeVisit ? row.address : '', notes: canSeeVisit ? row.notes : '',
    status: row.status, price: row.priceCents / 100, paymentStatus: row.paymentStatus,
    commission: canSeeCommission && row.commissionCents != null ? row.commissionCents / 100 : null,
    commissionRate: canSeeCommission ? row.commissionRate ?? null : null,
    reviewed, createdAt: row.createdAt,
  };
}

export async function bookingViews(store, query, role) {
  const rows = await store.find('bookings', query, { sort: { scheduledAt: -1 } });
  const reviews = await store.find('reviews', { bookingId: { $in: rows.map(({ _id }) => _id) } });
  const reviewed = new Set(reviews.map(({ bookingId }) => bookingId));
  return rows.map((row) => bookingView(row, reviewed.has(row._id), role));
}

async function findProviderId(store, userId) {
  return (await store.one('providers', { userId }, { projection: { credentialFiles: 0 } }))?._id ?? null;
}

const transitions = {
  accept: { role: 'provider', from: 'requested', to: 'accepted' },
  decline: { role: 'provider', from: 'requested', to: 'declined' },
  complete: { role: 'provider', from: 'accepted', to: 'completed' },
  cancel: { role: 'patient', from: 'requested', to: 'cancelled' },
};

export function bookingRouter(store, authenticate, notify) {
  const router = Router();
  const notifyStatus = (row) => {
    notify(row).catch((error) => console.error('Booking email failed', error.code ?? error.name));
  };
  router.post('/', authenticate('patient'), async (req, res) => {
    const body = req.body ?? {};
    const provider = await store.one('providers', { _id: id(body.providerId), status: 'approved' }, {
      projection: { credentialFiles: 0 },
    });
    if (!provider) fail(404, 'This provider is unavailable.');
    const offering = activeOfferings(provider).find(({ service }) => service === body.service);
    if (!offering) fail(409, 'This service is currently unavailable. Choose another service.');
    if (body.quotedPrice !== undefined && Math.round(decimal(body.quotedPrice, 'Quoted price', 1, 100_000) * 100) !== offering.priceCents) {
      fail(409, 'The visit price has changed. Return to the provider profile to review the new price.');
    }
    const date = string(body.date, 'Date', 10, 10);
    const time = string(body.time, 'Time', 5, 5);
    const scheduledAt = visitInstant(date, time);
    if (!scheduledAt || Date.parse(scheduledAt) <= Date.now()) fail(400, 'Choose a valid date and time in the future.');
    if (Array.isArray(provider.availability) && !(await availableTimes(store, provider, date)).includes(time)) {
      fail(409, 'That time is unavailable. Choose another appointment time.');
    }
    const row = {
      _id: randomUUID(), patientId: req.user._id, patientName: req.user.name,
      providerId: provider._id, providerName: provider.name, service: offering.service, scheduledAt,
      address: string(body.address, 'Address', 8, 300), notes: optional(body.notes, 'Visit notes', 600),
      priceCents: offering.priceCents, status: 'requested', paymentStatus: 'unpaid',
      createdAt: new Date().toISOString(), slotReserved: false,
    };
    await store.insert('bookings', row);
    notifyStatus(row);
    res.status(201).json({ booking: bookingView(row, false, 'patient') });
  });

  router.get('/mine', authenticate('patient', 'provider'), async (req, res) => {
    const { _id, role } = req.user;
    const query = role === 'patient' ? { patientId: _id } : { providerId: await findProviderId(store, _id) };
    res.json({ bookings: await bookingViews(store, query, role) });
  });

  for (const [action, { role, from, to }] of Object.entries(transitions)) {
    router.patch(`/:id/${action}`, authenticate(role), async (req, res) => {
      const query = { _id: id(req.params.id) };
      if (role === 'patient') query.patientId = req.user._id;
      else query.providerId = await findProviderId(store, req.user._id);
      const original = await store.one('bookings', query);
      if (!original) fail(404, 'This booking could not be found.');
      if (original.status === to) return res.json({ booking: bookingView(original, false, role) });
      if (original.status !== from) fail(409, `A ${original.status} booking cannot be moved to ${to}.`);
      if (action === 'accept' && Date.parse(original.scheduledAt) <= Date.now()) {
        fail(409, 'The requested visit time has passed. You can decline this request.');
      }
      const fields = { status: to, updatedAt: new Date().toISOString() };
      if (action === 'accept') {
        if (await legacyConflict(store, original)) fail(409, 'You already accepted a visit that overlaps this time.');
        fields.slotReserved = true;
        fields.reservedMinutes = reservationMinutes(original.scheduledAt);
      }
      if (action === 'complete') {
        fields.commissionRate = await commissionRate(store);
        const basisPoints = Math.round(fields.commissionRate * 100);
        fields.commissionCents = Math.round(original.priceCents * basisPoints / 10_000);
      }
      let updated;
      try {
        updated = await store.update('bookings', { ...query, status: from }, fields);
      } catch (error) {
        if (error.code === 11000) fail(409, 'You already accepted a visit that overlaps this time.');
        throw error;
      }
      if (!updated) fail(409, 'This booking changed. Refresh and try again.');
      notifyStatus(updated);
      res.json({ booking: bookingView(updated, false, role) });
    });
  }

  router.post('/:id/review', authenticate('patient'), async (req, res) => {
    const booking = await store.one('bookings', { _id: id(req.params.id), patientId: req.user._id });
    if (!booking) fail(404, 'This booking could not be found.');
    if (booking.status !== 'completed') fail(409, 'You can review only completed visits.');
    const review = {
      _id: randomUUID(), bookingId: booking._id, providerId: booking.providerId,
      rating: decimal(req.body?.rating, 'Rating', 1, 5, 0),
      comment: string(req.body?.comment, 'Review', 3, 600),
      author: req.user.name.trim().split(/\s+/)[0], createdAt: new Date().toISOString(),
    };
    try {
      await store.insert('reviews', review);
    } catch (error) {
      if (error.code === 11000) fail(409, 'You already reviewed this visit.');
      throw error;
    }
    res.status(201).json({ review: { id: review._id, rating: review.rating, comment: review.comment } });
  });
  return router;
}
