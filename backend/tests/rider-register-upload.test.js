import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_rider_upload_suite_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');

let server;
let baseUrl;
const post = async (path, body) => {
  const res = await fetch(`${baseUrl}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
};

describe('Rider registration with document photos', () => {
  const run = Date.now().toString(36);
  const email = `ru.${run}@example.com`;
  // Three ~800 KB photos: over the general 2 MB body limit, under the 4 MB registration allowance.
  const photo = `data:image/jpeg;base64,${'A'.repeat(800 * 1024)}`;
  const form = {
    name: 'Upload Rider', email, password: 'Secret#123', phone: `9${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}1`,
    vehicleType: 'Bike', vehicleNumber: 'KA-01-AB-1234', licenseNumber: 'DL-1', upiId: 'r@upi',
    licenseDocImage: photo, rcDocImage: photo, selfieImage: photo
  };

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
  });
  after(async () => {
    const u = (db.get('users') || []).find(x => x.email === email);
    if (u) {
      (db.get('userDocuments') || []).filter(d => d.userId === u.id).forEach(d => db.delete('userDocuments', d.id));
      db.delete('users', u.id);
    }
    if (server) await new Promise(r => server.close(r));
  });

  it('accepts three phone-sized document photos (~2.4 MB body)', async () => {
    const r = await post('/api/rider/register', form);
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.rider.approvalStatus, 'pending_approval');
  });

  // Regression: these fields were only checked with typeof === 'string', so anything accepted
  // here was stored verbatim and later rendered as an <img>/<a href> to an admin reviewing the
  // application (frontend/src/components/AdminDocumentsModal.tsx) — a crafted non-image data URI
  // could run as a stored XSS/phishing payload against that admin session.
  it('rejects a non-image/PDF data URI in a document field instead of storing it', async () => {
    const maliciousPhone = `9${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}2`;
    const malicious = 'data:text/html;base64,' + Buffer.from('<script>alert(document.domain)</script>').toString('base64');
    const r = await post('/api/rider/register', {
      ...form,
      email: `ru.evil.${run}@example.com`,
      phone: maliciousPhone,
      licenseDocImage: malicious
    });
    assert.equal(r.status, 400, JSON.stringify(r.data));
    assert.match(r.data.error, /licenseDocImage/);

    const stored = (db.get('userDocuments') || []).some(d => d.data === malicious);
    assert.equal(stored, false, 'the malicious payload must never reach storage');
  });

  it('treats a resubmission with the same email and password as already received', async () => {
    const r = await post('/api/rider/register', form);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.alreadySubmitted, true);
    assert.equal(r.data.rider, undefined);
  });

  it('still refuses the email with a different password', async () => {
    const r = await post('/api/rider/register', { ...form, password: 'Different#1' });
    assert.equal(r.status, 409);
  });
});
