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

  it('lets only an admin list and resolve tickets', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const call = (path, token, body) => fetch(`${baseUrl}/api/admin/tickets${path}`, {
      method: body ? 'PATCH' : 'GET', body: body && JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    assert.equal((await call('', null)).status, 401);

    const admin = { id: `usr-ticket-admin-${Date.now()}`, name: 'Admin', email: `ticket-admin-${Date.now()}@test.local`, role: 'admin', passwordHash: 'x' };
    db.insert('users', admin);
    try {
      const token = jwt.sign({ userId: admin.id, id: admin.id, role: 'admin' }, process.env.JWT_SECRET);
      const list = await (await call('', token)).json();
      assert.ok(list.some(t => t.id === made[0] && t.status === 'OPEN'), JSON.stringify(list).slice(0, 300));
      assert.equal((await call(`/${made[0]}`, token, { status: 'DONE' })).status, 400);
      assert.equal((await call('/TKT-000000-NOPE00', token, { status: 'RESOLVED' })).status, 404);
      assert.equal((await call(`/${made[0]}`, token, { status: 'RESOLVED' })).status, 200);
      const stored = db.get('contacts').find(c => c.id === made[0]);
      assert.equal(stored.status, 'RESOLVED');
      assert.ok(stored.resolvedAt);
    } finally {
      db.delete('users', admin.id);
    }
  });

  it('shows customers only their own tickets, with the attached photo', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const user = { id: `usr-ticket-${Date.now()}`, name: 'Cust', email: `ticket-cust-${Date.now()}@test.local`, role: 'customer', passwordHash: 'x' };
    db.insert('users', user);
    try {
      const auth = { Authorization: `Bearer ${jwt.sign({ userId: user.id, id: user.id, role: 'customer' }, process.env.JWT_SECRET)}` };
      const post = (extra) => fetch(`${baseUrl}/api/contact`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...auth },
        body: JSON.stringify({ name: 'Cust', phone: '9876543210', message: 'Wrong cut in my box', subject: 'Wrong cut', preferredContact: 'whatsapp', ...extra })
      });
      assert.equal((await post({ image: 'data:text/html;base64,PGI+' })).status, 400);
      assert.equal((await post({ image: `data:image/jpeg;base64,${'A'.repeat(900_001)}` })).status, 413);
      const made1 = await (await post({ image: 'data:image/jpeg;base64,/9j/4AAQ' })).json();
      made.push(made1.ticketId);

      assert.equal((await fetch(`${baseUrl}/api/support/tickets`)).status, 401);
      const mine = await (await fetch(`${baseUrl}/api/support/tickets`, { headers: auth })).json();
      assert.equal(mine.length, 1, 'only this account\'s ticket, not the anonymous ones');
      assert.equal(mine[0].subject, 'Wrong cut');
      assert.equal(mine[0].preferredContact, 'whatsapp');
      const photo = await fetch(`${baseUrl}${mine[0].photoUrl}`);
      assert.equal(photo.status, 200);
      assert.equal(photo.headers.get('content-type'), 'image/jpeg');
      db.delete('ticketPhotos', mine[0].photoUrl.split('/').pop());
    } finally {
      db.delete('users', user.id);
    }
  });

  it('refuses a ticket with nothing to act on', async () => {
    assert.equal((await send({ name: 'x', phone: '9876543210', message: '   ' })).status, 400);
  });
});
