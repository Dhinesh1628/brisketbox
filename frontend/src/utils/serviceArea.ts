import type { DeliveryAddress } from '../types';

/**
 * Where BrisketBox delivers. The server applies the same rule at checkout
 * (backend/services/serviceArea.js); keep the two in step.
 * Pincodes: Bengaluru 560xxx, Kolkata 700xxx, Mumbai 400001-400199.
 */
const prefixes = (key: string, fallback: string[]) => {
  const list = String((import.meta.env as Record<string, string | undefined>)[key] || '')
    .split(',').map(p => p.trim()).filter(p => /^\d{1,6}$/.test(p));
  return list.length ? list : fallback;
};

export const SERVICE_AREAS = [
  { city: 'Bengaluru', names: /\b(bengaluru|bangalore|bengalooru|blr)\b/i, prefixes: prefixes('VITE_SERVICE_PINCODES_BENGALURU', ['560']) },
  { city: 'Kolkata', names: /\b(kolkata|calcutta)\b/i, prefixes: prefixes('VITE_SERVICE_PINCODES_KOLKATA', ['700']) },
  { city: 'Mumbai', names: /\b(mumbai|bombay)\b/i, prefixes: prefixes('VITE_SERVICE_PINCODES_MUMBAI', ['4000', '4001']) }
] as const;

export const SERVICE_CITIES: string[] = SERVICE_AREAS.map(a => a.city);
/** "Bengaluru, Kolkata and Mumbai" */
export const SERVICE_CITY_LIST = SERVICE_CITIES.length > 1
  ? `${SERVICE_CITIES.slice(0, -1).join(', ')} and ${SERVICE_CITIES[SERVICE_CITIES.length - 1]}`
  : SERVICE_CITIES[0];

export const cityForPincode = (pin?: string | null): string | null => {
  const clean = String(pin || '').replace(/\D/g, '');
  if (clean.length !== 6) return null;
  return SERVICE_AREAS.find(a => a.prefixes.some(p => clean.startsWith(p)))?.city || null;
};

/** State of each delivery city, for filling in an address from its pincode. */
export const STATE_OF_CITY: Record<string, string> = { Bengaluru: 'Karnataka', Kolkata: 'West Bengal', Mumbai: 'Maharashtra' };

export const serviceCityFromName = (name?: string | null): string | null =>
  SERVICE_AREAS.find(a => a.names.test(String(name || '')))?.city || null;

export const isServicePincode = (pin?: string | null) => cityForPincode(pin) !== null;
export const isServiceCityName = (name?: string | null) => serviceCityFromName(name) !== null;

/** City a shop or rider works in (older accounts have none and are in Bengaluru). */
export const staffCityOf = (u: { city?: string | null } | null | undefined) => serviceCityFromName(u?.city) || 'Bengaluru';

/** Delivery city of an order: stored on new orders, else from its pincode or city. */
export const orderCityOf = (o: { serviceCity?: string | null; addressDetails?: { pincode?: string; city?: string } | null; deliveryAddress?: string; city?: string } | null | undefined): string | null =>
  serviceCityFromName(o?.serviceCity)
  || cityForPincode(o?.addressDetails?.pincode)
  || cityForPincode(String(o?.deliveryAddress || '').match(/\b(\d{6})\b/)?.[1])
  || serviceCityFromName(o?.addressDetails?.city || o?.city)
  || null;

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

export const NOT_SERVICEABLE_MESSAGE = `Sorry, we don't deliver to this location yet. BrisketBox currently delivers only in ${SERVICE_CITY_LIST}.`;
