import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useResource } from './api.js';
import { careDirectoryPath, CareSearchForm, ProviderList } from './care-directory.jsx';
import { BookingFAQ, HowItWorks, ServiceCards } from './care-services.jsx';
import { Resource } from './ui.jsx';

export function Home() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const directory = useResource('/providers');
  const previousSearch = careDirectoryPath(Object.fromEntries(params));
  if (previousSearch !== '/find-care') return <Navigate to={previousSearch} replace />;

  return <main>
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="container landing-hero-grid">
        <div className="landing-copy">
          <span className="landing-trust inline"><ShieldCheck size={18} aria-hidden="true" />Credential-checked providers</span>
          <h1 id="landing-title">Trusted care,<br /><em>right at home.</em></h1>
          <p>Book home visits with verified doctors, nurses, and physiotherapists. Compare services, prices, and available times.</p>
          <Link className="landing-service-link" to="/services">Explore home care services</Link>
        </div>
        <div className="landing-photo">
          <img src="/images/home-visit.jpg" width="1536" height="1024" fetchpriority="high"
            alt="A home-care nurse talking with an older woman on her living room sofa" />
        </div>
        <CareSearchForm className="card landing-search" cities={directory.data?.cities ?? []}
          onSearch={(filters) => navigate(careDirectoryPath(filters))} />
      </div>
    </section>

    <section className="container landing-section" aria-labelledby="care-title">
      <div className="split landing-section-heading">
        <h2 id="care-title">Care that comes to you</h2>
        <Link to="/services">All services</Link>
      </div>
      <ServiceCards />
    </section>

    <section id="providers" className="landing-provider-band">
      <div className="container landing-section" aria-labelledby="providers-title">
        <div className="split landing-section-heading">
          <div className="stack-xs">
            <h2 id="providers-title">Meet verified providers</h2>
            <p className="muted">Compare visit prices, read reviews, and save providers for later.</p>
          </div>
          <Link to="/find-care" className="button secondary">Browse all providers</Link>
        </div>
        <Resource resource={directory}>{({ providers }) => <ProviderList providers={providers.slice(0, 3)}
          emptyTitle="No verified providers yet" />}</Resource>
      </div>
    </section>

    <HowItWorks />
    <BookingFAQ />
  </main>;
}
