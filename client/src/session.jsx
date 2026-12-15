import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, NavLink, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from './api.js';
import { Avatar, Back, Brand, ErrorMessage } from './ui.jsx';
import { demoAccounts } from '../../shared/demo-accounts.js';

const SessionContext = createContext(null);
export const useSession = () => useContext(SessionContext);
export const roleHome = { patient: '/bookings', provider: '/provider', admin: '/admin' };

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api('/auth/me', { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setUser(data.user); },
      (failure) => { if (!controller.signal.aborted && failure.status !== 401) setError(failure.message); },
    ).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    api('/config', { signal: controller.signal }).then((config) => setDemo(config.demo)).catch(() => {});
    return () => controller.abort();
  }, []);
  async function signIn(action, values) {
    const data = await api(`/auth/${action}`, { method: 'POST', body: values });
    setError('');
    setUser(data.user);
    return data.user;
  }
  async function signOut() {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
  }
  return <SessionContext.Provider value={{ user, loading, demo, error, signIn, signOut }}>{children}</SessionContext.Provider>;
}

export function RequireRole({ role, children }) {
  const { user, loading, error } = useSession();
  const location = useLocation();
  if (loading) return <main className="container page"><p role="status">Loading…</p></main>;
  if (!user && error) return <main className="container page"><ErrorMessage>{error}</ErrorMessage><Back /></main>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`} replace />;
  if (user.role !== role) return <Navigate to={roleHome[user.role]} replace />;
  return children;
}

export function Header() {
  const { user, loading, signOut } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const menuToggle = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const admin = user?.role === 'admin';
  useEffect(() => { setMenuOpen(false); }, [location.pathname, location.hash]);
  async function logout() {
    setBusy(true);
    setError('');
    try {
      await signOut();
      navigate('/');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <header className={`site-header${admin ? ' admin-header' : ''}`}>
    <div className="container nav-wrap" onKeyDown={(event) => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        menuToggle.current?.focus();
      }
    }}>
      <Brand admin={admin} />
      <button type="button" className="button secondary mobile-menu" ref={menuToggle} onClick={() => setMenuOpen(!menuOpen)}
        aria-expanded={menuOpen} aria-controls="site-navigation">
        {menuOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}{menuOpen ? 'Close' : 'Menu'}
      </button>
      <nav id="site-navigation" className="site-navigation" aria-label="Main navigation" data-open={menuOpen}>
        <div className="site-links">
          {!admin && <>
            <NavLink to="/find-care">Find care</NavLink>
            <NavLink to="/services">Services</NavLink>
            {!user && <Link to="/#how-it-works" onClick={() => setMenuOpen(false)}>How it works</Link>}
          </>}
          {user && <NavLink to={roleHome[user.role]}>{({ patient: 'My bookings', provider: 'Provider workspace', admin: 'Overview' })[user.role]}</NavLink>}
          {user?.role === 'patient' && <NavLink to="/saved">Saved providers</NavLink>}
        </div>
        {!loading && <div className="account-links">{user ? <>
          <span className="user-chip"><Avatar name={user.name} size="small" />{user.name}</span>
          <button className="button nav-button secondary" disabled={busy} onClick={logout}>Log out</button>
        </> : <>
          <Link to="/for-providers">For providers</Link>
          <NavLink to="/login">Log in</NavLink>
          <Link className="button nav-button" to="/signup">Sign up</Link>
        </>}</div>}
      </nav>
    </div>
    {error && <div className="container"><ErrorMessage>{error}</ErrorMessage></div>}
  </header>;
}

export function AuthPage({ register = false }) {
  const { signIn, demo, user, loading } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = params.get('next');
  const safeNext = next?.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '';
  const nextQuery = safeNext ? `?next=${encodeURIComponent(safeNext)}` : '';
  if (user && !busy && !loading) return <Navigate replace to={safeNext || roleHome[user.role]} />;

  async function submit(values, action) {
    setBusy(true);
    setError('');
    try {
      const signedIn = await signIn(action, values);
      navigate(safeNext || roleHome[signedIn.role], { replace: true });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <main className="container page auth-page"><Back />
    <section className="card card-pad stack">
      <div className="stack-xs"><h1>{register ? 'Create your account' : 'Welcome back'}</h1>
        <p className="muted">{register ? 'Join Curiva as a patient or home-care provider.' : 'Log in to manage your visits.'}</p></div>
      <form className="stack-sm" onSubmit={(event) => {
        event.preventDefault();
        submit(Object.fromEntries(new FormData(event.currentTarget)), register ? 'register' : 'login');
      }}>
        {register && <label>Full name<input name="name" minLength="2" maxLength="100" autoComplete="name" required /></label>}
        <label>Email address<input name="email" type="email" maxLength="254" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" minLength={register ? 10 : 1}
          autoComplete={register ? 'new-password' : 'current-password'} required />
          {register && <small>Use at least 10 characters.</small>}</label>
        {register && <label>Account type<select name="role" defaultValue={params.get('role') === 'provider' ? 'provider' : 'patient'}>
          <option value="patient">Patient or family member</option><option value="provider">Doctor or care provider</option>
        </select></label>}
        <ErrorMessage>{error}</ErrorMessage>
        <button className="button" disabled={busy}>{busy ? 'Please wait…' : register ? 'Sign up' : 'Log in'}</button>
      </form>
      <p className="muted">{register ? 'Already have an account? ' : 'New to Curiva? '}
        <Link to={(register ? '/login' : '/signup') + nextQuery}>{register ? 'Log in' : 'Sign up'}</Link></p>
      {demo && !register && <div className="demo-options stack-xs"><strong>Try the sample workspace</strong>
        <div className="button-row">{demoAccounts.map((account) => <button className="button secondary" disabled={busy}
          key={account.id} onClick={() => submit({ accountId: account.id }, 'demo')}>{account.label}</button>)}</div>
      </div>}
    </section>
  </main>;
}
