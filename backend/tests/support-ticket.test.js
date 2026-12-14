import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_support_ticket_32bytes_long!';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');


describe('support tickets', () => {
  let server, baseUrl;
  const made = [];
  const send = async (body) => {
    const res = await fetch(`${baseUrl}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
  });
  after(async () => {
    made.forEach(id => db.delete('contacts', id));
    if (server) await new Promise(r => server.close(r));
  });

  it('stores each ticket under its own number', async () => {
    const body = { name: 'Ticket Test', phone: '9876543210', category: 'order', orderId: 'BB-1', message: 'Box arrived open' };
    for (let i = 0; i < 2; i++) {
      const res = await send(body);
      assert.equal(res.status, 200, JSON.stringify(res.data));
      assert.match(res.data.ticketId, /^TKT-\d{6}-[2-9A-HJ-NP-Z]{6}$/);
      made.push(res.data.ticketId);
    }
    assert.notEqual(made[0], made[1]);
    const stored = (db.get('contacts') || []).find(c => c.id === made[0]);
    assert.equal(stored.message, 'Box arrived open');
    assert.equal(stored.status, 'OPEN');
  });

  it('refuses a ticket with nothing to act on', async () => {
    assert.equal((await send({ name: 'x', phone: '9876543210', message: '   ' })).status, 400);
  });
});
