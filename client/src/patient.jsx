import React, { useState } from 'react';
import { CalendarDays, Check, Info, MapPin, ShieldCheck, Star } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { serviceName, visitInstant } from '../../shared/catalog.js';
import { api, useResource } from './api.js';
import { SaveProviderButton } from './favorites.jsx';
import { useSession } from './session.jsx';
import { Avatar, Back, Empty, ErrorMessage, money, providerPrice, Rating, Resource, reviewDate, serviceIcons, Status, VisitWhen } from './ui.jsx';
import { useVisitSelection, VisitFields } from './visit-fields.jsx';

function ReviewList({ provider, reviews }) {
  return <section className="stack-sm"><h2>Reviews</h2>
    {reviews.length ? <>
      <div className="card card-pad review-summary">
        <div><strong>{provider.rating.toFixed(1)}</strong><Rating {...provider} /></div>
        <ul className="ratings-breakdown">{[5, 4, 3, 2, 1].map((rating) => {
          const count = reviews.filter((review) => review.rating === rating).length;
          return <li key={rating}><span>{rating} star</span><meter min="0" max={reviews.length} value={count} aria-label={`${rating}-star reviews`} /><span>{count}</span></li>;
        })}</ul>
      </div>
      {reviews.map((review) => <article className="card card-pad stack-xs" key={review.id}>
        <div className="split"><strong>{review.author}</strong><span className="muted">{reviewDate(review.createdAt)}</span></div>
        <span className="review-stars" aria-label={`${review.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, index) =>
          <Star key={index} size={16} fill={index < review.rating ? 'currentColor' : 'none'} aria-hidden="true" />)}</span>
        <p>{review.comment}</p>
      </article>)}
    </> : <div className="card card-pad muted">No reviews yet.</div>}
  </section>;
}

function RequestCard({ provider, visit, canBook }) {
  const navigate = useNavigate();
  if (!provider.services.length) return <aside className="card card-pad stack-sm reserve-card">
    <h2>No visits available</h2><Link to="/find-care">Find another provider</Link>
  </aside>;
  return <aside className="card card-pad stack reserve-card">
    <div className="stack-xs reserve-summary">
      <h2>{canBook ? 'Request a home visit' : 'Home visit pricing'}</h2>
      <p className="muted">{canBook ? serviceName(visit.service) : 'Starting price'}</p>
      <p className="visit-price" aria-live="polite"><strong>{money(providerPrice(provider, canBook ? visit.service : undefined))}</strong>
        <span className="muted"> / visit</span></p>
    </div>
    {canBook && <form className="stack-sm" onSubmit={(event) => {
      event.preventDefault();
      const query = new URLSearchParams(new FormData(event.currentTarget));
      navigate(`/providers/${provider.id}/book?${query}`);
    }}>
      <VisitFields provider={provider} visit={visit} showService={false} />
      <button className="button" disabled={visit.unavailable}>Continue to visit details</button>
    </form>}
    {canBook && <p className="field-hint">Your visit is confirmed when the provider accepts your request.</p>}
  </aside>;
}

function ServiceOptions({ provider, visit, canBook }) {
  return <fieldset className="profile-service-options">
    <legend>{canBook ? 'Choose a service' : 'Services and prices'}</legend>
    {provider.offerings.map((offering) => {
      const Icon = serviceIcons[offering.service];
      const content = <span className="profile-option-body">
        <span className="icon-tile">{Icon && <Icon size={20} aria-hidden="true" />}</span>
        <span className="stack-xs">
          <strong>{serviceName(offering.service)}</strong>
          {offering.description && <span className="muted">{offering.description}</span>}
        </span>
        <span className="profile-option-price">{money(offering.price)}<small className="muted"> / visit</small></span>
        {canBook && <span className="profile-selection-dot" aria-hidden="true">
          {visit.service === offering.service && <Check size={14} strokeWidth={2.5} />}
        </span>}
      </span>;
      return canBook ? <label className="profile-service-choice" key={offering.service}>
        <input type="radio" name="provider-service" value={offering.service} checked={visit.service === offering.service}
          onChange={() => visit.setService(offering.service)} />
        {content}
      </label> : <div className="profile-service-choice" key={offering.service}>{content}</div>;
    })}
  </fieldset>;
}

function ProviderProfileContent({ provider, reviews, selected }) {
  const { user } = useSession();
  const canBook = !user || user.role === 'patient';
  const visit = useVisitSelection(provider, selected);
  return <div className="profile-grid">
    <section className="card card-pad stack-sm profile-overview">
      <div className="profile-line profile-heading"><Avatar name={provider.name} size="large" />
        <div className="stack-xs"><h1>{provider.name}</h1><p className="muted">{provider.title}</p>
          <span className="tag fit"><ShieldCheck size={17} />Verified by Curiva</span></div>
      </div>
      <div className="split">
        <div className="button-row"><Rating {...provider} /><span className="inline muted"><MapPin size={16} />{provider.city}</span></div>
        <SaveProviderButton id={provider.id} name={provider.name} />
      </div>
      {provider.serviceArea && <p className="muted">Service area · {provider.serviceArea}</p>}
      <div className="divider stack-xs"><h2>About</h2><p>{provider.bio}</p></div>
      {provider.offerings.length > 0 && <div className="divider">
        <ServiceOptions provider={provider} visit={visit} canBook={canBook} />
      </div>}
    </section>
    <RequestCard provider={provider} visit={visit} canBook={canBook} />
    <div className="profile-reviews"><ReviewList provider={provider} reviews={reviews} /></div>
  </div>;
}

export function PublicProfile() {
  const { id } = useParams();
  const location = useLocation();
  const [params] = useSearchParams();
  const previous = location.state?.returnTo;
  const returnTo = typeof previous === 'string' && /^(?:\/find-care(?:\?[^#]*)?|\/services\/[a-z-]+|\/saved|\/#providers)$/.test(previous)
    ? previous : '/find-care';
  const result = useResource(`/providers/${encodeURIComponent(id)}`);
  return <main className="container page">
    <Back to={returnTo}>{returnTo === '/saved' ? 'Saved providers' : returnTo.startsWith('/services/') ? 'Service details' : 'Provider results'}</Back>
    <Resource resource={result}>{({ provider, reviews }) =>
      <ProviderProfileContent key={`${provider.id}:${params}`} provider={provider} reviews={reviews} selected={Object.fromEntries(params)} />
    }</Resource>
  </main>;
}

function BookingRequest({ provider, selected }) {
  const navigate = useNavigate();
  const visit = useVisitSelection(provider, selected);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const body = { ...Object.fromEntries(new FormData(event.currentTarget)), providerId: provider.id,
      quotedPrice: providerPrice(provider, visit.service) };
    setBusy(true);
    setError('');
    try {
      await api('/bookings', { method: 'POST', body });
      navigate('/bookings', { state: { created: true }, replace: true });
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409 && visit.managed) visit.resource.reload();
      setBusy(false);
    }
  }
  const scheduledAt = visitInstant(visit.date, visit.time);
  const timeSelected = Boolean(scheduledAt && !visit.unavailable);
  const price = money(providerPrice(provider, visit.service));
  const selection = new URLSearchParams({ service: visit.service });
  if (visit.date) selection.set('date', visit.date);
  if (visit.time) selection.set('time', visit.time);
  return <>
    <Back to={`/providers/${provider.id}?${selection}`}>Provider profile</Back>
    <h1>Request a home visit</h1>
    <ol className="booking-steps" aria-label="Booking progress">
      <li aria-current={timeSelected ? undefined : 'step'}>{timeSelected && <Check size={15} aria-hidden="true" />}Choose your visit</li>
      <li aria-current={timeSelected ? 'step' : undefined}>Confirm details</li>
    </ol>
    <div className="booking-layout">
    <aside className="card card-pad stack-sm booking-side-summary" aria-labelledby="visit-summary">
      <h2 id="visit-summary">Visit summary</h2>
      <div className="profile-line"><Avatar name={provider.name} size="small" />
        <div><strong>{provider.name}</strong><p className="muted">{provider.title} · {provider.city}</p></div></div>
      <div className="divider stack-xs" aria-live="polite">
        <div className="split"><strong>{serviceName(visit.service)}</strong><strong className="summary-price">{price}</strong></div>
        {timeSelected ? <VisitWhen time={scheduledAt} /> : <span className="muted">Choose a date and time</span>}
      </div>
      <p className="notice inline"><Info size={18} /><span>Pay the provider directly. You can cancel until they accept.</span></p>
    </aside>
    <form className="card card-pad stack booking-details" onSubmit={submit}>
      <section className="stack-sm">
        <h2>Service and time</h2>
        <VisitFields provider={provider} visit={visit} />
      </section>
      <section className="divider stack-sm">
        <h2>Home visit details</h2>
        <label>Visit address<textarea name="address" rows="2" minLength="8" maxLength="300" autoComplete="street-address" required
          placeholder="Street, building and apartment" /></label>
        <label><span>Notes for the provider <span className="field-hint">(optional)</span></span>
          <textarea name="notes" rows="3" maxLength="600" placeholder="Landmark, entry instructions or anything helpful for the visit" /></label>
      </section>
      <ErrorMessage>{error}</ErrorMessage>
      <div className="booking-submit divider split">
        <div><span className="muted">Visit price</span><br /><strong>{price}</strong></div>
        <button className="button" disabled={busy || visit.unavailable}>{busy ? 'Sending…' : 'Send booking request'}</button>
      </div>
    </form>
    </div>
  </>;
}

export function BookingForm() {
  const { id } = useParams();
  const result = useResource(`/providers/${encodeURIComponent(id)}`);
  const [params] = useSearchParams();
  return <main className="container page booking-page">
    <Resource resource={result}>{({ provider }) => provider.services.length ?
      <BookingRequest key={provider.id} provider={provider} selected={Object.fromEntries(params)} /> :
      <><Back to={`/providers/${id}`}>Provider profile</Back><h1>Request a home visit</h1>
        <Empty title="This provider has no visits available"><Link to="/find-care">Find another provider</Link></Empty></>}</Resource>
  </main>;
}

export function ReviewForm({ bookingId, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      await api(`/bookings/${bookingId}/review`, { method: 'POST', body: { ...values, rating: Number(values.rating) } });
      onDone();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }
  return <form className="divider stack-sm" onSubmit={submit}>
    <div className="form-row"><label>Rating<select name="rating" defaultValue="5">
      {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} {rating === 1 ? 'star' : 'stars'}</option>)}</select></label></div>
    <label>Review<textarea name="comment" rows={3} minLength="3" maxLength="600" required /></label>
    <ErrorMessage>{error}</ErrorMessage>
    <div className="button-row"><button className="button" disabled={busy}>{busy ? 'Posting…' : 'Post review'}</button>
      <button type="button" className="button secondary" onClick={() => onDone(false)}>Close</button></div>
  </form>;
}

function PatientBooking({ booking, reload }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState(false);
  async function cancel() {
    setBusy(true);
    setError('');
    try {
      await api(`/bookings/${booking.id}/cancel`, { method: 'PATCH' });
      reload();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <article className="card card-pad stack-sm">
    <div className="split"><div className="profile-line"><Avatar name={booking.providerName} size="small" />
      <div><h3>{booking.providerName}</h3><p className="muted">{serviceName(booking.service)}</p></div></div><Status status={booking.status} /></div>
    <div className="button-row muted"><VisitWhen time={booking.scheduledAt} /><span>{money(booking.price)}</span>
      {booking.status === 'completed' && <Status status={booking.paymentStatus} />}</div>
    <p className="muted inline"><MapPin size={16} />{booking.address}</p>
    {booking.notes && <p className="muted">{booking.notes}</p>}
    {booking.status === 'requested' && <button className="button secondary fit" disabled={busy} onClick={cancel}>Cancel request</button>}
    {booking.status === 'completed' && !booking.reviewed && !review &&
      <button className="button secondary fit" onClick={() => setReview(true)}>Leave a review</button>}
    {booking.reviewed && <span className="inline verified"><Star size={16} />Review submitted</span>}
    {review && <ReviewForm bookingId={booking.id} onDone={(posted) => { setReview(false); if (posted !== false) reload(); }} />}
    <ErrorMessage>{error}</ErrorMessage>
  </article>;
}

export function PatientBookings({ created }) {
  const result = useResource('/bookings/mine');
  const [filter, setFilter] = useState('all');
  return <main className="container page patient-bookings">
    <div className="split"><h1>My bookings</h1><Link className="button" to="/find-care">Find care</Link></div>
    {created && <p className="notice" role="status">Visit requested. You can check the provider’s response here.</p>}
    <Resource resource={result}>{({ bookings }) => {
      if (!bookings.length) return <Empty title="No bookings yet" icon={CalendarDays}><Link to="/find-care">Find a verified provider</Link></Empty>;
      const groups = [
        ['all', 'All', bookings],
        ['requested', 'Awaiting confirmation', bookings.filter(({ status }) => status === 'requested').reverse()],
        ['accepted', 'Confirmed', bookings.filter(({ status }) => status === 'accepted').reverse()],
        ['past', 'History', bookings.filter(({ status }) => ['completed', 'cancelled', 'declined'].includes(status))],
      ];
      const visible = groups.find(([id]) => id === filter)[2];
      return <>
        <div className="tabs" role="group" aria-label="Filter bookings">
          {groups.map(([id, title, rows]) => <button key={id} type="button" aria-pressed={filter === id}
            onClick={() => setFilter(id)}>{title} <span className="tab-count">{rows.length}</span></button>)}
        </div>
        {visible.length ? <div className="stack-sm">{visible.map((booking) =>
          <PatientBooking key={booking.id} booking={booking} reload={result.reload} />)}</div> :
          <Empty title="No bookings in this view" icon={CalendarDays} />}
      </>;
    }}</Resource>
  </main>;
}
