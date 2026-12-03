import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_doc_verification_suite_32bytes!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');
const validDataUri = `data:image/png;base64,${Buffer.from('fake-license-photo-bytes').toString('base64')}`;
const makeToken = (user) => jwt.sign({ id: user.id, role: user.role, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1h' });

describe('verifyDocumentWithGemini', () => {
  const originalFetch = global.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  let verifyDocumentWithGemini;

  before(async () => {
    process.env.GEMINI_API_KEY = 'test_gemini_key';
    ({ verifyDocumentWithGemini } = await import('../services/documentVerificationService.js'));
  });
  after(() => {
    global.fetch = originalFetch;
    process.env.GEMINI_API_KEY = originalKey;
  });
  beforeEach(() => {
    global.fetch = originalFetch;
  });

  it('reports disabled and refuses to call out when GEMINI_API_KEY is unset', async () => {
    // GEMINI_API_KEY is read once into a module-level const, so re-importing the already-cached
    // module after mutating process.env wouldn't pick up the change — load a distinct module
    // instance (cache-busting query string) with the key removed before that import happens.
    const savedKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    let fetchCalled = false;
    global.fetch = async () => { fetchCalled = true; throw new Error('must not be called'); };

    const fresh = await import(`../services/documentVerificationService.js?disabled-case=${Date.now()}`);
    assert.equal(fresh.isDocumentVerificationEnabled(), false);
    const result = await fresh.verifyDocumentWithGemini({ dataUri: validDataUri, docType: 'licenseDoc', submittedFields: {} });
    assert.equal(result.ok, false);
    assert.match(result.error, /not configured/);
    assert.equal(fetchCalled, false, 'must never call Gemini without a key');

    process.env.GEMINI_API_KEY = savedKey;
  });

  it('rejects a document that is not a valid image/PDF data URI before ever calling Gemini', async () => {
    let fetchCalled = false;
    global.fetch = async () => { fetchCalled = true; throw new Error('must not be called'); };

    const result = await verifyDocumentWithGemini({
      dataUri: 'data:text/html;base64,PHNjcmlwdD4x',
      docType: 'licenseDoc',
      submittedFields: {}
    });
    assert.equal(result.ok, false);
    assert.equal(fetchCalled, false);
  });

  it('returns the parsed verdict on a successful Gemini response', async () => {
    const verdict = {
      readable: true, looksLikeExpectedType: true,
      extractedFields: { name: 'Ravi Kumar', documentNumber: 'KA01DL1234', expiryDate: '2030-01-01' },
      expired: false, fieldMismatches: [], concerns: [], summary: 'Looks like a valid license.'
    };
    global.fetch = async (url) => {
      assert.match(String(url), /generativelanguage\.googleapis\.com/);
      return {
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(verdict) }] } }] })
      };
    };

    const result = await verifyDocumentWithGemini({ dataUri: validDataUri, docType: 'licenseDoc', submittedFields: { licenseNumber: 'KA01DL1234' } });
    assert.equal(result.ok, true);
    assert.deepEqual(result.extractedFields, verdict.extractedFields);
    assert.equal(result.summary, verdict.summary);
  });

  it('degrades to an ok:false verdict (never throws) when Gemini is unreachable', async () => {
    global.fetch = async () => { throw new Error('network down'); };
    const result = await verifyDocumentWithGemini({ dataUri: validDataUri, docType: 'fssaiDoc', submittedFields: {} });
    assert.equal(result.ok, false);
    assert.match(result.error, /Could not reach the document-checking service/);
  });

  it('degrades to an ok:false verdict when Gemini returns a non-2xx status', async () => {
    global.fetch = async () => ({ ok: false, status: 429, text: async () => 'rate limited' });
    const result = await verifyDocumentWithGemini({ dataUri: validDataUri, docType: 'selfie', submittedFields: {} });
    assert.equal(result.ok, false);
    assert.match(result.error, /429/);
  });
});

describe('scheduleDocumentVerification', () => {
  const originalFetch = global.fetch;
  let scheduleDocumentVerification;

  before(async () => {
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test_gemini_key';
    ({ scheduleDocumentVerification } = await import('../services/documentVerificationService.js'));
  });
  after(() => { global.fetch = originalFetch; });

  it('writes the verdict onto the UserDocument without the caller awaiting the Gemini call', async () => {
    const docId = 'doc_test_schedule_001';
    db.insert('userDocuments', { id: docId, userId: 'usr_test', docType: 'licenseDoc', data: validDataUri, aiVerification: null });

    global.fetch = async () => ({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ readable: true, summary: 'ok' }) }] } }] })
    });

    const pending = scheduleDocumentVerification({
      documentId: docId, dataUri: validDataUri, docType: 'licenseDoc', submittedFields: {}
    });
    // The call site in server.js never awaits this; the test does, to assert deterministically.
    assert.ok(pending instanceof Promise, 'must return a promise even though callers do not await it');
    await pending;

    const stored = db.findById('userDocuments', docId);
    assert.ok(stored.aiVerification, 'aiVerification must be written after the async check completes');
    assert.equal(stored.aiVerification.ok, true);
    assert.equal(stored.aiVerification.summary, 'ok');

    db.delete('userDocuments', docId);
  });
});

// Covers documents uploaded before this feature existed (verification stays null forever
// otherwise) and lets an admin retry after a transient failure, without re-registering.
describe('POST /api/admin/users/:id/documents/:docId/recheck', () => {
  const originalFetch = global.fetch;
  let server;
  let baseUrl;
  let adminToken;
  let rider;
  let docId;

  before(async () => {
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test_gemini_key';
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });

    const runId = Date.now().toString(36);
    const admin = { id: `admin_recheck_${runId}`, name: 'Ops Admin', email: `admin.recheck.${runId}@example.com`, role: 'admin' };
    rider = {
      id: `rider_recheck_${runId}`, name: 'Ravi Kumar', email: `rider.recheck.${runId}@example.com`,
      role: 'rider', approvalStatus: 'pending_approval', licenseNumber: 'KA01DL1234'
    };
    db.insert('users', admin);
    db.insert('users', rider);
    adminToken = makeToken(admin);

    docId = `doc_recheck_${runId}`;
    db.insert('userDocuments', { id: docId, userId: rider.id, docType: 'licenseDoc', data: validDataUri, aiVerification: null });
  });
  after(async () => {
    db.delete('userDocuments', docId);
    db.delete('users', rider.id);
    global.fetch = originalFetch;
    if (server) await new Promise(r => server.close(r));
  });

  it('requires admin auth', async () => {
    const res = await fetch(`${baseUrl}/api/admin/users/${rider.id}/documents/${docId}/recheck`, { method: 'POST' });
    assert.equal(res.status, 401);
  });

  it('runs the check synchronously and returns the updated document with its verdict', async () => {
    // Only intercept the call to Gemini; the test's own request to the local test server must
    // still go through the real fetch, or this would break the HTTP call below, not just mock it.
    global.fetch = async (url, ...rest) => {
      if (String(url).includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: JSON.stringify({ readable: true, fieldMismatches: [], summary: 'Looks fine.' }) }] } }]
          })
        };
      }
      return originalFetch(url, ...rest);
    };

    const res = await fetch(`${baseUrl}/api/admin/users/${rider.id}/documents/${docId}/recheck`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.aiVerification.ok, true);
    assert.equal(body.aiVerification.summary, 'Looks fine.');

    const stored = db.findById('userDocuments', docId);
    assert.equal(stored.aiVerification.summary, 'Looks fine.', 'must persist the re-check result, not just return it');
  });

  it('404s for a document that does not belong to the given user id', async () => {
    const res = await fetch(`${baseUrl}/api/admin/users/usr_someone_else/documents/${docId}/recheck`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(res.status, 404);
  });
});
