import { randomBytes } from 'node:crypto';
import { createApp, serveBuild } from './app.js';
import { seedDemo } from './seed.js';
import { localStore } from './store.js';

if (process.env.NODE_ENV === 'production') throw new Error('The sample workspace is for local development.');
const store = await localStore('.data/demo.json');
await seedDemo(store);
const app = await createApp({ store, secret: randomBytes(48).toString('hex'), demo: true });
serveBuild(app);
const port = Number(process.env.PORT ?? 3000);
app.listen(port, '127.0.0.1', () => console.log(`Curiva sample workspace: http://127.0.0.1:${port}`));
