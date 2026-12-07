/**
 * Support contact details come only from Vercel env variables. When one is not set, the UI hides
 * that contact option instead of showing a placeholder address or number.
 */
export const SUPPORT_EMAIL = String(import.meta.env.VITE_SUPPORT_EMAIL || '').trim();
export const SUPPORT_PHONE = String(import.meta.env.VITE_SUPPORT_PHONE || '').trim();

/**
 * Business details shown on the About and Contact pages and in the footer. Same rule as above:
 * they come only from Vercel env variables and are hidden when not set. Never type a licence or tax
 * number into the code: set VITE_FSSAI_LICENSE and VITE_GSTIN in Vercel once they are confirmed.
 */
/** The registered company name (from the GST certificate), shown only when set in Vercel as VITE_LEGAL_NAME. */
export const LEGAL_NAME = String(import.meta.env.VITE_LEGAL_NAME || '').trim();
export const BUSINESS_ADDRESS = String(import.meta.env.VITE_BUSINESS_ADDRESS || '').trim();
export const FSSAI_LICENSE =String(import.meta.env.VITE_FSSAI_LICENSE || '').trim();
export const GSTIN = String(import.meta.env.VITE_GSTIN || '').trim();

export const BUSINESS_DETAILS: Array<[string, string]> = ([
  ['Operated by', LEGAL_NAME],
  ['FSSAI licence number', FSSAI_LICENSE],
  ['GSTIN', GSTIN],
  ['Business address', BUSINESS_ADDRESS],
  ['Grievance officer', String(import.meta.env.VITE_GRIEVANCE_OFFICER || '').trim()]
] as Array<[string, string]>).filter(([, value]) => value !== '');

/** Rider pay: flat amount per delivered order (must match RIDER_PAY_PER_DELIVERY on the server). */
export const RIDER_PAY_PER_DELIVERY = 50;
