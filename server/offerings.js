import { canOfferService, serviceIds } from '../shared/catalog.js';
import { choice, decimal, fail, optional } from './validation.js';

export function providerOfferings(provider) {
  return provider.offerings ?? (provider.services ?? []).map((service) => ({
    service, priceCents: provider.priceCents, description: '', status: 'approved', enabled: true,
  }));
}

export function activeOfferings(provider) {
  return providerOfferings(provider).filter(({ service, status, enabled }) =>
    status === 'approved' && enabled && canOfferService(provider.profession, service));
}

export function viewOffering({ service, priceCents, description, status, enabled, reviewNote }, internal = false) {
  const listing = { service, price: priceCents / 100, description };
  return internal ? { ...listing, status, enabled, reviewNote: reviewNote ?? '' } : listing;
}

export function offeringFields(profession, offerings) {
  const listed = activeOfferings({ profession, offerings });
  return {
    offerings, services: listed.map(({ service }) => service),
    priceCents: listed.length ? Math.min(...listed.map(({ priceCents }) => priceCents)) : 0,
    pendingServices: offerings.filter(({ status, service }) => status === 'pending' && canOfferService(profession, service)).length,
  };
}

export function requireServiceEligibility(profile, service) {
  choice(service, 'service category', serviceIds);
  if (!canOfferService(profile.profession, service)) fail(403, 'Doctor services require a doctor profile.');
}

export function editOffering(profile, service, body) {
  requireServiceEligibility(profile, service);
  const current = providerOfferings(profile);
  const previous = current.find((row) => row.service === service);
  const next = {
    service, priceCents: Math.round(decimal(body?.price, 'Visit price', 1, 100_000) * 100),
    description: optional(body?.description, 'Visit description', 600),
    status: previous?.status === 'approved' ? 'approved' : 'pending',
    enabled: previous?.status === 'approved' ? previous.enabled : true,
    reviewNote: '',
  };
  return previous ? current.map((row) => row.service === service ? next : row) : [...current, next];
}
