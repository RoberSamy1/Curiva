import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { bookingWindowDays, calendarDateAfter, hourLabel, visitLengthMinutes } from '../../shared/availability.js';
import { serviceName, visitLocalParts } from '../../shared/catalog.js';
import { useResource } from './api.js';
import { ErrorMessage } from './ui.jsx';

export function useVisitSelection(provider, selected = {}) {
  const today = visitLocalParts(new Date()).date;
  const lastDay = calendarDateAfter(today, bookingWindowDays);
  const managed = provider.hasAvailability;
  const savedDate = calendarDateAfter(selected.date, 0);
  const initialDate = savedDate && savedDate >= today && (!managed || savedDate <= lastDay) ? savedDate : null;
  const [date, setDate] = useState(initialDate ?? (managed ? today : ''));
  const [time, setTime] = useState(initialDate ? selected.time ?? '' : '');
  const [service, setService] = useState(() => provider.services.includes(selected.service) ? selected.service : provider.services[0]);
  const validDay = calendarDateAfter(date, 0) && date >= today && date <= lastDay;
  const path = managed && validDay ? `/providers/${provider.id}/availability?date=${date}` : null;
  const resource = useResource(path);
  const times = resource.data?.times ?? [];
  const unavailable = managed && (!validDay || resource.loading || !times.includes(time));

  function chooseDay(next) {
    setDate(next);
    setTime('');
  }

  return { managed, today, lastDay, date, time, setTime, chooseDay, times, resource, unavailable, service, setService };
}

export function VisitFields({ provider, visit, showService = true }) {
  const { managed, today, lastDay, date, time, setTime, chooseDay, times, resource } = visit;
  return <>
    {showService ? <label>Service<select name="service" value={visit.service} onChange={(event) => visit.setService(event.target.value)}>
      {provider.services.map((service) => <option key={service} value={service}>{serviceName(service)}</option>)}</select></label> :
      <input type="hidden" name="service" value={visit.service} />}
    {managed ? <>
      <div className="visit-date-row">
        <label>Appointment date<input name="date" type="date" min={today} max={lastDay} value={date} required
          onChange={(event) => chooseDay(event.target.value)} /></label>
        <button className="button secondary date-step" type="button" aria-label="Previous day" disabled={!date || date <= today}
          onClick={() => chooseDay(calendarDateAfter(date, -1) ?? today)}><ChevronLeft size={18} /></button>
        <button className="button secondary date-step" type="button" aria-label="Next day" disabled={date >= lastDay}
          onClick={() => chooseDay(calendarDateAfter(date, 1) ?? today)}><ChevronRight size={18} /></button>
      </div>
      <fieldset className="visit-slots">
        <legend>Available times</legend>
        <p className="field-hint">{visitLengthMinutes}-minute visits. Egypt local time.</p>
        {resource.loading && <p className="muted" role="status">Checking appointment times…</p>}
        {resource.error && <div className="stack-xs"><ErrorMessage>{resource.error}</ErrorMessage>
          <button type="button" className="button secondary fit" onClick={resource.reload}>Try again</button></div>}
        {resource.data && (times.length ? <div className="slot-options">
          {times.map((slot) => <label key={slot}>
            <input type="radio" name="time" value={slot} checked={time === slot} required onChange={() => setTime(slot)} />
            <span>{hourLabel(Number(slot.slice(0, 2)))}</span>
          </label>)}</div> : <p className="muted" role="status">No open times on this date.</p>)}
      </fieldset>
    </> : <>
      <div className="form-row">
        <label>Date<input name="date" type="date" min={today} value={date} required
          onChange={(event) => chooseDay(event.target.value)} /></label>
        <label>Preferred time<input name="time" type="time" value={time} required
          onChange={(event) => setTime(event.target.value)} /></label>
      </div>
      <p className="field-hint">Dates and times are local to Egypt.</p>
    </>}
  </>;
}
