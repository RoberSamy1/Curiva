import React from 'react';
import { Activity, CalendarCheck, CalendarDays, ChevronLeft, HeartHandshake, Plus, Search, ShieldCheck, Star, Stethoscope } from 'lucide-react';
import { Link } from 'react-router-dom';
import { serviceName, visitTimeZone } from '../../shared/catalog.js';

export const serviceIcons = {
  nursing: Plus, physiotherapy: Activity, 'post-operative': ShieldCheck, 'doctor-visit': Stethoscope,
  'doctor-follow-up': CalendarCheck, 'older-adult-care': HeartHandshake,
};
export const money = (value) => `EGP ${new Intl.NumberFormat('en-EG', { maximumFractionDigits: 2 }).format(value)}`;
export const providerPrice = (provider, service) => provider.offerings?.find((offering) => offering.service === service)?.price ?? provider.price;
export const visitDate = (value) => new Intl.DateTimeFormat('en-GB', {
  timeZone: visitTimeZone, dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(value));
export const reviewDate = (value) => new Intl.DateTimeFormat('en-GB', {
  timeZone: visitTimeZone, dateStyle: 'medium',
}).format(new Date(value));

export function Brand({ admin }) {
  return <Link className="brand" to="/"><span className="brand-mark"><Plus size={23} strokeWidth={3} /></span>Curiva
    {admin && <small>Admin</small>}</Link>;
}

export function Avatar({ name, size = 'medium', tone = 'teal' }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('').toUpperCase();
  return <span aria-hidden="true" className={`avatar avatar-${size} avatar-${tone}`}>{initials}</span>;
}

export function Back({ to = '/', children = 'Find care' }) {
  return <Link className="back-link" to={to}><ChevronLeft size={18} />{children}</Link>;
}

export function Status({ status }) {
  const label = { pending: 'Pending verification', approved: 'Profile approved', rejected: 'Changes requested' }[status] ?? status;
  return <span className={`status status-${status}`}>{label}</span>;
}

export function ErrorMessage({ children }) {
  return children ? <p role="alert" className="notice notice-error">{children}</p> : null;
}

export function Empty({ title, children, icon: Icon = Search }) {
  return <div className="empty"><span className="icon-tile"><Icon size={22} /></span><h3>{title}</h3>{children}</div>;
}

export function Resource({ resource, children }) {
  if (resource.loading) return <p className="loading" role="status">Loading…</p>;
  if (resource.error) return <div className="stack-sm"><ErrorMessage>{resource.error}</ErrorMessage>
    <button className="button secondary fit" onClick={resource.reload}>Try again</button></div>;
  return children(resource.data);
}

export function Rating({ rating, reviewCount }) {
  return <span className="inline rating"><Star size={15} fill="currentColor" />
    {rating == null ? <span>New provider</span> : <><strong>{rating.toFixed(1)}</strong>
      <span>({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})</span></>}
  </span>;
}

export function ServiceTags({ ids }) {
  return <div className="tag-group">{ids.map((id) => <span className="tag" key={id}>{serviceName(id)}</span>)}</div>;
}

export function VisitWhen({ time }) {
  return <span className="inline"><CalendarDays size={16} />{visitDate(time)}</span>;
}

export function StatGrid({ items }) {
  return <div className="stats-grid">{items.map(([label, value, note]) => <div className="card stat" key={label}>
    <span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}
  </div>)}</div>;
}
