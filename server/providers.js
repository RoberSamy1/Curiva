import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { professions, serviceIds } from '../shared/catalog.js';
import { availableTimes, validateHours } from './availability.js';
import { activeOfferings, editOffering, offeringFields, providerOfferings, requireServiceEligibility, viewOffering } from './offerings.js';
import { choice, decimal, fail, id, optional, string } from './validation.js';

export const detailsOnly = { projection: { credentialFiles: 0 } };
const maxFileSize = 2 * 1024 * 1024;
const maxFiles = 4;
const upload = multer({ limits: { fileSize: maxFileSize, files: 1, fields: 0, parts: 2 } });

export function providerView(profile, ratings = [], internal = false) {
  const count = ratings.length;
  const rating = count ? Math.round(ratings.reduce((sum, row) => sum + row.rating, 0) * 10 / count) / 10 : null;
  const active = activeOfferings(profile);
  const publicDetails = {
    id: profile._id, name: profile.name, title: profile.title, profession: profile.profession,
    services: active.map(({ service }) => service), offerings: active.map((row) => viewOffering(row)),
    city: profile.city, serviceArea: profile.serviceArea,
    price: active.length ? Math.min(...active.map(({ priceCents }) => priceCents)) / 100 : null,
    bio: profile.bio, rating, reviewCount: count, status: profile.status,
    hasAvailability: Array.isArray(profile.availability),
  };
  if (!internal) return publicDetails;
  return { ...publicDetails, documents: profile.documents ?? [], verificationNote: profile.verificationNote ?? '',
    offerings: providerOfferings(profile).map((row) => viewOffering(row, true)), availability: profile.availability ?? null };
}

export async function ratedProviders(store, profiles) {
  const reviews = await store.find('reviews', { providerId: { $in: profiles.map(({ _id }) => _id) } });
  const ratingsByProvider = Map.groupBy(reviews, ({ providerId }) => providerId);
  return profiles.map((row) => providerView(row, ratingsByProvider.get(row._id)));
}

function fileType(buffer) {
  if (buffer.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg';
  fail(400, 'Upload a PDF, PNG, or JPEG file.');
}

export function providerRouter(store, authenticate) {
  const router = Router();
  const asProvider = authenticate('provider');
  const ownerQuery = (req) => ({ userId: req.user._id });

  router.get('/me', asProvider, async (req, res) => {
    const record = await store.one('providers', ownerQuery(req), detailsOnly);
    res.json({ provider: record ? providerView(record, [], true) : null });
  });

  router.put('/me/availability', asProvider, async (req, res) => {
    const availability = validateHours(req.body?.availability);
    const saved = await store.update('providers', ownerQuery(req), { availability });
    if (!saved) fail(409, 'Create your provider profile before setting weekly hours.');
    res.json({ provider: providerView(saved, [], true) });
  });

  router.put('/me', asProvider, async (req, res) => {
    const body = req.body ?? {};
    const current = await store.one('providers', ownerQuery(req), detailsOnly);
    const city = string(body.city, 'City', 2, 80);
    const profession = body.profession === undefined ? current?.profession :
      choice(body.profession, 'profession', professions.map(([id]) => id));
    const fields = {
      name: req.user.name,
      title: string(body.title, 'Professional title', 2, 80),
      city, cityKey: city.toLowerCase(),
      serviceArea: optional(body.serviceArea, 'Service area', 160),
      bio: string(body.bio, 'Bio', 15, 1200),
    };
    if (profession !== undefined) fields.profession = profession;
    if (!current?.offerings && body.services !== undefined) {
      const legacyCategories = ['nursing', 'physiotherapy', 'post-operative'];
      if (!Array.isArray(body.services) || !body.services.length || body.services.length > legacyCategories.length) {
        fail(400, 'Choose a valid service.');
      }
      fields.services = [...new Set(body.services.map((value) => choice(value, 'service', legacyCategories)))];
      fields.priceCents = Math.round(decimal(body.price, 'Visit price', 1, 100_000) * 100);
    }
    if (current?.offerings && profession !== current.profession) {
      Object.assign(fields, offeringFields(profession, current.offerings));
    }
    if (!current) {
      const listing = fields.services ? {} : offeringFields(profession, []);
      const created = { ...fields, ...listing, _id: randomUUID(), userId: req.user._id, status: 'pending', documents: [], revision: 0 };
      await store.insert('providers', created);
      return res.json({ provider: providerView(created, [], true) });
    }
    const changed = Object.entries(fields).some(([key, value]) => JSON.stringify(value) !== JSON.stringify(current[key]));
    if (!changed) return res.json({ provider: providerView(current, [], true) });
    const updated = await store.update('providers', { _id: current._id, revision: current.revision }, {
      ...fields, status: 'pending', verificationNote: '', revision: current.revision + 1,
    });
    if (!updated) fail(409, 'This profile changed. Reload it and try again.');
    res.json({ provider: providerView(updated, [], true) });
  });

  router.put('/me/services/:service', asProvider, async (req, res) => {
    const profile = await store.one('providers', ownerQuery(req), detailsOnly);
    if (!profile) fail(409, 'Save your provider profile before adding services.');
    const offerings = editOffering(profile, req.params.service, req.body);
    const updated = await store.update('providers', { _id: profile._id, revision: profile.revision }, {
      ...offeringFields(profile.profession, offerings), revision: profile.revision + 1,
    });
    if (!updated) fail(409, 'Your profile changed. Reload and try again.');
    res.json({ provider: providerView(updated, [], true) });
  });

  router.patch('/me/services/:service', asProvider, async (req, res) => {
    const profile = await store.one('providers', ownerQuery(req), detailsOnly);
    const service = choice(req.params.service, 'service category', serviceIds);
    const enabled = choice(req.body?.enabled, 'service status', [true, false]);
    const previous = profile && providerOfferings(profile).find((row) => row.service === service);
    if (!previous || previous.status !== 'approved') fail(409, 'Only approved services can be paused or resumed.');
    if (enabled) requireServiceEligibility(profile, service);
    const offerings = providerOfferings(profile).map((row) => row.service === service ? { ...row, enabled } : row);
    const updated = await store.update('providers', { _id: profile._id, revision: profile.revision }, {
      ...offeringFields(profile.profession, offerings), revision: profile.revision + 1,
    });
    if (!updated) fail(409, 'Your profile changed. Reload and try again.');
    res.json({ provider: providerView(updated, [], true) });
  });

  router.post('/me/documents', asProvider, upload.single('file'), async (req, res) => {
    const current = await store.one('providers', ownerQuery(req), detailsOnly);
    if (!current) fail(409, 'Save your provider profile before uploading credentials.');
    if (!req.file || !req.file.size) fail(400, 'Choose a credential file.');
    const previous = current.documents ?? [];
    const replaceId = req.query.replace ? id(req.query.replace) : null;
    const replacement = replaceId && previous.find((row) => row.id === replaceId);
    if (replaceId && !replacement) fail(404, 'This document could not be found.');
    if (!replacement && previous.length >= maxFiles) fail(400, 'You can store up to four credential files.');
    const document = {
      id: replacement?.id ?? randomUUID(),
      name: (req.file.originalname.split(/[\\/]/).pop() || 'credential').slice(0, 150),
      type: fileType(req.file.buffer), size: req.file.size, uploadedAt: new Date().toISOString(),
    };
    const documents = replacement
      ? previous.map((row) => row.id === replaceId ? document : row)
      : [...previous, document];
    const updated = await store.update('providers', { _id: current._id, revision: current.revision }, {
      documents, status: 'pending', verificationNote: '', revision: current.revision + 1,
      [`credentialFiles.${document.id}`]: req.file.buffer.toString('base64'),
    });
    if (!updated) fail(409, 'This profile changed. Reload it and try again.');
    res.status(201).json({ provider: providerView(updated, [], true) });
  });

  router.get('/:id/documents/:documentId', authenticate('provider', 'admin'), async (req, res) => {
    const query = { _id: id(req.params.id) };
    if (req.user.role === 'provider') query.userId = req.user._id;
    const record = await store.one('providers', query);
    const document = record?.documents?.find(({ id: documentId }) => documentId === id(req.params.documentId));
    const encoded = record?.credentialFiles?.[document?.id];
    if (!document || !encoded) fail(404, 'This document could not be found.');
    res.attachment(document.name).type(document.type).send(Buffer.from(encoded, 'base64'));
  });

  router.get('/', async (req, res) => {
    const query = { status: 'approved' };
    if (req.query.service) query.services = choice(req.query.service, 'service', serviceIds);
    if (req.query.city) query.cityKey = string(req.query.city, 'City', 2, 80).toLowerCase();
    const minRating = req.query.minRating === undefined ? 0
      : decimal(Number(string(req.query.minRating, 'Minimum rating', 1, 3)), 'Minimum rating', 0, 5, 1);
    const profiles = await store.find('providers', query, detailsOnly);
    const providers = (await ratedProviders(store, profiles))
      .filter((row) => row.services.length && (row.rating ?? 0) >= minRating)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name));
    const all = await store.find('providers', { status: 'approved' }, detailsOnly);
    res.json({ providers, cities: [...new Set(all.filter((row) => activeOfferings(row).length).map(({ city }) => city))].sort() });
  });

  router.get('/:id/availability', async (req, res) => {
    const profile = await store.one('providers', { _id: id(req.params.id), status: 'approved' }, detailsOnly);
    if (!profile) fail(404, 'This provider is unavailable.');
    const managed = Array.isArray(profile.availability);
    const date = string(req.query.date, 'Date', 10, 10);
    res.json({ date, managed, times: managed ? await availableTimes(store, profile, date) : [] });
  });

  async function publicProfile(req, res, reviewsOnly = false) {
    const profile = await store.one('providers', { _id: id(req.params.id), status: 'approved' }, detailsOnly);
    if (!profile) fail(404, 'This provider is unavailable.');
    const reviews = await store.find('reviews', { providerId: profile._id }, { sort: { createdAt: -1 } });
    const view = reviews.map(({ _id, rating, comment, createdAt, author }) => ({ id: _id, rating, comment, createdAt, author }));
    res.json(reviewsOnly ? { reviews: view } : { provider: providerView(profile, reviews), reviews: view });
  }

  router.get('/:id/reviews', (req, res) => publicProfile(req, res, true));
  router.get('/:id', (req, res) => publicProfile(req, res));
  return router;
}
