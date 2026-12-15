import { Router } from 'express';
import { detailsOnly, ratedProviders } from './providers.js';
import { fail, id } from './validation.js';

export function favoritesRouter(store, authenticate) {
  const router = Router();
  router.use(authenticate('patient'));
  const key = (patientId, providerId) => `${patientId}:${providerId}`;

  router.get('/', async (req, res) => {
    const favorites = await store.find('favorites', { patientId: req.user._id }, { sort: { savedAt: -1 } });
    const profiles = await store.find('providers', {
      _id: { $in: favorites.map(({ providerId }) => providerId) }, status: 'approved',
    }, detailsOnly);
    const providers = new Map((await ratedProviders(store, profiles)).map((provider) => [provider.id, provider]));
    res.json({ favorites: favorites.map(({ providerId, name }) =>
      ({ providerId, name, provider: providers.get(providerId) ?? null })) });
  });

  router.put('/:id', async (req, res) => {
    const providerId = id(req.params.id);
    const provider = await store.one('providers', { _id: providerId, status: 'approved' }, detailsOnly);
    if (!provider) fail(404, 'This provider is unavailable.');
    const patientId = req.user._id;
    try {
      await store.ensure('favorites', {
        _id: key(patientId, providerId), patientId, providerId, name: provider.name, savedAt: new Date().toISOString(),
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    res.status(204).end();
  });

  router.delete('/:id', async (req, res) => {
    await store.remove('favorites', { _id: key(req.user._id, id(req.params.id)) });
    res.status(204).end();
  });
  return router;
}
