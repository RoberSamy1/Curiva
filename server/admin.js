import { Router } from 'express';
import { bookingViews, commissionRate, settingsId } from './bookings.js';
import { providerView } from './providers.js';
import { canOfferService, serviceIds } from '../shared/catalog.js';
import { offeringFields, providerOfferings, viewOffering } from './offerings.js';
import { choice, decimal, fail, id, optional } from './validation.js';

export function adminRouter(store, authenticate) {
  const router = Router();
  const detailsOnly = { projection: { credentialFiles: 0 } };
  const statuses = ['pending', 'approved', 'rejected'];
  router.use(authenticate('admin'));

  router.get('/providers', async (req, res) => {
    const query = req.query.status === 'all' ? {}
      : { status: choice(req.query.status ?? 'pending', 'verification status', statuses) };
    const profiles = await store.find('providers', query, detailsOnly);
    res.json({ providers: profiles.map((row) => ({ ...providerView(row, [], true), revision: row.revision })) });
  });

  router.patch('/providers/:id/verify', async (req, res) => {
    const status = choice(req.body?.status, 'verification decision', ['approved', 'rejected']);
    const revision = decimal(req.body?.revision, 'Profile revision', 0, Number.MAX_SAFE_INTEGER, 0);
    const current = await store.one('providers', { _id: id(req.params.id) }, detailsOnly);
    if (!current) fail(404, 'This provider could not be found.');
    if (current.status !== 'pending' || current.revision !== revision) {
      fail(409, 'This profile changed. Reload the queue before reviewing.');
    }
    if (status === 'approved' && !current.documents?.length) {
      fail(409, 'A credential file is required before approval.');
    }
    const row = await store.update('providers', { _id: current._id, revision, status: 'pending' }, {
      status, verificationNote: optional(req.body?.note, 'Verification note', 600),
      reviewedAt: new Date().toISOString(), revision: revision + 1,
    });
    if (!row) fail(409, 'This profile changed. Reload the queue before reviewing.');
    res.json({ provider: { ...providerView(row, [], true), revision: row.revision } });
  });

  router.get('/services', async (_req, res) => {
    const profiles = await store.find('providers', { status: 'approved', pendingServices: { $gt: 0 } }, detailsOnly);
    const reviews = profiles.flatMap((provider) => providerOfferings(provider)
      .filter(({ status, service }) => status === 'pending' && canOfferService(provider.profession, service))
      .map((offering) => ({
        providerId: provider._id, name: provider.name, title: provider.title, profession: provider.profession,
        documents: provider.documents ?? [], revision: provider.revision, offering: viewOffering(offering, true),
      })));
    res.json({ reviews });
  });

  router.patch('/providers/:id/services/:service/verify', async (req, res) => {
    const status = choice(req.body?.status, 'service decision', ['approved', 'rejected']);
    const service = choice(req.params.service, 'service category', serviceIds);
    const revision = decimal(req.body?.revision, 'Profile revision', 0, Number.MAX_SAFE_INTEGER, 0);
    const profile = await store.one('providers', { _id: id(req.params.id), status: 'approved' }, detailsOnly);
    if (!profile) fail(409, 'Approve the provider profile before reviewing services.');
    const pending = providerOfferings(profile).find((row) => row.service === service && row.status === 'pending');
    if (!pending || profile.revision !== revision || !canOfferService(profile.profession, service)) {
      fail(409, 'This service changed. Refresh the review queue.');
    }
    const reviewNote = optional(req.body?.note, 'Review note', 600);
    const offerings = providerOfferings(profile).map((row) =>
      row.service === service ? { ...row, status, reviewNote } : row);
    const updated = await store.update('providers', { _id: profile._id, revision, status: 'approved' }, {
      ...offeringFields(profile.profession, offerings), revision: revision + 1,
    });
    if (!updated) fail(409, 'This service changed. Refresh the review queue.');
    res.json({ provider: providerView(updated, [], true) });
  });

  router.get('/bookings', async (_req, res) => {
    res.json({ bookings: await bookingViews(store, {}, 'admin') });
  });

  router.patch('/bookings/:id/payment', async (req, res) => {
    const bookingId = id(req.params.id);
    const paymentStatus = choice(req.body?.paymentStatus, 'payment status', ['paid', 'unpaid']);
    const row = await store.update('bookings', { _id: bookingId, status: 'completed' }, { paymentStatus });
    if (!row) fail(409, 'Payment status can be recorded only for completed visits.');
    res.json({ paymentStatus });
  });

  router.get('/stats', async (_req, res) => {
    const [bookings, pending, rate] = await Promise.all([
      store.find('bookings'), store.find('providers', { status: 'pending' }, detailsOnly), commissionRate(store),
    ]);
    const completed = bookings.filter(({ status }) => status === 'completed');
    res.json({
      bookingCount: bookings.length, completedCount: completed.length, pendingCount: pending.length,
      commissionRate: rate, commissionTotal: completed.reduce((total, row) => total + (row.commissionCents ?? 0), 0) / 100,
    });
  });

  router.put('/settings/commission', async (req, res) => {
    const rate = decimal(req.body?.rate, 'Commission rate', 0, 100);
    await store.update('settings', { _id: settingsId }, { rate });
    res.json({ rate });
  });
  return router;
}
