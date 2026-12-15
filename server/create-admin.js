import { createUser } from './auth.js';
import { mongoStore } from './store.js';

const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, MONGODB_URI } = process.env;
if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error('Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD before creating an admin.');
}
const store = await mongoStore(MONGODB_URI);
try {
  const user = await createUser(store, {
    name: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD, role: 'admin',
  });
  console.log(`Created Curiva admin ${user.email}`);
} finally {
  await store.close();
}
