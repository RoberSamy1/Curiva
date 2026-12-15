import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { demoAccounts } from '../shared/demo-accounts.js';
import { choice, emailAddress, fail, optional, passwordValue, string } from './validation.js';

const dummyHash = bcrypt.hashSync(randomUUID(), 12);
const sessionName = 'curiva_session';
const sessionAge = 8 * 60 * 60;
const issuer = 'curiva';

export const publicUser = ({ _id, name, email, role }) => ({ id: _id, name, email, role });

export async function createUser(store, { name, email, password, role, phone = '' }) {
  const user = {
    _id: randomUUID(),
    name: string(name, 'Full name', 2, 100),
    email: emailAddress(email),
    phone: optional(phone, 'Phone', 30),
    role: choice(role, 'account type', ['patient', 'provider', 'admin']),
    passwordHash: await bcrypt.hash(passwordValue(password), 12),
  };
  await store.insert('users', user);
  return user;
}

export function createAuth(store, { secret, production, demo, disableRateLimit }) {
  const router = Router();
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' };
  const limiter = disableRateLimit ? (_req, _res, next) => next() : rateLimit({
    windowMs: 15 * 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: 'Too many attempts. Try again in a few minutes.' },
  });

  function authenticate(...roles) {
    return async (req, _res, next) => {
      try {
        const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1] ?? req.cookies[sessionName];
        const { sub } = jwt.verify(token, secret, { algorithms: ['HS256'], issuer });
        req.user = await store.one('users', { _id: sub }, { projection: { passwordHash: 0 } });
      } catch (error) {
        if (!(error instanceof jwt.JsonWebTokenError)) throw error;
      }
      if (!req.user) fail(401, 'Sign in to continue.');
      if (roles.length && !roles.includes(req.user.role)) fail(403, 'Your account cannot take this action.');
      next();
    };
  }

  function session(res, user, status = 200) {
    const token = jwt.sign({}, secret, { algorithm: 'HS256', issuer, subject: user._id, expiresIn: sessionAge });
    return res.cookie(sessionName, token, { ...cookieOptions, maxAge: sessionAge * 1_000 })
      .status(status).json({ user: publicUser(user) });
  }

  router.post('/register', limiter, async (req, res) => {
    const body = req.body ?? {};
    choice(body.role, 'account type', ['patient', 'provider']);
    const user = await createUser(store, body);
    session(res, user, 201);
  });

  router.post('/login', limiter, async (req, res) => {
    const email = emailAddress(req.body?.email);
    const password = passwordValue(req.body?.password, 1);
    const user = await store.one('users', { email });
    const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
    if (!user || !valid) fail(401, 'Email or password is incorrect.');
    session(res, user);
  });

  if (demo && !production) {
    router.post('/demo', limiter, async (req, res) => {
      if (!['127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
          !['127.0.0.1', 'localhost'].includes(req.hostname)) {
        fail(404, 'This endpoint could not be found.');
      }
      const account = demoAccounts.find(({ id }) => id === req.body?.accountId);
      if (!account) fail(400, 'Choose one of the sample accounts.');
      const user = await store.one('users', { _id: account.id, email: account.email, role: account.role }, {
        projection: { passwordHash: 0 },
      });
      if (!user) fail(404, 'This sample account is unavailable.');
      session(res, user);
    });
  }

  router.get('/me', authenticate(), (req, res) => res.json({ user: publicUser(req.user) }));
  router.post('/logout', (_req, res) => res.clearCookie(sessionName, cookieOptions).status(204).end());
  return { router, authenticate };
}
