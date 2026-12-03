import type { DeliveryAddress } from '../types';

/**
 * Where BrisketBox delivers: Bengaluru only for now (pincodes starting 560). The server applies
 * the same rule at checkout (backend/services/serviceArea.js); keep the two in step.
 */
export const SERVICE_CITY = 'Bengaluru';

const PREFIXES = String(import.meta.env.VITE_SERVICE_PINCODE_PREFIXES || '560')
  .split(',')
  .map(p => p.trim())
  .filter(p => /^\d{1,6}$/.test(p));

const CITY_NAMES = /\b(bengaluru|bangalore|bengalooru|blr)\b/i;

export const isServicePincode = (pin?: string | null) => {
  const clean = String(pin || '').replace(/\D/g, '');
  return clean.length === 6 && (PREFIXES.length ? PREFIXES : ['560']).some(p => clean.startsWith(p));
};

export const isServiceCityName = (city?: string | null) => CITY_NAMES.test(String(city || ''));

export type AreaStatus = 'serviceable' | 'not_serviceable' | 'unknown';

/** The chosen address decides (by pincode, else its city); otherwise the chosen city. */
export function areaStatus(address: DeliveryAddress | null | undefined, selectedCity?: string | null): AreaStatus {
  if (address) {
    if (String(address.pincode || '').replace(/\D/g, '').length === 6) {
      return isServicePincode(address.pincode) ? 'serviceable' : 'not_serviceable';
    }
    if (address.city) return isServiceCityName(address.city) ? 'serviceable' : 'not_serviceable';
  }
  if (selectedCity && selectedCity.trim()) {
    return isServiceCityName(selectedCity) ? 'serviceable' : 'not_serviceable';
  }
  return 'unknown';
}

export const NOT_SERVICEABLE_MESSAGE = `Sorry, we don't deliver to this location yet. BrisketBox currently delivers only in ${SERVICE_CITY}.`;
