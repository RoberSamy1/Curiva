import React from 'react';
import { Search, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { services, serviceName } from '../../shared/catalog.js';
import { useResource } from './api.js';
import { ProviderCard } from './provider-cards.jsx';
import { Back, Empty, providerPrice, Resource } from './ui.jsx';

const filterNames = ['service', 'city', 'minRating'];
const sortOptions = [
  ['rating', 'Highest rated'],
  ['price-low', 'Price: low to high'],
  ['price-high', 'Price: high to low'],
];

export function careDirectoryPath(values = {}) {
  const query = new URLSearchParams();
  for (const key of [...filterNames, 'sort']) {
    const value = values[key]?.trim();
    if (value && !(key === 'sort' && value === 'rating')) query.set(key, value);
  }
  return query.size ? `/find-care?${query}` : '/find-care';
}

export function CareSearchForm({ filters = {}, cities = [], onSearch, className = '' }) {
  return <form className={`care-search ${className}`} aria-label="Find a care provider" onSubmit={(event) => {
    event.preventDefault();
    onSearch(Object.fromEntries(new FormData(event.currentTarget)));
  }}>
    <label>Service<select name="service" defaultValue={filters.service ?? ''}>
      <option value="">All services</option>
      {services.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <label>City<input name="city" placeholder="All cities" defaultValue={filters.city ?? ''} minLength="2"
      maxLength="80" list="service-cities" />
    <datalist id="service-cities">{cities.map((city) => <option key={city} value={city} />)}</datalist></label>
    <label>Min. rating<select name="minRating" defaultValue={filters.minRating ?? ''}>
      <option value="">Any rating</option><option value="4">4.0 and up</option><option value="4.5">4.5 and up</option>
    </select></label>
    <button className="button"><Search size={18} aria-hidden="true" />Find providers</button>
  </form>;
}

export function ProviderList({ providers, emptyTitle, service, children }) {
  return providers.length ? <div className="grid-three">
    {providers.map((provider, index) => <ProviderCard key={provider.id} provider={provider} index={index} service={service} />)}
  </div> : <Empty title={emptyTitle}>{children}</Empty>;
}

export function CareDirectory() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const filters = Object.fromEntries(filterNames.map((key) => [key, params.get(key) ?? '']));
  if (!services.some(({ id }) => id === filters.service)) delete filters.service;
  if (!['4', '4.5'].includes(filters.minRating)) delete filters.minRating;
  const acceptedSort = sortOptions.find(([id]) => id === params.get('sort'));
  const sort = acceptedSort?.[0] ?? sortOptions[0][0];
  const active = Object.entries(filters).filter(([, value]) => value);
  const query = new URLSearchParams(active).toString();
  const resource = useResource(`/providers${query ? `?${query}` : ''}`);
  const filteredBy = {
    service: serviceName(filters.service), city: filters.city,
    minRating: `${filters.minRating}+ rating`,
  };
  function navigateFilters(values) {
    navigate(careDirectoryPath({ sort, ...values }));
  }
  function sortedProviders(providers) {
    if (sort === 'rating') return providers;
    const direction = sort === 'price-low' ? 1 : -1;
    return [...providers].sort((first, second) =>
      (providerPrice(first, filters.service) - providerPrice(second, filters.service)) * direction);
  }

  return <main className="container page directory-page">
    <Back>Home</Back>
    <section className="directory-intro">
      <div className="stack-xs">
        <h1>Find care near you</h1>
        <p className="muted">Compare verified home-care providers by service, city, price and patient reviews.</p>
      </div>
      <CareSearchForm key={query} className="card" filters={filters} cities={resource.data?.cities ?? []} onSearch={navigateFilters} />
    </section>
    <section className="stack-sm" aria-labelledby="directory-results">
      <div className="split directory-toolbar">
        <div className="stack-xs">
          <h2 id="directory-results">{filters.city ? `Providers in ${filters.city}` : 'Verified providers'}</h2>
          {resource.data && <p className="muted" role="status">{resource.data.providers.length}
            {' '}{resource.data.providers.length === 1 ? 'provider' : 'providers'} found</p>}
        </div>
        <label className="directory-sort">Sort by <select value={sort} onChange={(event) =>
          navigateFilters({ ...filters, sort: event.target.value })}>
          {sortOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
      </div>
      {active.length > 0 && <div className="button-row" aria-label="Applied filters">
        {active.map(([key]) => <button key={key} className="filter-chip" type="button"
          aria-label={`Remove filter ${filteredBy[key]}`} onClick={() => navigateFilters({ ...filters, [key]: '' })}>
          {filteredBy[key]}<X size={15} aria-hidden="true" />
        </button>)}
        <Link className="clear-filters" to={careDirectoryPath({ sort })}>Clear all</Link>
      </div>}
      <Resource resource={resource}>{({ providers }) => <ProviderList providers={sortedProviders(providers)} service={filters.service}
        emptyTitle={active.length ? 'No providers match these filters' : 'No verified providers yet'}>
        {active.length > 0 && <Link className="button secondary" to={careDirectoryPath({ sort })}>Clear filters</Link>}
      </ProviderList>}</Resource>
    </section>
  </main>;
}
