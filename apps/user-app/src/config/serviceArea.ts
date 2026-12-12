// Where BrisketBox delivers. This mirrors backend/services/serviceArea.js so the app can tell people
// early. The server checks the same rules again when an order is placed, and it decides:
// if the server's pincode list is ever changed, update the prefixes here too.
const AREAS = [
  { city: 'Bengaluru', names: /\b(bengaluru|bangalore|bengalooru|blr)\b/i, prefixes: ['560'] },
  { city: 'Kolkata', names: /\b(kolkata|calcutta)\b/i, prefixes: ['700'] },
  { city: 'Mumbai', names: /\b(mumbai|bombay)\b/i, prefixes: ['4000', '4001'] },
];

export const SERVICE_CITY_LIST = 'Bengaluru, Kolkata and Mumbai';
export const NOT_SERVICEABLE_MESSAGE = `Sorry, we don't deliver to this location yet. BrisketBox currently delivers only in ${SERVICE_CITY_LIST}.`;

export const cleanPincode = (v: string) => v.replace(/\D/g, '').slice(0, 6);

/** The service city for a 6-digit pincode, or null when it is outside every area. */
export function cityForPincode(pin: string): string | null {
  const clean = cleanPincode(pin);
  if (clean.length !== 6) return null;
  return AREAS.find((a) => a.prefixes.some((p) => clean.startsWith(p)))?.city || null;
}

/** The service city a place name refers to ("Bangalore" is Bengaluru), or null. */
export function cityFromName(name?: string | null): string | null {
  return AREAS.find((a) => a.names.test(String(name || '')))?.city || null;
}
