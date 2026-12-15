import React, { createContext, useContext, useState } from 'react';
import { Heart } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { api, useResource } from './api.js';
import { useSession } from './session.jsx';
import { ErrorMessage } from './ui.jsx';

const FavoritesContext = createContext(null);
export const useFavorites = () => useContext(FavoritesContext);

export function FavoritesProvider({ children }) {
  const { user } = useSession();
  const patientId = user?.role === 'patient' ? user.id : '';
  const resource = useResource(patientId ? '/favorites' : null, patientId);
  return <FavoritesContext.Provider value={resource}>{children}</FavoritesContext.Provider>;
}

export function SaveProviderButton({ id, name, compact = false }) {
  const resource = useFavorites();
  const { user, loading } = useSession();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saved = resource.data?.favorites.some(({ providerId }) => providerId === id) ?? false;
  const className = `button secondary save-provider${compact ? ' save-provider-icon' : ''}`;
  const action = saved ? 'Remove from saved' : 'Save provider';
  if (loading || (user && user.role !== 'patient')) return null;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search + location.hash);
    return <Link className={className} aria-label={`Log in to save ${name}`} to={`/login?next=${next}`}>
      <Heart size={18} aria-hidden="true" />{!compact && 'Log in to save'}</Link>;
  }

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      await api(`/favorites/${id}`, { method: saved ? 'DELETE' : 'PUT' });
      resource.reload();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="stack-xs save-control">
    {resource.error ? <button type="button" className={className} aria-label="Retry loading saved providers"
      onClick={resource.reload}><Heart size={18} aria-hidden="true" />{!compact && 'Retry saved providers'}</button> :
      <button type="button" className={className} aria-pressed={saved} aria-label={`Save ${name}`}
        title={action} disabled={busy || resource.loading} onClick={toggle}>
        <Heart size={18} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        {!compact && (saved ? 'Saved' : 'Save provider')}
      </button>}
    <ErrorMessage>{error}</ErrorMessage>
  </div>;
}
