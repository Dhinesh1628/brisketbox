import dns from 'dns';

/**
 * Basic "is this a real, reachable email address?" checks used at registration:
 *  - sensible format
 *  - not a throwaway / disposable inbox service
 *  - the domain publishes mail servers (MX), i.e. it can actually receive email
 * Ownership of the mailbox itself is proven separately by the emailed sign-up code.
 */
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamailblock.com', 'sharklasers.com',
  'grr.la', '10minutemail.com', '10minutemail.net', '20minutemail.com', 'tempmail.com', 'temp-mail.org', 'temp-mail.io',
  'tempmail.net', 'tempmailo.com', 'tempail.com', 'tempr.email', 'yopmail.com', 'yopmail.net', 'yopmail.fr',
  'trashmail.com', 'trashmail.net', 'getnada.com', 'nada.email', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com',
  'fakeinbox.com', 'mintemail.com', 'mohmal.com', 'emailondeck.com', 'mailnesia.com', 'mailcatch.com', 'spamgourmet.com',
  'mytemp.email', 'tmpmail.org', 'tmpmail.net', 'burnermail.io', 'mail.tm', 'moakt.com', 'inboxkitten.com', 'mailpoof.com',
  'discard.email', 'emailfake.com', 'fakemail.net', 'luxusmail.org', 'spam4.me', 'tempinbox.com', 'trbvm.com', 'byom.de'
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Common misspellings of big providers -> the intended domain.
const TYPO_DOMAINS = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.con': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.in': 'gmail.com',
  'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'yahoo.con': 'yahoo.com',
  'hotmial.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com', 'outlook.co': 'outlook.com',
  'rediffmai.com': 'rediffmail.com', 'redifmail.com': 'rediffmail.com', 'iclod.com': 'icloud.com', 'icloud.co': 'icloud.com'
};

let mxResolver = (domain) => dns.promises.resolveMx(domain);
let skipMx = process.env.NODE_ENV === 'test';
export function __setEmailCheckTestHooks({ resolver, skipMx: skip } = {}) {
  if (resolver) mxResolver = resolver;
  if (skip !== undefined) skipMx = skip;
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), ms))]);

/** @returns {Promise<string|null>} an error message for the user, or null when the address looks real. */
export async function checkEmailDeliverable(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return 'Enter a valid email address.';
  const domain = email.split('@')[1];
  if (DISPOSABLE_DOMAINS.has(domain)) return 'Temporary or disposable email addresses are not allowed. Please use your real email.';
  if (TYPO_DOMAINS[domain]) return `Did you mean ${email.split('@')[0]}@${TYPO_DOMAINS[domain]}? Please check the email address.`;
  if (skipMx) return null;
  try {
    const records = await withTimeout(mxResolver(domain), 4000);
    const usable = (records || []).filter(r => r && r.exchange && r.exchange !== '.');
    if (usable.length === 0) return `"${domain}" can't receive email. Please check the address.`;
    return null;
  } catch (err) {
    if (['ENOTFOUND', 'ENODATA', 'ESERVFAIL', 'NXDOMAIN'].includes(err.code)) {
      return `"${domain}" can't receive email. Please check the address.`;
    }
    // DNS timeouts / network trouble: don't block a real customer because of our lookup.
    console.warn('[EmailCheck] MX lookup inconclusive for', domain, err.code || err.message);
    return null;
  }
}
