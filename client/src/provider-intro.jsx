import React from 'react';
import { BadgeCheck, CalendarDays, ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSession } from './session.jsx';
import { Back } from './ui.jsx';

const steps = [
  [BadgeCheck, 'Create and verify your profile', 'Choose your profession, add your service area, and upload credentials for an admin to review.'],
  [ClipboardList, 'Add the visits you offer', 'Choose a category, set a price per visit, and explain what patients can expect. Submit new categories for review.'],
  [CalendarDays, 'Manage your schedule', 'Set available hours or accept proposed times. Pause services when you need to take a break.'],
];

export function ProviderIntro() {
  const { user } = useSession();
  return <main className="container page service-page">
    <Back>Home</Back>
    <section className="catalog-intro stack-sm">
      <h1>Offer home visits on Curiva</h1>
      <p className="muted">A workspace for doctors, nurses, and physiotherapists to list services, set prices, and manage visits.</p>
      <div className="button-row">
        {user?.role === 'provider' ? <Link className="button" to="/provider">Open provider workspace</Link> :
          !user && <><Link className="button" to="/signup?role=provider">Create a provider account</Link>
            <Link className="button secondary" to="/login?next=%2Fprovider">Log in</Link></>}
      </div>
    </section>
    <div className="grid-three">
      {steps.map(([Icon, title, description]) => <section key={title} className="card card-pad stack-xs">
        <span className="icon-tile"><Icon size={23} aria-hidden="true" /></span>
        <h2>{title}</h2><p className="muted">{description}</p>
      </section>)}
    </div>
  </main>;
}
