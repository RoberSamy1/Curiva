import React from 'react';
import { CalendarDays, Heart, MapPin, ShieldCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { SaveProviderButton, useFavorites } from './favorites.jsx';
import { Avatar, Empty, money, providerPrice, Rating, Resource, ServiceTags } from './ui.jsx';

export function ProviderCard({ provider, index = 0, service }) {
  const location = useLocation();
  const returnTo = location.pathname === '/' ? '/#providers' : location.pathname + location.search;
  const profilePath = `/providers/${provider.id}${service ? `?service=${encodeURIComponent(service)}` : ''}`;
  const price = providerPrice(provider, service);
  const startingPrice = !service && new Set(provider.offerings?.map((row) => row.price)).size > 1;
  return <article className="card provider-card">
    <div className="provider-card-heading">
      <div className="profile-line">
        <Avatar name={provider.name} tone={['teal', 'green', 'blue'][index % 3]} />
        <div><h3>{provider.name}</h3><p className="muted provider-title">{provider.title}</p></div>
      </div>
      <SaveProviderButton id={provider.id} name={provider.name} compact />
    </div>
    <div className="split provider-rating"><Rating {...provider} />
      <span className="inline verified"><ShieldCheck size={17} aria-hidden="true" />Verified</span></div>
    <ServiceTags ids={provider.services} />
    <div className="split muted"><span className="inline"><MapPin size={16} />{provider.city}</span>
      <span className="inline field-hint"><CalendarDays size={16} aria-hidden="true" />
        {provider.hasAvailability ? 'Scheduled times' : 'Request a time'}</span></div>
    <div className="split provider-price"><div>{price == null ? <span className="muted">No services listed</span> :
      <>{startingPrice && <span className="muted">From </span>}<strong>{money(price)}</strong><span className="muted"> / visit</span></>}</div>
      <Link className="button secondary" to={profilePath} state={{ returnTo }}>
        View profile<span className="sr-only"> for {provider.name}</span></Link></div>
  </article>;
}

export function SavedProviders() {
  const resource = useFavorites();
  return <main className="container page">
    <div className="split"><h1>Saved providers</h1><Link className="button" to="/find-care">Find care</Link></div>
    <Resource resource={resource}>{({ favorites }) => favorites.length ? <div className="grid-three">
      {favorites.map(({ provider, providerId, name }, index) => provider ?
        <ProviderCard key={providerId} provider={provider} index={index} /> :
        <article key={providerId} className="card card-pad stack-sm">
          <h2>{name}</h2><p className="muted">This provider’s profile is currently unavailable.</p>
          <SaveProviderButton id={providerId} name={name} /></article>)}
    </div> : <Empty title="No saved providers yet" icon={Heart}>
      <p className="muted">Save providers you’d like to come back to.</p>
      <Link to="/find-care">Browse verified providers</Link>
    </Empty>}</Resource>
  </main>;
}
