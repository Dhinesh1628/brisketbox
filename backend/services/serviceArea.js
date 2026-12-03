/**
 * Where BrisketBox delivers, by city and pincode. Orders are only offered to shops and riders in
 * the order's own city (see dispatch.js), so a city needs its own approved shop and rider.
 *
 * Pincodes: Bengaluru 560xxx; Kolkata 700xxx; Mumbai 400001-400199 (Mumbai city and suburbs;
 * Thane 4006xx and Navi Mumbai 4007xx are not included). Each city's prefixes can be replaced
 * without a code change, e.g. SERVICE_PINCODES_MUMBAI="4000,4001,4006,4007".
 */
const envPrefixes = (key, fallback) => {
  const list = String(process.env[key] || '').split(',').map(p => p.trim()).filter(p => /^\d{1,6}$/.test(p));
  return list.length ? list : fallback;
};

export const SERVICE_AREAS = Object.freeze([
  { city: 'Bengaluru', names: /\b(bengaluru|bangalore|bengalooru|blr)\b/i, prefixes: envPrefixes('SERVICE_PINCODES_BENGALURU', ['560']) },
  { city: 'Kolkata', names: /\b(kolkata|calcutta)\b/i, prefixes: envPrefixes('SERVICE_PINCODES_KOLKATA', ['700']) },
  { city: 'Mumbai', names: /\b(mumbai|bombay)\b/i, prefixes: envPrefixes('SERVICE_PINCODES_MUMBAI', ['4000', '4001']) }
]);

export const SERVICE_CITIES = SERVICE_AREAS.map(a => a.city);
/** Shops and riders registered before cities existed are in Bengaluru. */
export const DEFAULT_SERVICE_CITY = 'Bengaluru';

const cityList = () => {
  const c = SERVICE_CITIES;
  return c.length > 1 ? `${c.slice(0, -1).join(', ')} and ${c[c.length - 1]}` : c[0];
};
export const NOT_SERVICEABLE_MESSAGE = `Sorry, we don't deliver to this location yet. BrisketBox currently delivers only in ${cityList()}.`;

const digits = (v) => String(v || '').replace(/\D/g, '');

/** The service city for a pincode, or null when it is outside every area. */
export const cityForPincode = (pin) => {
  const clean = digits(pin);
  if (clean.length !== 6) return null;
  return SERVICE_AREAS.find(a => a.prefixes.some(p => clean.startsWith(p)))?.city || null;
};

/** The service city a place name refers to ("Bangalore" -> "Bengaluru"), or null. */
export const serviceCityFromName = (name) => SERVICE_AREAS.find(a => a.names.test(String(name || '')))?.city || null;

export const isServicePincode = (pin) => cityForPincode(pin) !== null;
export const isServiceCityName = (name) => serviceCityFromName(name) !== null;

/** City of a shop or rider account (older accounts have none and are in Bengaluru). */
export const staffCity = (user) => serviceCityFromName(user?.city) || DEFAULT_SERVICE_CITY;

/**
 * Checks a checkout address. The pincode decides when there is one (the checkout form always
 * sends it); otherwise a 6-digit number in the address text, otherwise a named city.
 * An address with none of these is not refused (older API clients send only a label); its
 * city is then unknown (null).
 * @returns {{ ok: boolean, city: string|null, reason: string|null }}
 */
export function checkServiceArea({ addressDetails, deliveryAddress, city } = {}) {
  const pin = digits(addressDetails?.pincode);
  const textPin = pin ? null : String(deliveryAddress || '').match(/\b(\d{6})\b/)?.[1];
  const anyPin = pin || textPin;
  if (anyPin) {
    const found = cityForPincode(anyPin);
    return found ? { ok: true, city: found, reason: null } : { ok: false, city: null, reason: NOT_SERVICEABLE_MESSAGE };
  }
  const namedCity = addressDetails?.city || city;
  if (namedCity && String(namedCity).trim()) {
    const found = serviceCityFromName(namedCity);
    return found ? { ok: true, city: found, reason: null } : { ok: false, city: null, reason: NOT_SERVICEABLE_MESSAGE };
  }
  const fromText = serviceCityFromName(deliveryAddress);
  return { ok: true, city: fromText, reason: null };
}

/** Service city of an existing order (stored on new orders; derived for older ones). */
export const orderServiceCity = (order) =>
  serviceCityFromName(order?.serviceCity)
  || checkServiceArea({ addressDetails: order?.addressDetails, deliveryAddress: order?.deliveryAddress, city: order?.city }).city;
