import React, { useState } from 'react';
import { CalendarDays, Check, ClipboardList, Clock3, FileText, History, House, Inbox, MapPin, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { professionName, professions, serviceName, visitLocalParts } from '../../shared/catalog.js';
import { AvailabilityEditor } from './availability-editor.jsx';
import { api, useResource } from './api.js';
import { ServiceManager } from './service-manager.jsx';
import { useSession } from './session.jsx';
import { Avatar, Empty, ErrorMessage, money, Resource, StatGrid, Status, visitDate, VisitWhen } from './ui.jsx';

function filePath(providerId, documentId) {
  return `/api/v1/providers/${providerId}/documents/${documentId}`;
}

function ProviderBooking({ booking, reload }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function act(action) {
    setBusy(true);
    setError('');
    try {
      await api(`/bookings/${booking.id}/${action}`, { method: 'PATCH' });
      reload();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <article className="card card-pad stack-sm">
    <div className="split"><div className="profile-line"><Avatar name={booking.patientName} size="small" />
      <div><h3>{booking.patientName}</h3><p className="muted">{serviceName(booking.service)}</p></div></div><Status status={booking.status} /></div>
    <div className="button-row muted"><VisitWhen time={booking.scheduledAt} /><strong>{money(booking.price)}</strong></div>
    {booking.address && <p className="muted inline"><MapPin size={16} />{booking.address}</p>}
    {booking.notes && <p className="muted">{booking.notes}</p>}
    {booking.status === 'requested' && <div className="button-row">
      <button className="button" onClick={() => act('accept')} disabled={busy}>Accept</button>
      <button className="button secondary" onClick={() => act('decline')} disabled={busy}>Decline</button>
    </div>}
    {booking.status === 'accepted' && <button className="button fit" onClick={() => act('complete')} disabled={busy}>Mark completed</button>}
    {booking.status === 'completed' && <div className="notice split"><span>Commission ({booking.commissionRate}%) {money(booking.commission)}</span>
      <strong>You earn {money(booking.price - booking.commission)}</strong></div>}
    <ErrorMessage>{error}</ErrorMessage>
  </article>;
}

function Credentials({ profile, onChange }) {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function upload(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    const replace = body.get('replace');
    body.delete('replace');
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const data = await api(`/providers/me/documents${replace ? `?replace=${replace}` : ''}`, { method: 'POST', body });
      form.reset();
      onChange(data.provider);
      setNotice('Credential uploaded and sent for verification.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <section id="provider-credentials" className="card card-pad stack-sm">
    <h2>Credentials</h2>
    <p className="muted">Visible only to you and admins.</p>
    {profile?.documents.length ? <ul className="file-list">{profile.documents.map((file) => <li key={file.id}>
      <a className="inline" href={filePath(profile.id, file.id)}><FileText size={16} />{file.name}</a>
    </li>)}</ul> : <p className="muted">No documents uploaded.</p>}
    {profile ? <form className="stack-xs" onSubmit={upload}>
      <label>Credential file<input type="file" accept=".pdf,.png,.jpg,.jpeg" name="file" required />
        <small>PDF, PNG or JPEG. Up to 2 MB each.</small></label>
      {profile.documents.length > 0 && <label>Upload option<select name="replace" defaultValue={profile.documents.length < 4 ? '' : profile.documents[0].id}>
        {profile.documents.length < 4 && <option value="">Add a new document</option>}
        {profile.documents.map((file) => <option key={file.id} value={file.id}>Replace {file.name}</option>)}</select></label>}
      <button className="button secondary fit" disabled={busy}>{busy ? 'Uploading…' : 'Upload document'}</button>
      {notice && <p className="notice" role="status">{notice}</p>}
      <ErrorMessage>{error}</ErrorMessage>
    </form> : <p className="muted">Save your profile to upload credentials.</p>}
  </section>;
}

function ProfileEditor({ profile, onChange, manageServices }) {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await api('/providers/me', { method: 'PUT', body });
      onChange(data.provider);
      setNotice('Profile saved.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <section className="card card-pad stack-sm">
    <div className="split"><h2>Public profile</h2>{profile?.status === 'approved' &&
      <Link to={`/providers/${profile.id}`}>View public profile</Link>}</div>
    {profile?.verificationNote && <p className="notice">Verification note · {profile.verificationNote}</p>}
    <form className="stack-sm" onSubmit={save}>
      <div className="form-row">
        <label>Profession<select name="profession" defaultValue={profile?.profession ?? ''} required>
          <option value="" disabled>Choose your profession</option>
          {professions.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select></label>
        <label>Professional title<input name="title" defaultValue={profile?.title} placeholder="General Practitioner" minLength="2" maxLength="80" required /></label>
      </div>
      <label>City<input name="city" defaultValue={profile?.city} minLength="2" maxLength="80" required /></label>
      <label>Service area<input name="serviceArea" defaultValue={profile?.serviceArea} maxLength="160" placeholder="Neighborhoods you visit" /></label>
      <label>Bio<textarea name="bio" rows={4} defaultValue={profile?.bio} minLength="15" maxLength="1200" required /></label>
      <p className="field-hint">Changes to your public profile or credentials require verification.</p>
      <ErrorMessage>{error}</ErrorMessage>
      {notice && <p className="notice" role="status">{notice}</p>}
      <button className="button fit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
    </form>
    {profile && <button className="button secondary fit" type="button" onClick={manageServices}>Manage services</button>}
  </section>;
}

const workspaceTabs = [
  ['services', 'Manage services', ClipboardList], ['requests', 'Requests', Inbox], ['schedule', 'Schedule', CalendarDays],
  ['availability', 'Availability', Clock3], ['history', 'Visit history', History], ['profile', 'Profile and credentials', ShieldCheck],
];

function PublishingChecklist({ profile, goTo, openCredentials }) {
  const verified = profile?.status === 'approved';
  const hasCredentials = verified || Boolean(profile?.documents.length);
  const liveServices = verified ? profile.services.length : 0;
  const offerings = profile?.offerings.length ?? 0;
  return <aside className="card card-pad stack-sm publishing-checklist" aria-labelledby="publishing-title">
    <h2 id="publishing-title">Publishing checklist</h2>
    <ul>
      <li>
        <span className={`checklist-icon${profile ? ' is-complete' : ''}`}>{profile ? <Check size={15} /> : <House size={15} />}</span>
        <div>
          <button type="button" className="action-link" onClick={() => goTo('profile')}>Provider profile</button>
          <p className="muted">{profile ? 'Profile saved' : 'Add your profession and service area'}</p>
        </div>
      </li>
      <li>
        <span className={`checklist-icon${verified ? ' is-complete' : ''}`}>{verified ? <Check size={15} /> : <ShieldCheck size={15} />}</span>
        <div>
          <button type="button" className="action-link" onClick={openCredentials}>Credentials</button>
          <p className="muted">{verified ? 'Verified' : profile?.status === 'rejected' ? 'Changes requested' :
            hasCredentials ? 'Submitted for review' : 'Upload your credentials'}</p>
        </div>
      </li>
      <li>
        <span className={`checklist-icon${liveServices ? ' is-complete' : ''}`}>{liveServices ? <Check size={15} /> : <ClipboardList size={15} />}</span>
        <div>
          <button type="button" className="action-link" onClick={() => goTo('services')}>Service listings</button>
          <p className="muted">{liveServices ? `${liveServices} published` : offerings ? 'Check listing status' : 'Add your first service'}</p>
        </div>
      </li>
    </ul>
    {verified && <Link className="button secondary" to={`/providers/${profile.id}`}>View public profile</Link>}
  </aside>;
}

function ProviderWorkspace({ profile, setProfile, bookingsResource }) {
  const { user } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const chosenTab = workspaceTabs.find(([id]) => id === params.get('tab'));
  const tab = chosenTab?.[0] ?? (!profile ? 'profile' : profile.profession === 'doctor' ? 'services' : 'requests');
  const tabName = workspaceTabs.find(([id]) => id === tab)[1];
  const [date, setDate] = useState('');
  const bookings = bookingsResource.data?.bookings ?? [];
  const requests = bookings.filter(({ status }) => status === 'requested');
  const accepted = bookings.filter(({ status }) => status === 'accepted');
  const completed = bookings.filter(({ status }) => status === 'completed');
  const earnings = completed.reduce((total, booking) => total + Math.round((booking.price - booking.commission) * 100), 0) / 100;
  const scheduled = accepted.filter((booking) => !date || visitLocalParts(new Date(booking.scheduledAt)).date === date)
    .sort((first, second) => first.scheduledAt.localeCompare(second.scheduledAt));
  const visitTab = ['requests', 'schedule', 'history'].includes(tab);
  const goTo = (next) => setParams({ tab: next });
  const activeBookings = tab === 'schedule' ? scheduled : tab === 'history' ? bookings.filter(({ status }) =>
    ['completed', 'declined', 'cancelled'].includes(status)) : requests;

  return <div className="workspace-layout">
    <aside className="card workspace-sidebar">
      <div className="workspace-identity">
        <div className="profile-line"><Avatar name={profile?.name ?? user.name} size="small" /><div>
          <p className="workspace-account">{profile?.name ?? user.name}</p>
          <p className="muted workspace-role">{profile?.title ?? 'Provider workspace'}</p>
        </div></div>
        {profile && <Status status={profile.status} />}
      </div>
      <nav className="workspace-nav" aria-label="Provider workspace">
        {workspaceTabs.map(([id, label, Icon]) => <button key={id} type="button" aria-current={id === tab ? 'page' : undefined}
          onClick={() => goTo(id)}><Icon size={18} aria-hidden="true" />{label}
          {id === 'requests' && requests.length > 0 && <span className="workspace-count">{requests.length}</span>}
        </button>)}
      </nav>
    </aside>
    <div className="workspace-content stack">
      {tab !== 'services' && <h1>{tabName}</h1>}
      {tab === 'services' && <div className="workspace-two-column">
        <ServiceManager profile={profile} onChange={setProfile} createProfile={() => goTo('profile')} />
        <PublishingChecklist profile={profile} goTo={goTo} openCredentials={() => navigate('/provider?tab=profile#provider-credentials')} />
      </div>}
      {tab === 'profile' && <div className="workspace-two-column">
        <ProfileEditor profile={profile} onChange={setProfile} manageServices={() => goTo('services')} />
        <Credentials profile={profile} onChange={setProfile} />
      </div>}
      {tab === 'availability' && <AvailabilityEditor profile={profile} onChange={setProfile} createProfile={() => goTo('profile')} />}
      {visitTab && <Resource resource={bookingsResource}>{() => <>
        <StatGrid items={[
          ['New requests', requests.length], ['Accepted visits', accepted.length],
          ['Completed visits', completed.length], ['Net earnings', money(earnings)],
        ]} />
        {tab === 'schedule' && <div className="card card-pad split">
          <label>Filter by date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <div className="button-row">
            {date && <button className="button secondary fit" onClick={() => setDate('')}>All dates</button>}
            <button className="button secondary fit" onClick={() => goTo('availability')}>Edit availability</button>
          </div>
        </div>}
        {activeBookings.length ? <div className="stack-sm">{activeBookings.map((booking) =>
          <ProviderBooking key={booking.id} booking={booking} reload={bookingsResource.reload} />)}</div> :
          <Empty title={{ requests: 'No incoming requests', schedule: 'No accepted visits for this selection',
            history: 'No past visits' }[tab]} icon={CalendarDays}>
            {tab === 'requests' && !profile?.services.length &&
              <button type="button" className="button secondary" onClick={() => goTo('services')}>Manage services</button>}
          </Empty>}
      </>}</Resource>}
    </div>
  </div>;
}

export function ProviderDashboard() {
  const profile = useResource('/providers/me');
  const bookings = useResource('/bookings/mine');
  const [updatedProfile, setUpdatedProfile] = useState(null);
  return <main className="container page workspace-page">
    <Resource resource={profile}>{(own) =>
      <ProviderWorkspace profile={updatedProfile ?? own.provider} setProfile={setUpdatedProfile} bookingsResource={bookings} />
    }</Resource>
  </main>;
}

function VerificationRow({ provider, refresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  async function decide(status) {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/providers/${provider.id}/verify`, { method: 'PATCH', body: { status, note, revision: provider.revision } });
      refresh();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <article className="verification-row stack-sm">
    <div className="profile-line"><Avatar name={provider.name} />
      <div><h3>{provider.name}</h3><p className="muted">{provider.title} · {professionName(provider.profession)} · {provider.city}</p></div></div>
    {provider.offerings.length > 0 && <p>{provider.offerings.map(({ service }) => serviceName(service)).join(', ')}</p>}
    <p className="muted">{provider.bio}</p>
    {provider.documents.length ? <ul className="file-list">{provider.documents.map((file) => <li key={file.id}>
      <a className="inline" href={filePath(provider.id, file.id)}><FileText size={16} />{file.name}</a></li>)}</ul> :
      <p className="muted">Awaiting credentials</p>}
    <label>Verification note <span className="field-hint">(optional)</span>
      <input maxLength="600" value={note} onChange={(event) => setNote(event.target.value)} /></label>
    <div className="button-row">
      <button className="button" disabled={busy || !provider.documents.length} onClick={() => decide('approved')}>Approve</button>
      <button className="button danger" disabled={busy} onClick={() => decide('rejected')}>Reject</button>
    </div>
    <ErrorMessage>{error}</ErrorMessage>
  </article>;
}

function ServiceReviewRow({ review, reload }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { providerId, name, title, profession, documents, revision, offering } = review;
  async function decide(status) {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/providers/${providerId}/services/${offering.service}/verify`, {
        method: 'PATCH', body: { status, revision, note },
      });
      reload();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <article className="verification-row stack-sm">
    <div className="split"><h3>{serviceName(offering.service)}</h3><strong>{money(offering.price)} / visit</strong></div>
    <p className="muted">{name} · {title} · {professionName(profession)}</p>
    {offering.description && <p>{offering.description}</p>}
    {documents.length > 0 && <ul className="file-list">{documents.map((file) => <li key={file.id}>
      <a className="inline" href={filePath(providerId, file.id)}><FileText size={16} />{file.name}</a>
    </li>)}</ul>}
    <label>Review note <span className="field-hint">(optional)</span>
      <input maxLength="600" value={note} onChange={(event) => setNote(event.target.value)} /></label>
    <div className="button-row">
      <button className="button" disabled={busy} onClick={() => decide('approved')}>Approve service</button>
      <button className="button danger" disabled={busy} onClick={() => decide('rejected')}>Request changes</button>
    </div>
    <ErrorMessage>{error}</ErrorMessage>
  </article>;
}

function CommissionSettings({ initial, refresh }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(event) {
    event.preventDefault();
    const rate = Number(new FormData(event.currentTarget).get('rate'));
    setError('');
    setBusy(true);
    try {
      await api('/admin/settings/commission', { method: 'PUT', body: { rate } });
      refresh();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }
  return <section className="card card-pad stack-sm">
    <h2>Commission rate</h2>
    <p className="muted">Applies when a provider completes a visit. Completed bookings keep their recorded rate.</p>
    <form className="stack-sm" onSubmit={save}>
      <label>Rate (percent)<input type="number" name="rate" min="0" max="100" step="0.01" defaultValue={initial} required /></label>
      <ErrorMessage>{error}</ErrorMessage>
      <button className="button fit" disabled={busy}>{busy ? 'Saving…' : 'Save rate'}</button>
    </form>
  </section>;
}

function AdminPayments({ booking, refresh }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function change(event) {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/bookings/${booking.id}/payment`, { method: 'PATCH', body: { paymentStatus: event.target.value } });
      refresh();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }
  return booking.status === 'completed' ? <>
    <select aria-label={`Payment status for ${booking.patientName}'s visit`} value={booking.paymentStatus} disabled={busy} onChange={change}>
      <option value="unpaid">Unpaid</option><option value="paid">Paid</option>
    </select><ErrorMessage>{error}</ErrorMessage>
  </> : <span className="muted">—</span>;
}

function AdminBookings({ bookings, refresh, filter, setFilter }) {
  const filtered = filter ? bookings.filter(({ status }) => status === filter) : bookings;
  return <section className="card card-pad stack-sm">
    <div className="split"><h2>All bookings</h2>
      <label className="inline">Status <select value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">All statuses</option>
        {['requested', 'accepted', 'completed', 'declined', 'cancelled'].map((status) =>
          <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
      </select></label>
    </div>
    {filtered.length ? <div className="table-scroll" tabIndex="0" aria-label="Bookings table">
      <table><thead><tr>{['Patient', 'Provider', 'Service', 'Date', 'Status', 'Price', 'Commission', 'Payment'].map((text) =>
        <th key={text} scope="col">{text}</th>)}</tr></thead>
      <tbody>{filtered.map((booking) => <tr key={booking.id}>
        <td>{booking.patientName}</td><td>{booking.providerName}</td><td>{serviceName(booking.service)}</td>
        <td>{visitDate(booking.scheduledAt)}</td><td><Status status={booking.status} /></td><td>{money(booking.price)}</td>
        <td>{booking.commission == null ? '—' : money(booking.commission)}</td>
        <td><AdminPayments booking={booking} refresh={refresh} /></td>
      </tr>)}</tbody></table>
    </div> : <Empty title="No bookings match this selection" icon={CalendarDays} />}
  </section>;
}

export function AdminDashboard() {
  const stats = useResource('/admin/stats');
  const queue = useResource('/admin/providers?status=pending');
  const services = useResource('/admin/services');
  const bookings = useResource('/admin/bookings');
  const [bookingFilter, setBookingFilter] = useState('');
  return <main className="container page">
    <h1>Overview</h1>
    <Resource resource={stats}>{(data) => <StatGrid items={[
      ['Total bookings', data.bookingCount], ['Completed visits', data.completedCount],
      ['Pending verifications', data.pendingCount], ['Commission recorded', money(data.commissionTotal)],
    ]} />}</Resource>
    <div className="dashboard-grid">
      <section className="card card-pad stack-sm">
        <div className="split"><h2>Pending verifications</h2>
          {queue.data && <span className="tag">{queue.data.providers.length} waiting</span>}</div>
        <Resource resource={queue}>{({ providers }) => providers.length ? providers.map((provider) =>
          <VerificationRow key={provider.id} provider={provider} refresh={() => { queue.reload(); stats.reload(); services.reload(); }} />) :
          <Empty title="Verification queue is clear" icon={ShieldCheck} />}</Resource>
      </section>
      <Resource resource={stats}>{(data) => <CommissionSettings initial={data.commissionRate} refresh={stats.reload} />}</Resource>
    </div>
    <section className="card card-pad stack-sm">
      <div className="split"><h2>Services awaiting review</h2>
        {services.data && <span className="tag">{services.data.reviews.length} waiting</span>}</div>
      <Resource resource={services}>{({ reviews }) => reviews.length ? reviews.map((review) =>
        <ServiceReviewRow key={`${review.providerId}:${review.offering.service}`} review={review} reload={services.reload} />) :
        <Empty title="All submitted services have been reviewed" icon={ShieldCheck} />}</Resource>
    </section>
    <Resource resource={bookings}>{(data) => <AdminBookings bookings={data.bookings} refresh={bookings.reload}
      filter={bookingFilter} setFilter={setBookingFilter} />}</Resource>
  </main>;
}
