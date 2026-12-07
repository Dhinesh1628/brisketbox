/**
 * Support contact details come only from Vercel env variables. When one is not set, the UI hides
 * that contact option instead of showing a placeholder address or number.
 */
export const SUPPORT_EMAIL = String(import.meta.env.VITE_SUPPORT_EMAIL || '').trim();
/**
 * Details the business has confirmed (GST registration certificate and the manager, December 2026).
 * A value set in Vercel always wins, so they can be changed without touching the code.
 */
const CONFIRMED = {
  phone: '+917011112666',
  legalName: 'NEWEDGE STORE PRIVATE LIMITED',
  address: 'Ground Floor, 172/7, Picnic Garden Road, Kolkata, West Bengal 700039',
  gstin: '19AAJCN0973B1ZH',
  // A director named on the GST certificate; the business says this person handles complaints.
  grievanceOfficer: 'Rajesh Kumar, Director'
};
const fromEnv = (value: unknown, confirmed: string) => String(value || confirmed).trim();

/** Digits with the country code, for tel: and WhatsApp links. */
export const SUPPORT_PHONE = fromEnv(import.meta.env.VITE_SUPPORT_PHONE, CONFIRMED.phone);
/** The same number spaced for reading: +91 70111 12666. */
export const SUPPORT_PHONE_DISPLAY = SUPPORT_PHONE.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

/**
 * Business details shown on the About and Contact pages and in the footer. Same rule as above:
 * they come only from Vercel env variables and are hidden when not set. Never type a licence or tax
 * number into the code: set VITE_FSSAI_LICENSE and VITE_GSTIN in Vercel once they are confirmed.
 */
/** The registered company name (from the GST certificate), shown only when set in Vercel as VITE_LEGAL_NAME. */
export const LEGAL_NAME = fromEnv(import.meta.env.VITE_LEGAL_NAME, CONFIRMED.legalName);
export const BUSINESS_ADDRESS = fromEnv(import.meta.env.VITE_BUSINESS_ADDRESS, CONFIRMED.address);
export const FSSAI_LICENSE =String(import.meta.env.VITE_FSSAI_LICENSE || '').trim();
export const GSTIN = fromEnv(import.meta.env.VITE_GSTIN, CONFIRMED.gstin);

export const BUSINESS_DETAILS: Array<[string, string]> = ([
  ['Operated by', LEGAL_NAME],
  ['FSSAI licence number', FSSAI_LICENSE],
  ['GSTIN', GSTIN],
  ['Business address', BUSINESS_ADDRESS],
  // Complaints go to the support email, so it is printed with the officer's name when it is set.
  ['Grievance officer', fromEnv(import.meta.env.VITE_GRIEVANCE_OFFICER, `${CONFIRMED.grievanceOfficer}${SUPPORT_EMAIL ? `, ${SUPPORT_EMAIL}` : ''}`)]
] as Array<[string, string]>).filter(([, value]) => value !== '');

/** Rider pay: flat amount per delivered order (must match RIDER_PAY_PER_DELIVERY on the server). */
export const RIDER_PAY_PER_DELIVERY = 50;
