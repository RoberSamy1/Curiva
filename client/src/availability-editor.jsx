import React, { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { hourLabel, visitLengthMinutes, weekdays } from '../../shared/availability.js';
import { api } from './api.js';
import { Empty, ErrorMessage } from './ui.jsx';

function HourSelect({ value, onChange, start, label }) {
  return <select aria-label={label} value={value} onChange={(event) => onChange(Number(event.target.value))}>
    {Array.from({ length: 24 }, (_, index) => index + start).map((hour) =>
      <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
  </select>;
}

export function AvailabilityEditor({ profile, onChange, createProfile }) {
  const [enabled, setEnabled] = useState(Array.isArray(profile?.availability));
  const [days, setDays] = useState(() => weekdays.map(([day]) => {
    const existing = profile?.availability?.find((range) => range.day === day);
    return existing ? { ...existing, open: true } :
      { day, start: 9, end: 17, open: !profile?.hasAvailability && day < 5 };
  }));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function edit(day, fields) {
    setDays((previous) => previous.map((row) => row.day === day ? { ...row, ...fields } : row));
    setMessage('');
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    setError('');
    const hours = days.filter(({ open }) => open).map(({ day, start, end }) => ({ day, start, end }));
    const invalid = enabled && hours.find(({ start, end }) => start >= end);
    if (invalid) {
      setError(`Choose a closing time after the opening time for ${weekdays[invalid.day][1]}.`);
      return;
    }
    setBusy(true);
    try {
      const data = await api('/providers/me/availability', { method: 'PUT', body: { availability: enabled ? hours : null } });
      onChange(data.provider);
      setMessage('Availability saved.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (!profile) return <Empty title="Create your provider profile first" icon={CalendarDays}>
    <button className="button" type="button" onClick={createProfile}>Create profile</button></Empty>;

  return <section className="card card-pad stack-sm">
    <h2>Weekly availability</h2>
    <p className="muted">Set the hours patients can request. Each appointment is {visitLengthMinutes} minutes, in Egypt local time.</p>
    <form className="stack-sm" onSubmit={submit}>
      <label className="availability-toggle">
        <input type="checkbox" checked={enabled} onChange={(event) => {
          setEnabled(event.target.checked);
          setMessage('');
          setError('');
        }} />
        Use scheduled appointment times
      </label>
      {enabled ? <fieldset className="availability-days">
        <legend className="sr-only">Weekly opening hours</legend>
        {days.map(({ day, open, start, end }) => {
          const name = weekdays[day][1];
          return <div className="availability-day" key={day}>
            <label className="day-choice"><input type="checkbox" checked={open}
              onChange={(event) => edit(day, { open: event.target.checked })} />{name}</label>
            {open ? <div className="hour-range">
              <HourSelect label={`${name} opens at`} value={start} start={0} onChange={(value) => edit(day, { start: value })} />
              <span className="muted">to</span>
              <HourSelect label={`${name} closes at`} value={end} start={1} onChange={(value) => edit(day, { end: value })} />
            </div> : <span className="muted">Closed</span>}
          </div>;
        })}
      </fieldset> : <p className="notice">Patients can propose a date and time for you to confirm.</p>}
      <p className="field-hint">Updates apply to new requests. Existing requests stay in your dashboard.</p>
      <ErrorMessage>{error}</ErrorMessage>
      {message && <p className="notice" role="status">{message}</p>}
      <button className="button fit" disabled={busy}>{busy ? 'Saving…' : 'Save availability'}</button>
    </form>
  </section>;
}
