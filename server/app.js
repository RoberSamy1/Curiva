import { resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import multer from 'multer';
import { createAuth } from './auth.js';
import { adminRouter } from './admin.js';
import { bookingRouter, defaultCommissionRate, settingsId } from './bookings.js';
import { providerRouter } from './providers.js';
import { favoritesRouter } from './favorites.js';

export async function createApp({ store, secret, production = false, demo = false, notify = async () => {}, disableRateLimit = false }) {
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET must be at least 32 bytes.');
  await store.ensure('settings', { _id: settingsId, rate: defaultCommissionRate });
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: production ? undefined : false, strictTransportSecurity: production ? undefined : false }));
  app.use('/api/v1', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('origin');
    if (origin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const ownOrigin = process.env.APP_ORIGIN ?? `${req.protocol}://${req.get('host')}`;
      if (origin !== ownOrigin) return res.status(403).json({ error: 'Request origin is not allowed.' });
    }
    next();
  });
  app.use('/api/v1', express.json({ limit: '32kb' }), cookieParser());

  const { router, authenticate } = createAuth(store, { secret, production, demo, disableRateLimit });
  app.get('/api/v1/config', (_req, res) => res.json({ demo }));
  app.use('/api/v1/auth', router);
  app.use('/api/v1/providers', providerRouter(store, authenticate));
  app.use('/api/v1/bookings', bookingRouter(store, authenticate, notify));
  app.use('/api/v1/favorites', favoritesRouter(store, authenticate));
  app.use('/api/v1/admin', adminRouter(store, authenticate));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'This endpoint could not be found.' }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Files must be 2 MB or smaller.' : 'Upload one credential file at a time.' });
    }
    if (error.code === 11000) return res.status(409).json({ error: 'This record already exists.' });
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error('Curiva request failed', error.code ?? error.name);
    const message = error.type === 'entity.parse.failed' ? 'Enter valid JSON.' : error.message;
    res.status(status).json({ error: status === 500 ? 'Something went wrong. Please try again.' : message });
  });
  return app;
}

export function serveBuild(app) {
  const directory = resolve('dist');
  app.use(express.static(directory));
  app.get('/{*path}', (_req, res) => res.sendFile(resolve(directory, 'index.html')));
}
