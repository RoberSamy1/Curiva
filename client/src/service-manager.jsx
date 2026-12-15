import React, { useEffect, useRef, useState } from 'react';
import { Check, ClipboardList, Plus, X } from 'lucide-react';
import { canOfferService, serviceName, services } from '../../shared/catalog.js';
import { api } from './api.js';
import { Empty, ErrorMessage, money, serviceIcons } from './ui.jsx';

const filters = [
  ['all', 'All services'], ['published', 'Published'], ['review', 'In review'],
  ['paused', 'Paused'], ['attention', 'Needs attention'],
];

function listingState(profile, offering) {
  if (!canOfferService(profile.profession, offering.service)) {
    return { filter: 'attention', tone: 'rejected', label: 'Profession required' };
  }
  if (offering.status === 'rejected') return { filter: 'attention', tone: 'rejected', label: 'Changes requested' };
  if (offering.status === 'pending' || (offering.enabled && profile.status !== 'approved')) {
    return { filter: 'review', tone: 'pending', label: profile.status === 'approved' ? 'In review' : 'Awaiting profile approval' };
  }
  if (!offering.enabled) return { filter: 'paused', tone: 'paused', label: 'Paused' };
  return { filter: 'published', tone: 'approved', label: 'Published' };
}

function ServiceEditor({ original, options, onSave, onClose }) {
  const dialog = useRef(null);
  const firstField = useRef(null);
  const [service, setService] = useState(original?.service ?? '');
  const [price, setPrice] = useState(original ? String(original.price) : '');
  const [description, setDescription] = useState(original?.description ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const Icon = serviceIcons[service] ?? ClipboardList;
  const published = original?.status === 'approved';
  const numericPrice = Number(price);
  const validPrice = Number.isFinite(numericPrice) && numericPrice >= 1 && numericPrice <= 100_000;

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    firstField.current?.focus();
    return () => { if (modal.open) modal.close(); };
  }, []);

  async function save(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api(`/providers/me/services/${service}`, {
        method: 'PUT', body: { price: numericPrice, description },
      });
      onSave(data.provider, published);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="listing-dialog" aria-labelledby="listing-editor-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={save} className="listing-editor">
      <div className="split editor-heading">
        <h2 id="listing-editor-title">{original ? `Edit ${serviceName(original.service).toLowerCase()}` : 'Add a service'}</h2>
        <button type="button" className="button secondary editor-close" aria-label="Close service editor"
          disabled={busy} onClick={onClose}><X size={19} aria-hidden="true" /></button>
      </div>
      <div className="editor-body">
        <div className="stack-sm">
          {!original && <label>Service category
            <select ref={firstField} name="service" value={service} onChange={(event) => setService(event.target.value)} required>
              <option value="" disabled>Select a category</option>
              {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>}
          <label>Price per visit (EGP)
            <input ref={original ? firstField : undefined} name="price" type="number" inputMode="decimal" min="1" max="100000"
              step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required />
          </label>
          <label htmlFor="listing-description">
            <span>What the visit includes <span className="field-hint">(optional)</span></span>
            <textarea id="listing-description" name="description" rows="3" maxLength="600" value={description}
              onChange={(event) => setDescription(event.target.value)} placeholder="Describe what patients can expect during this visit." />
          </label>
          <span className="field-hint editor-counter">{description.length} / 600 characters</span>
        </div>
        <aside className="listing-preview stack-xs" aria-label="Patient-facing preview">
          <p className="preview-label">Patient view</p>
          <span className="icon-tile"><Icon size={21} aria-hidden="true" /></span>
          <h3>{service ? serviceName(service) : 'Service name'}</h3>
          <p>{validPrice ? <><strong>{money(numericPrice)}</strong><span className="muted"> / visit</span></> :
            <span className="muted">Price per visit</span>}</p>
          {description.trim() && <p className="muted preview-description">{description.trim()}</p>}
        </aside>
      </div>
      <div className="editor-footer stack-xs">
        <ErrorMessage>{error}</ErrorMessage>
        <p className="field-hint">{published ? 'Price changes apply to new requests.' : 'The service appears on your public profile after approval.'}</p>
        <div className="button-row">
          <button className="button" disabled={busy}>{busy ? 'Saving…' : published ? 'Save changes' : 'Submit for review'}</button>
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </form>
  </dialog>;
}

function ServiceRow({ offering, profile, state, onEdit, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const eligible = canOfferService(profile.profession, offering.service);
  const Icon = serviceIcons[offering.service] ?? ClipboardList;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      const data = await api(`/providers/me/services/${offering.service}`, {
        method: 'PATCH', body: { enabled: !offering.enabled },
      });
      onChange(data.provider, offering.enabled ? 'Service paused.' : 'Service resumed.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <article className="listing-row">
    <div className="listing-row-main">
      <span className="icon-tile"><Icon size={20} aria-hidden="true" /></span>
      <div className="stack-xs">
        <h2>{serviceName(offering.service)}</h2>
        {offering.description && <p className="muted">{offering.description}</p>}
        {offering.reviewNote && <p className="notice">Review note · {offering.reviewNote}</p>}
      </div>
      <div className="listing-facts stack-xs">
        <span className={`status status-${state.tone}`}>{state.label}</span>
        <p><strong>{money(offering.price)}</strong><span className="muted"> / visit</span></p>
      </div>
    </div>
    <div className="button-row listing-actions">
      {eligible && <button type="button" className="button secondary" disabled={busy}
        aria-label={`${offering.status === 'rejected' ? 'Edit and resubmit' : 'Edit'} ${serviceName(offering.service)}`}
        onClick={onEdit}>{offering.status === 'rejected' ? 'Edit and resubmit' : 'Edit service'}</button>}
      {offering.status === 'approved' && (eligible || offering.enabled) &&
        <button type="button" className="action-link" disabled={busy} onClick={toggle}
          aria-label={`${offering.enabled ? 'Pause' : 'Resume'} ${serviceName(offering.service)}`}>
          {offering.enabled ? 'Pause listing' : 'Resume listing'}
        </button>}
    </div>
    <ErrorMessage>{error}</ErrorMessage>
  </article>;
}

export function ServiceManager({ profile, onChange, createProfile }) {
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('all');
  const [message, setMessage] = useState('');
  const opener = useRef(null);
  const heading = useRef(null);
  if (!profile) return <section className="stack-sm"><h1>Manage services</h1>
    <Empty title="Create your provider profile first" icon={ClipboardList}>
      <button className="button" onClick={createProfile}>Create profile</button>
    </Empty>
  </section>;

  const options = services.filter(({ id }) => canOfferService(profile.profession, id) &&
    !profile.offerings.some(({ service }) => service === id));
  const selected = profile.offerings.find(({ service }) => service === editing);
  const rows = profile.offerings.map((offering) => ({ offering, state: listingState(profile, offering) }));
  const counts = Map.groupBy(rows, ({ state }) => state.filter);
  const visible = filter === 'all' ? rows : counts.get(filter) ?? [];

  function open(event, value) {
    opener.current = event.currentTarget;
    setMessage('');
    setEditing(value);
  }
  function close() {
    setEditing(null);
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : heading.current)?.focus());
  }
  function change(provider, done) {
    onChange(provider);
    setMessage(done);
  }

  return <section className="stack-sm" aria-labelledby="manage-services-title">
    <div className="split workspace-section-heading">
      <div className="stack-xs">
        <h1 id="manage-services-title" ref={heading} tabIndex={-1}>Manage services</h1>
        <p className="muted">Set prices and manage what patients can book.</p>
      </div>
      {options.length > 0 && <button type="button" className="button" onClick={(event) => open(event, 'new')}>
        <Plus size={18} aria-hidden="true" />Add service</button>}
    </div>
    {profile.status !== 'approved' && <p className="notice">Services can go to review after your provider profile is approved.</p>}
    {message && <p className="notice inline" role="status"><Check size={17} aria-hidden="true" />{message}</p>}
    {rows.length > 0 && <div className="listing-filters" role="group" aria-label="Filter services by status">
      {filters.map(([id, label]) => {
        const count = id === 'all' ? rows.length : counts.get(id)?.length ?? 0;
        if (!count && id !== filter) return null;
        return <button type="button" className="listing-filter" aria-pressed={id === filter} key={id}
          onClick={() => setFilter(id)}>{label}<span>{count}</span></button>;
      })}
    </div>}
    {visible.length ? <div className="card listing-list">
      {visible.map(({ offering, state }) => <ServiceRow key={offering.service} offering={offering} profile={profile}
        state={state} onChange={change} onEdit={(event) => open(event, offering.service)} />)}
    </div> : <Empty title={rows.length ? 'No services in this view' : 'No services added yet'} icon={ClipboardList}>
      {rows.length ? <button type="button" className="button secondary" onClick={() => setFilter('all')}>Show all services</button> :
        <p className="muted">Add a home visit to start building your listing.</p>}
    </Empty>}
    {editing !== null && <ServiceEditor key={editing} original={selected} options={options} onClose={close}
      onSave={(provider, published) => {
        change(provider, published ? 'Service updated.' : 'Service submitted for review.');
        if (!published) setFilter('review');
        close();
      }} />}
  </section>;
}
