import React from 'react';
import { CalendarDays, ChevronDown, House, ListChecks, Search, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { services } from '../../shared/catalog.js';
import { useResource } from './api.js';
import { careDirectoryPath, ProviderList } from './care-directory.jsx';
import { Back, Brand, Resource, serviceIcons } from './ui.jsx';
import { useSession } from './session.jsx';

const serviceDetails = {
  nursing: {
    image: 'nursing-care.jpg',
    intro: 'Arrange an in-home visit with a nurse whose services and location match what you’re looking for.',
    questions: ['What kind of home visits do you offer?', 'Can you cover my neighborhood?', 'What should I have ready for the visit?'],
  },
  physiotherapy: {
    image: 'physiotherapy.jpg',
    intro: 'Find a physiotherapist who offers home visits and compare providers whose services fit your movement goals.',
    questions: ['Do you work with people who have similar mobility goals?', 'How much space will we need?', 'What equipment, if any, should I have ready?'],
  },
  'post-operative': {
    image: 'post-operative.jpg',
    intro: 'Find practical in-home support after surgery and check what the provider can cover during a visit.',
    questions: ['What support can you provide during a visit?', 'Can you work with the discharge instructions I received?', 'What should I share in my booking request?'],
  },
  'doctor-visit': {
    heading: 'Doctor home visits',
    intro: 'Choose a verified doctor for an in-person consultation at your home.',
    questions: ['Do you visit my neighborhood?', 'What does your home consultation include?', 'What information should I have ready for the visit?'],
  },
  'doctor-follow-up': {
    heading: 'Doctor follow-up visits',
    intro: 'Arrange a home visit to follow up on a previous consultation or an ongoing care plan.',
    questions: ['Can you follow up on my previous consultation?', 'Should I have any previous visit notes ready?', 'What is included in your follow-up price?'],
  },
  'older-adult-care': {
    intro: 'Compare home-visit providers who offer care tailored to older adults.',
    questions: ['What kind of visits do you offer for older adults?', 'Can a family member be present?', 'What should I share about the home before the visit?'],
  },
};

const questions = [
  ['How are providers verified?', 'Curiva reviews submitted credentials before approving a provider to appear in search. You can also read reviews from patients who completed a visit.'],
  ['When is my visit confirmed?', 'A request becomes confirmed once the provider accepts it. You can check the status in My bookings.'],
  ['Can I cancel a request?', 'You can cancel from My bookings while your request is awaiting confirmation.'],
  ['When do I pay?', 'The provider’s price is shown before you request a visit. You pay the provider directly, and Curiva can record payment after the visit.'],
];

export function ServiceCards() {
  return <div className="grid-three service-grid">
    {services.map(({ id, name, description }) => {
      const Icon = serviceIcons[id];
      return <article className={`card service-tile service-${id}`} key={id}>
        <Link to={`/services/${id}`} aria-labelledby={`service-link-${id}`}>
          {serviceDetails[id].image ? <img src={`/images/${serviceDetails[id].image}`} width="1536" height="1024" alt="" loading="lazy" /> :
            <div className="service-art" aria-hidden="true"><Icon size={52} strokeWidth={1.5} /></div>}
          <div className="service-tile-body">
            <span className="service-icon"><Icon size={22} aria-hidden="true" /></span>
            <h3>{name}</h3>
            <p className="muted">{description}</p>
            <span className="service-tile-link" id={`service-link-${id}`}>Explore {name.toLowerCase()}</span>
          </div>
        </Link>
      </article>;
    })}
  </div>;
}

export function HowItWorks() {
  const steps = [
    [Search, 'Find your provider', 'Compare services, prices and patient reviews to find care that fits.'],
    [CalendarDays, 'Request a home visit', 'Choose or propose a time and share the address for your visit.'],
    [House, 'Get care at home', 'Track confirmation in My bookings and review your visit afterward.'],
  ];
  return <section id="how-it-works" className="workflow-section" aria-labelledby="workflow-title">
    <div className="container landing-section">
      <h2 id="workflow-title">How a home visit works</h2>
      <ol className="workflow-grid">
        {steps.map(([Icon, title, copy]) => <li key={title}>
          <span className="workflow-icon"><Icon size={23} aria-hidden="true" /></span>
          <div className="stack-xs"><h3>{title}</h3><p>{copy}</p></div>
        </li>)}
      </ol>
    </div>
  </section>;
}

export function BookingFAQ() {
  return <section className="container landing-section faq-section" aria-labelledby="faq-title">
    <div className="stack-xs"><h2 id="faq-title">Before you book</h2><p className="muted">Common questions about arranging care through Curiva.</p></div>
    <div className="faq-list">
      {questions.map(([question, answer]) => <details key={question}>
        <summary>{question}<ChevronDown size={19} aria-hidden="true" /></summary>
        <p>{answer}</p>
      </details>)}
    </div>
  </section>;
}

export function ServicesPage() {
  return <main className="container page service-page">
    <Back>Home</Back>
    <section className="catalog-intro stack-sm">
      <h1>Home care services</h1>
      <p className="muted">Explore doctor visits, nursing, physiotherapy and recovery support, then compare verified providers near you.</p>
      <Link className="button fit" to="/find-care">Browse all providers</Link>
    </section>
    <ServiceCards />
  </main>;
}

function ServiceDetail({ service }) {
  const detail = serviceDetails[service.id];
  const Icon = serviceIcons[service.id];
  const resource = useResource(`/providers?service=${service.id}`);
  return <main className="container page service-page">
    <Back to="/services">All services</Back>
    <section className={`service-detail-hero service-${service.id}`}>
      <div className="stack-sm">
        <span className="service-icon"><Icon size={24} aria-hidden="true" /></span>
        <h1>{detail.heading ?? `${service.name} at home`}</h1>
        <p className="muted">{detail.intro}</p>
        <Link className="button fit" to={careDirectoryPath({ service: service.id })}>Find providers by city</Link>
      </div>
      {detail.image ? <img src={`/images/${detail.image}`} alt="" width="1536" height="1024" /> :
        <div className="service-detail-art" aria-hidden="true"><Icon size={96} strokeWidth={1.25} /></div>}
    </section>
    <section className="card card-pad service-prep" aria-labelledby="service-prep-title">
      <div className="stack-xs">
        <span className="icon-tile"><ListChecks size={22} aria-hidden="true" /></span>
        <h2 id="service-prep-title">What to check before a visit</h2>
      </div>
      <ul>{detail.questions.map((question) => <li key={question}>{question}</li>)}</ul>
    </section>
    <section className="stack" aria-labelledby="service-providers">
      <h2 id="service-providers">Verified providers for {service.name.toLowerCase()}</h2>
      <Resource resource={resource}>{({ providers }) => <ProviderList providers={providers} service={service.id}
        emptyTitle="No verified providers for this service yet">
        <Link className="button secondary" to="/find-care">Find another service</Link>
      </ProviderList>}</Resource>
    </section>
  </main>;
}

export function ServicePage() {
  const { serviceId } = useParams();
  const service = services.find(({ id }) => id === serviceId);
  if (!service) return <main className="container page"><h1>Service unavailable</h1><Back to="/services">All services</Back></main>;
  return <ServiceDetail key={serviceId} service={service} />;
}

export function PublicFooter() {
  const { demo, user } = useSession();
  return <footer className="public-footer">
    <div className="container footer-content">
      <div className="stack-xs">
        <Brand />
        <p className="muted">Book home visits with verified care providers.</p>
      </div>
      <nav className="footer-services" aria-label="Care services">
        {services.map(({ id, name }) => <Link key={id} to={`/services/${id}`}>{name}</Link>)}
      </nav>
      <nav aria-label="Curiva links">
        <Link to="/find-care">Find care</Link>
        <Link to="/#how-it-works">How it works</Link>
        {(!user || user.role === 'provider') && <Link to={user ? '/provider' : '/for-providers'}>For providers</Link>}
      </nav>
      {demo && <p className="footer-note inline"><ShieldCheck size={17} aria-hidden="true" />The demo uses fictional providers and prices.</p>}
    </div>
  </footer>;
}
