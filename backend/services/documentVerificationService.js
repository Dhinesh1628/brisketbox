import { isValidDocumentDataUri } from './documentUpload.js';
import { updateUserDocument } from './dataAccess.js';

// AI pre-check only. It never sets approvalStatus and never bypasses human review — an admin
// always makes the actual approve/reject call in AdminDocumentsModal. This just gives them a
// pre-filled read of the document (expired? mismatched number? wrong document entirely?) instead
// of having to transcribe a phone photo by eye.
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_VERIFICATION_MODEL || 'gemini-3.5-flash-lite';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
const GEMINI_TIMEOUT_MS = 20_000;

const DOC_TYPE_LABELS = {
  licenseDoc: 'a driving license',
  rcDoc: 'a vehicle registration certificate (RC)',
  selfie: 'a selfie / photo ID of the applicant',
  fssaiDoc: 'an FSSAI food safety certificate'
};

export const isDocumentVerificationEnabled = () => Boolean(GEMINI_API_KEY);

function buildPrompt(docType, submittedFields) {
  const label = DOC_TYPE_LABELS[docType] || 'an identity/compliance document';
  const entries = Object.entries(submittedFields || {}).filter(([, v]) => v);
  const submitted = entries.length
    ? entries.map(([k, v]) => `- ${k}: "${v}"`).join('\n')
    : '(none provided)';

  return `You are a document pre-screening assistant for a food delivery platform's onboarding team. This image is supposed to be ${label}.

The applicant typed these values into the registration form:
${submitted}

Look at the image and respond with ONLY a JSON object (no markdown, no commentary) matching this shape:
{
  "readable": boolean,
  "looksLikeExpectedType": boolean,
  "extractedFields": { "name": string|null, "documentNumber": string|null, "expiryDate": string|null },
  "expired": boolean|null,
  "fieldMismatches": string[],
  "concerns": string[],
  "summary": string
}

readable: can you clearly read the document's text? looksLikeExpectedType: does this look like ${label}, not some other image? expired: true/false only if you actually found a parseable expiry date, otherwise null. fieldMismatches: name each submitted field whose value you can read on the document but that does not match. concerns: anything else worth a human's attention (signs of tampering, mismatched fonts, wrong document type, unreadable regions). summary: one sentence for a human reviewer.

This is a pre-check only — a human always makes the final approve/reject decision. Be literal about what you can and cannot see; if the image is unclear, say so in "concerns" rather than guessing.`;
}

function parseDataUri(dataUri) {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUri);
  return match ? { mimeType: match[1], base64Data: match[2] } : null;
}

export async function verifyDocumentWithGemini({ dataUri, docType, submittedFields }) {
  if (!GEMINI_API_KEY) {
    return { ok: false, error: 'Document checking is not configured yet.' };
  }
  if (!isValidDocumentDataUri(dataUri)) {
    return { ok: false, error: 'Document is not a valid image/PDF data URI.' };
  }
  const parsed = parseDataUri(dataUri);
  if (!parsed) {
    return { ok: false, error: 'Could not parse the document data URI.' };
  }

  const requestBody = {
    contents: [{
      parts: [
        { text: buildPrompt(docType, submittedFields) },
        { inline_data: { mime_type: parsed.mimeType, data: parsed.base64Data } }
      ]
    }],
    generationConfig: { response_mime_type: 'application/json', temperature: 0.1 }
  };

  let response;
  try {
    response = await fetch(`${GEMINI_ENDPOINT}?key=${GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS)
    });
  } catch (err) {
    return { ok: false, error: `Could not reach the document-checking service: ${err.message}` };
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    return { ok: false, error: `The document-checking service returned an error (HTTP ${response.status}): ${text.slice(0, 300)}` };
  }

  const payload = await response.json().catch(() => null);
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    return { ok: false, error: 'The document-checking service returned no result.' };
  }

  let verdict;
  try {
    verdict = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The document-checking service response was not valid.', raw: text.slice(0, 500) };
  }

  return { ok: true, checkedAt: new Date().toISOString(), model: GEMINI_MODEL, ...verdict };
}

/**
 * Fire-and-forget by design: callers don't await this, so it never delays the registration
 * response. It still returns its promise chain so tests can await completion deterministically.
 * Any failure (network, bad key, malformed response) is stored as an { ok: false, error } verdict
 * rather than thrown, so the admin queue always has something to show instead of a silently
 * missing check.
 */
export function scheduleDocumentVerification({ documentId, dataUri, docType, submittedFields }) {
  if (!isDocumentVerificationEnabled()) return Promise.resolve();

  return verifyDocumentWithGemini({ dataUri, docType, submittedFields })
    .catch(err => ({ ok: false, error: err?.message || 'Unknown verification error' }))
    .then(verdict => updateUserDocument(documentId, { aiVerification: verdict }))
    .catch(err => {
      console.error(`[Document Verification] Failed to save verdict for ${documentId}:`, err.message);
    });
}
