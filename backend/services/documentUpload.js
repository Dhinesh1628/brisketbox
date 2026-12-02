// KYC documents (license, RC, selfie, FSSAI) arrive as base64 data URIs and are stored verbatim,
// then later rendered straight into an <img>/<a href> in the admin's browser
// (frontend/src/components/AdminDocumentsModal.tsx) with no further validation on that side.
// An unchecked string here lets a registrant plant an arbitrary data: URI (e.g. data:text/html,
// <script>...) that executes or phishes when an admin opens it from the moderation queue.
const ALLOWED_DOCUMENT_DATA_URI = /^data:(image\/(?:png|jpe?g|webp)|application\/pdf);base64,[A-Za-z0-9+/]+=*$/;

// Vercel's request-body cap is 4.5 MB; registration routes already set an explicit 4 MB JSON
// limit (server.js). This just keeps a single oversized field from being the whole budget.
const MAX_DOCUMENT_DATA_URI_LENGTH = 6_000_000;

export function isValidDocumentDataUri(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_DOCUMENT_DATA_URI_LENGTH &&
    ALLOWED_DOCUMENT_DATA_URI.test(value)
  );
}
