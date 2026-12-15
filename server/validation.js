import { Buffer } from 'node:buffer';

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

export function string(value, label, min, max) {
  if (typeof value !== 'string') fail(400, `${label} is required.`);
  const text = value.trim();
  if (text.length < min || text.length > max) fail(400, `${label} must be ${min}–${max} characters.`);
  return text;
}

export function optional(value, label, max) {
  return value == null || value === '' ? '' : string(value, label, 0, max);
}

export function choice(value, label, allowed) {
  if (!allowed.includes(value)) fail(400, `Choose a valid ${label}.`);
  return value;
}

export function decimal(value, label, min, max, places = 2) {
  const step = 10 ** places;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max ||
      Math.abs(value * step - Math.round(value * step)) > 1e-7) {
    fail(400, `${label} must be a number between ${min} and ${max}${places ? ` with up to ${places} decimal places` : ' without decimals'}.`);
  }
  return value;
}

export function emailAddress(value) {
  const email = string(value, 'Email', 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  return email;
}

export function passwordValue(value, min = 10) {
  if (typeof value !== 'string' || value.length < min || Buffer.byteLength(value) > 72) {
    fail(400, `Password must be at least ${min} characters and at most 72 bytes.`);
  }
  return value;
}

export function id(value) {
  if (!/^[a-f0-9-]{36}$/i.test(value ?? '')) fail(404, 'This record could not be found.');
  return value;
}
