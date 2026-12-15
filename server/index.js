import { createApp, serveBuild } from './app.js';
import { bookingMailer } from './email.js';
import { mongoStore } from './store.js';

const store = await mongoStore(process.env.MONGODB_URI);
const production = process.env.NODE_ENV === 'production';
try {
  const app = await createApp({ store, secret: process.env.JWT_SECRET, production, notify: bookingMailer(store) });
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  if (production || process.argv.includes('--static')) {
    serveBuild(app);
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ configLoader: 'native', server: { middlewareMode: true } });
    app.use(vite.middlewares);
  }
  const port = Number(process.env.PORT ?? 3000);
  const server = app.listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`Curiva listening on port ${port}`));
  server.on('error', async (error) => {
    console.error(error);
    await store.close();
    process.exitCode = 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(async () => {
      await store.close();
      process.exit(0);
    }));
  }
} catch (error) {
  await store.close();
  throw error;
}
