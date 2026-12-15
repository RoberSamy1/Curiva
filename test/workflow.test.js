import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { createUser } from '../server/auth.js';
import { localStore, mongoStore } from '../server/store.js';
import { visitInstant, visitLocalParts } from '../shared/catalog.js';

const password = randomBytes(24).toString('hex');

test('Cairo visit times round-trip and invalid dates are rejected', () => {
  assert.equal(visitInstant('2026-12-05', '16:00'), '2026-12-05T14:00:00.000Z');
  assert.equal(visitInstant('2026-02-30', '16:00'), null);
  assert.equal(visitInstant('2026-12-05', '25:00'), null);
});

test('role access, booking workflow and reviewed provider service listings', async (t) => {
  const mongoUri = process.env.CURIVA_TEST_MONGODB_URI;
  const store = mongoUri ? await mongoStore(mongoUri) : await localStore();
  t.after(() => store.close());
  const emails = [];
  const app = await createApp({
    store, secret: randomBytes(48).toString('hex'), disableRateLimit: true,
    notify: async (booking) => { emails.push(booking.status); },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const origin = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { method = 'GET', cookie, body, status = 200 } = {}) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${origin}/api/v1${path}`, {
      method, headers, body: headers['Content-Type'] ? JSON.stringify(body) : body,
    });
    assert.equal(response.status, status, `${method} ${path}: ${response.status === status ? '' : await response.clone().text()}`);
    if (response.headers.get('content-type')?.includes('json')) {
      return { data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
    }
    return { bytes: Buffer.from(await response.arrayBuffer()), headers: response.headers };
  }
  const post = (path, body, cookie, status) => request(path, { method: 'POST', body, cookie, status });
  const patch = (path, cookie, status, body) => request(path, { method: 'PATCH', cookie, status, body });
  await post('/auth/demo', { accountId: '00000000-0000-4000-8000-000000000003' }, null, 404);
  await post('/auth/register', { name: 'Test Admin', email: 'invalid@example.com', role: 'admin', password }, null, 400);
  await createUser(store, { name: 'Test Admin', email: 'admin@example.com', role: 'admin', password });
  const { cookie: admin } = await post('/auth/login', { email: 'admin@example.com', password });
  const { cookie: provider } = await post('/auth/register', {
    name: 'Test Provider', email: 'provider@example.com', role: 'provider', password,
  }, null, 201);
  const { cookie: patient } = await post('/auth/register', {
    name: 'Test Patient', email: 'patient@example.com', role: 'patient', password,
  }, null, 201);
  const { cookie: otherProvider } = await post('/auth/register', {
    name: 'Other Provider', email: 'other@example.com', role: 'provider', password,
  }, null, 201);

  const { data: { provider: profile } } = await request('/providers/me', {
    method: 'PUT', cookie: provider, body: {
      title: 'Registered Nurse', city: 'Cairo', serviceArea: 'Nasr City', services: ['nursing'],
      price: 401.25, bio: 'A fictional provider profile for integration tests.',
    },
  });
  const publicPath = `/providers/${profile.id}`;
  const verifyPath = `/admin${publicPath}/verify`;
  await request(publicPath, { status: 404 });
  await request('/admin/stats', { cookie: provider, status: 403 });
  await patch(verifyPath, admin, 409, { status: 'approved', revision: 0 });

  const invalidFile = new FormData();
  invalidFile.append('file', new Blob(['wrong file type']), 'fake-pdf.pdf');
  await post('/providers/me/documents', invalidFile, provider, 400);
  const form = new FormData();
  const file = '%PDF-1.4\n% Synthetic fixture\n%%EOF\n';
  form.append('file', new Blob([file], { type: 'application/pdf' }), 'example.pdf');
  const { data: { provider: submitted } } = await post('/providers/me/documents', form, provider, 201);
  const fileUrl = `${publicPath}/documents/${submitted.documents[0].id}`;
  await request(fileUrl, { status: 401 });
  await request(fileUrl, { cookie: patient, status: 403 });
  await request(fileUrl, { cookie: otherProvider, status: 404 });
  const ownerDownload = await request(fileUrl, { cookie: provider });
  assert.equal(ownerDownload.bytes.toString(), file);
  assert.match(ownerDownload.headers.get('content-disposition'), /^attachment/);
  assert.equal((await request(fileUrl, { cookie: admin })).bytes.toString(), file);

  await patch(verifyPath, admin, 409, { status: 'approved', revision: 0 });
  await patch(verifyPath, admin, 200, { status: 'approved', revision: 1 });
  const { data: { providers } } = await request('/providers?service=nursing&city=cairo');
  assert.equal(providers[0].id, profile.id);
  assert.ok(!('documents' in providers[0]));

  const { date, time } = visitLocalParts(new Date(Date.now() + 2 * 86_400_000));
  const body = { providerId: profile.id, service: 'nursing', date, time, address: '10 Demo Street, Cairo', notes: 'Use the front entrance.' };
  const [first, second] = await Promise.all([
    post('/bookings', body, patient, 201), post('/bookings', body, patient, 201),
  ]);
  const booking = first.data.booking;
  const secondBooking = second.data.booking;
  const bookingPath = `/bookings/${booking.id}`;
  const { data: { bookings: received } } = await request('/bookings/mine', { cookie: provider });
  assert.equal(received.find(({ id }) => id === booking.id).address, '');

  await patch(`${bookingPath}/accept`, patient, 403);
  await patch(`${bookingPath}/accept`, otherProvider, 404);
  await post(`${bookingPath}/review`, { rating: 5, comment: 'Great visit.' }, patient, 409);
  const { data: accepted } = await patch(`${bookingPath}/accept`, provider);
  assert.equal(accepted.booking.address, body.address);
  await patch(`/bookings/${secondBooking.id}/accept`, provider, 409);
  await patch(`${bookingPath}/cancel`, patient, 409);
  await patch(`/bookings/${secondBooking.id}/cancel`, patient);
  const { data: declined } = await post('/bookings', body, patient, 201);
  await patch(`/bookings/${declined.booking.id}/decline`, provider);
  await patch(`/bookings/${declined.booking.id}/accept`, provider, 409);

  await request('/admin/settings/commission', { method: 'PUT', cookie: admin, body: { rate: 12.5 } });
  const { data: complete } = await patch(`${bookingPath}/complete`, provider);
  assert.equal(complete.booking.commission, 50.16);
  await request('/admin/settings/commission', { method: 'PUT', cookie: admin, body: { rate: 20 } });
  const { data: retried } = await patch(`${bookingPath}/complete`, provider);
  assert.equal(retried.booking.commissionRate, 12.5);
  await patch(`/admin${bookingPath}/payment`, admin, 200, { paymentStatus: 'paid' });
  const review = { rating: 5, comment: 'The visit went well.' };
  await post(`${bookingPath}/review`, review, patient, 201);
  await post(`${bookingPath}/review`, review, patient, 409);
  const { data: { provider: rated } } = await request(publicPath);
  assert.equal(rated.rating, 5);
  const { data: { commissionTotal } } = await request('/admin/stats', { cookie: admin });
  assert.equal(commissionTotal, 50.16);
  assert.deepEqual(emails, ['requested', 'requested', 'accepted', 'cancelled', 'requested', 'declined', 'completed']);

  const favoritePath = `/favorites/${profile.id}`;
  await request('/favorites', { status: 401 });
  await request(favoritePath, { method: 'PUT', cookie: provider, status: 403 });
  await Promise.all(Array.from({ length: 2 }, () => request(favoritePath, { method: 'PUT', cookie: patient, status: 204 })));
  const { data: { favorites: saved } } = await request('/favorites', { cookie: patient });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].provider.name, 'Test Provider');
  assert.equal(saved[0].provider.rating, 5);
  const { cookie: secondPatient } = await post('/auth/register', {
    name: 'Second Patient', email: 'second@example.com', role: 'patient', password,
  }, null, 201);
  assert.deepEqual((await request('/favorites', { cookie: secondPatient })).data.favorites, []);
  await request(favoritePath, { method: 'DELETE', cookie: secondPatient, status: 204 });
  assert.equal((await request('/favorites', { cookie: patient })).data.favorites.length, 1);

  const scheduledDay = visitLocalParts(new Date(Date.now() + 4 * 86_400_000)).date;
  const day = new Date(`${scheduledDay}T00:00:00Z`).getUTCDay();
  const availabilityPath = `${publicPath}/availability?date=${scheduledDay}`;
  assert.equal((await request(availabilityPath)).data.managed, false);
  const { data: { booking: legacyRequest } } = await post('/bookings',
    { ...body, date: scheduledDay, time: '10:30' }, patient, 201);
  const weekly = (availability, cookie = provider, status = 200) => request('/providers/me/availability', {
    method: 'PUT', body: { availability }, cookie, status,
  });
  await weekly([{ day, start: 13, end: 10 }], provider, 400);
  await weekly([{ day, start: 10, end: 13 }], secondPatient, 403);
  const { data: { provider: configured } } = await weekly([{ day, start: 10, end: 13 }]);
  assert.equal(configured.status, 'approved');
  assert.deepEqual((await request(availabilityPath)).data.times, ['10:00', '11:00', '12:00']);
  await post('/bookings', { ...body, date: scheduledDay, time: '09:00' }, patient, 409);
  const { data: { booking: scheduled } } = await post('/bookings',
    { ...body, date: scheduledDay, time: '10:00' }, secondPatient, 201);
  const concurrent = await Promise.all([legacyRequest, scheduled].map(({ id }) => fetch(`${origin}/api/v1/bookings/${id}/accept`, {
    method: 'PATCH', headers: { Cookie: provider },
  })));
  assert.deepEqual(concurrent.map((response) => response.status).sort(), [200, 409]);
  for (const response of concurrent) await response.arrayBuffer();
  const { data: { times } } = await request(availabilityPath);
  assert.ok(!times.includes('10:00'));
  assert.ok(times.includes('12:00'));
  await post('/bookings', { ...body, date: scheduledDay, time: '10:00' }, patient, 409);
  await weekly(null);
  assert.equal((await request(availabilityPath)).data.managed, false);

  await store.update('providers', { _id: profile.id }, { status: 'pending' });
  const { data: { favorites: unavailable } } = await request('/favorites', { cookie: patient });
  assert.equal(unavailable[0].provider, null);
  await request(favoritePath, { method: 'DELETE', cookie: patient, status: 204 });
  assert.deepEqual((await request('/favorites', { cookie: patient })).data.favorites, []);

  const { cookie: doctor } = await post('/auth/register', {
    name: 'Test Doctor', email: 'doctor@example.com', role: 'provider', password,
  }, null, 201);
  const { data: { provider: doctorProfile } } = await request('/providers/me', {
    method: 'PUT', cookie: doctor, body: {
      profession: 'doctor', title: 'General Practitioner', city: 'Cairo',
      bio: 'A fictional doctor profile for integration tests.',
    },
  });
  const doctorId = doctorProfile.id;
  const doctorPath = `/providers/${doctorId}`;
  const listService = (service, price, cookie = doctor, status = 200) => request(`/providers/me/services/${service}`, {
    method: 'PUT', cookie, status, body: { price, description: 'A sample home consultation.' },
  });
  const doctorQueue = () => request('/admin/services', { cookie: admin });
  const reviewService = (service, status, revision, expectedStatus = 200) =>
    patch(`/admin${doctorPath}/services/${service}/verify`, admin, expectedStatus, { status, revision, note: 'Sample review.' });
  await listService('doctor-visit', 720, patient, 403);
  await listService('doctor-visit', 720, provider, 403);
  await listService('doctor-visit', 0, doctor, 400);
  await listService('doctor-visit', 720);
  await listService('doctor-follow-up', 475);
  assert.equal((await doctorQueue()).data.reviews.length, 0);

  await post('/providers/me/documents', form, doctor, 201);
  const { data: { providers: pendingDoctors } } = await request('/admin/providers?status=pending', { cookie: admin });
  const queuedDoctor = pendingDoctors.find(({ id }) => id === doctorId);
  await patch(`/admin${doctorPath}/verify`, admin, 200, { status: 'approved', revision: queuedDoctor.revision });
  assert.equal((await request('/providers?service=doctor-visit')).data.providers.length, 0);
  await request('/admin/services', { cookie: doctor, status: 403 });
  const { data: { reviews: pendingServices } } = await doctorQueue();
  assert.equal(pendingServices.length, 2);
  const revision = pendingServices[0].revision;
  await reviewService('doctor-visit', 'approved', revision);
  await reviewService('doctor-follow-up', 'rejected', revision, 409);
  await reviewService('doctor-follow-up', 'rejected', (await doctorQueue()).data.reviews[0].revision);

  const { data: { provider: liveDoctor } } = await request(doctorPath);
  assert.deepEqual(liveDoctor.services, ['doctor-visit']);
  assert.equal(liveDoctor.offerings[0].price, 720);
  assert.ok(!('reviewNote' in liveDoctor.offerings[0]));
  const doctorVisit = { ...body, providerId: doctorId, date: scheduledDay, time: '14:00', service: 'doctor-visit' };
  await post('/bookings', { ...doctorVisit, service: 'doctor-follow-up' }, patient, 409);
  await post('/bookings', { ...doctorVisit, quotedPrice: 700 }, patient, 409);
  const { data: { booking: bookedDoctor } } = await post('/bookings', { ...doctorVisit, quotedPrice: 720 }, patient, 201);
  await listService('doctor-visit', 800);
  await listService('doctor-follow-up', 480);
  await reviewService('doctor-follow-up', 'approved', (await doctorQueue()).data.reviews[0].revision);
  const { data: { provider: bothVisits } } = await request(doctorPath);
  assert.deepEqual(bothVisits.offerings.map(({ price }) => price), [800, 480]);
  const { data: { bookings: previousVisits } } = await request('/bookings/mine', { cookie: patient });
  assert.equal(previousVisits.find(({ id }) => id === bookedDoctor.id).price, 720);
  await patch('/providers/me/services/doctor-visit', doctor, 200, { enabled: false });
  assert.equal((await request('/providers?service=doctor-visit')).data.providers.length, 0);
  await post('/bookings', doctorVisit, patient, 409);
  await patch('/providers/me/services/doctor-visit', doctor, 200, { enabled: true });
  assert.equal((await request('/providers?service=doctor-visit')).data.providers[0].id, doctorId);
});
