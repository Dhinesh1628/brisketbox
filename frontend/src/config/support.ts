/**
 * Support contact details come only from Vercel env variables. When one is not set, the UI hides
 * that contact option instead of showing a placeholder address or number.
 */
export const SUPPORT_EMAIL = String(import.meta.env.VITE_SUPPORT_EMAIL || '').trim();
export const SUPPORT_PHONE = String(import.meta.env.VITE_SUPPORT_PHONE || '').trim();

/** Rider pay: flat amount per delivered order (must match RIDER_PAY_PER_DELIVERY on the server). */
export const RIDER_PAY_PER_DELIVERY = 50;
