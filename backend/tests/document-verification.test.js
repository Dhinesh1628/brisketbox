import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';

const { db } = await import('../db.js');
const validDataUri = `data:image/png;base64,${Buffer.from('fake-license-photo-bytes').toString('base64')}`;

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
    assert.match(result.error, /Could not reach Gemini/);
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
