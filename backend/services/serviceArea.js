/**
 * Where BrisketBox delivers. For now only Bengaluru: pincodes starting 560 (Bengaluru Urban).
 * More areas can be opened without a code change through SERVICE_PINCODE_PREFIXES, e.g. "560,562".
 */
export const SERVICE_CITY = 'Bengaluru';

const prefixes = String(process.env.SERVICE_PINCODE_PREFIXES || '560')
  .split(',')
  .map(p => p.trim())
  .filter(p => /^\d{1,6}$/.test(p));
export const SERVICE_PINCODE_PREFIXES = prefixes.length ? prefixes : ['560'];

const SERVICE_CITY_NAMES = /\b(bengaluru|bangalore|bengalooru|blr)\b/i;

export const isServicePincode = (pin) => {
  const clean = String(pin || '').replace(/\D/g, '');
  return clean.length === 6 && SERVICE_PINCODE_PREFIXES.some(p => clean.startsWith(p));
};

export const isServiceCityName = (city) => SERVICE_CITY_NAMES.test(String(city || ''));

export const NOT_SERVICEABLE_MESSAGE = `Sorry, we don't deliver to this location yet. BrisketBox currently delivers only in ${SERVICE_CITY}.`;

/**
 * Checks a checkout address. The pincode decides when there is one (the checkout form always
 * sends it); otherwise a 6-digit number in the address text, otherwise a named city.
 * An address with none of these is not refused here (older API clients send only a label).
 * @returns {{ ok: boolean, reason: string|null }}
 */
export function checkServiceArea({ addressDetails, deliveryAddress, city } = {}) {
  const pin = String(addressDetails?.pincode || '').replace(/\D/g, '');
  if (pin) {
    return isServicePincode(pin) ? { ok: true, reason: null } : { ok: false, reason: NOT_SERVICEABLE_MESSAGE };
  }
  const textPin = String(deliveryAddress || '').match(/\b(\d{6})\b/);
  if (textPin) {
    return isServicePincode(textPin[1]) ? { ok: true, reason: null } : { ok: false, reason: NOT_SERVICEABLE_MESSAGE };
  }
  const namedCity = addressDetails?.city || city;
  if (namedCity && String(namedCity).trim() && !isServiceCityName(namedCity)) {
    return { ok: false, reason: NOT_SERVICEABLE_MESSAGE };
  }
  return { ok: true, reason: null };
}
