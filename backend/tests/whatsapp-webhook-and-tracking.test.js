import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_whatsapp_suite_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';
process.env.WHATSAPP_APP_SECRET = process.env.WHATSAPP_APP_SECRET || 'test_meta_app_secret_for_signing';

const { db } = await import('../db.js');
const { processCustomerMessage } = await import('../services/aiChatbot.js');

let server;
let baseUrl;
const postRaw = async (path, rawBody, headers = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: rawBody
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
};

// Regression: POST /api/whatsapp/webhook/whatsapp trusted any caller, with no verification
// that Meta actually sent the payload. A forged delivery could inject an arbitrary fromPhone
// and message text, and — if WHATSAPP_TOKEN/PHONE_NUMBER_ID were configured — made the server
// relay the bot's reply over the real WhatsApp Business number to an attacker-chosen number.
describe('WhatsApp inbound webhook requires a valid Meta signature', () => {
  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
  });
  after(async () => {
    if (server) await new Promise(r => server.close(r));
  });

  const forgedPayload = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ value: { messages: [{ from: '919999999999', type: 'text', text: { body: 'forged message' } }] } }] }]
  });

  it('rejects a POST with no X-Hub-Signature-256 header', async () => {
    const r = await postRaw('/api/whatsapp/webhook/whatsapp', forgedPayload);
    assert.equal(r.status, 403);
  });

  it('rejects a POST with a forged/incorrect signature', async () => {
    const r = await postRaw('/api/whatsapp/webhook/whatsapp', forgedPayload, {
      'x-hub-signature-256': 'sha256=' + 'a'.repeat(64)
    });
    assert.equal(r.status, 403);
  });

  it('accepts a POST whose signature genuinely matches WHATSAPP_APP_SECRET', async () => {
    const expected = 'sha256=' + crypto.createHmac('sha256', process.env.WHATSAPP_APP_SECRET).update(forgedPayload).digest('hex');
    const r = await postRaw('/api/whatsapp/webhook/whatsapp', forgedPayload, {
      'x-hub-signature-256': expected
    });
    assert.equal(r.status, 200);
  });
});

// Regression: the "track my order" reply used orders[0] — the first order in the whole
// database — with no filtering by the requester's own phone, leaking another customer's
// real trackingCode and status to anyone who asked.
describe('processCustomerMessage order tracking only returns the caller\'s own order', () => {
  const otherOrder = {
    id: 'ord_other_customer', orderId: 'ord_other_customer', orderNumber: 'BB-OTHER',
    customerPhone: '+911111100000', trackingCode: 'BB-TRK-SECRET-OTHER', status: 'OUT_FOR_DELIVERY',
    createdAt: new Date(Date.now() - 60_000).toISOString()
  };
  const myOrder = {
    id: 'ord_my_customer', orderId: 'ord_my_customer', orderNumber: 'BB-MINE',
    customerPhone: '+919988776655', trackingCode: 'BB-TRK-MINE', status: 'PREPARING',
    createdAt: new Date().toISOString()
  };

  before(() => {
    db.insert('orders', otherOrder);
    db.insert('orders', myOrder);
  });
  after(() => {
    db.delete('orders', otherOrder.id);
    db.delete('orders', myOrder.id);
  });

  it('never returns a stranger\'s tracking code when the caller has no order of their own', async () => {
    const result = await processCustomerMessage('where is my order', '+919000000001');
    assert.ok(!result.reply.includes(otherOrder.trackingCode), 'must not leak another customer\'s tracking code');
    assert.ok(!result.reply.includes(myOrder.trackingCode), 'must not leak an unrelated customer\'s tracking code either');
  });

  it('returns the caller\'s own order, not an unrelated one, when both exist', async () => {
    const result = await processCustomerMessage('track my order status', myOrder.customerPhone);
    assert.ok(result.reply.includes(myOrder.trackingCode), 'must return the caller\'s own tracking code');
    assert.ok(!result.reply.includes(otherOrder.trackingCode), 'must not leak the other customer\'s tracking code');
  });
});
