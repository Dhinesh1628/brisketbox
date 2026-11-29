import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';
import { __setPushSenderForTests } from '../services/pushService.js';

process.env.NODE_ENV = 'test'; // disables the server's background timers so the process can exit
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_notifications_suite_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';
let server;
let baseUrl;
const JWT_SECRET = process.env.JWT_SECRET;

const request = async (path, options = {}) => {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
};
const token = (u) => jwt.sign({ id: u.id, email: u.email, role: u.role }, JWT_SECRET, { expiresIn: '1h' });
const auth = (u) => ({ Authorization: `Bearer ${token(u)}` });
// Push sends are fire-and-forget; give them a tick to complete.
const flush = () => new Promise(r => setTimeout(r, 150));

describe('Push notifications, admin documents, rating and rider-location privacy', () => {
  const run = Date.now().toString(36);
  const sent = [];
  const users = {
    customer: { id: `n_cust_${run}`, name: 'Notify Customer', email: `n.cust.${run}@example.com`, role: 'customer' },
    partner: { id: `n_part_${run}`, shopId: `n_shop_${run}`, shopName: 'Notify Shop', name: 'Shop Owner', email: `n.part.${run}@example.com`, role: 'partner', approvalStatus: 'approved' },
    rider: { id: `n_rider_${run}`, name: 'Notify Rider', email: `n.rider.${run}@example.com`, role: 'rider', approvalStatus: 'approved', isOnline: true },
    admin: { id: `n_admin_${run}`, name: 'Admin', email: `n.admin.${run}@example.com`, role: 'admin' }
  };
  const orderIds = [];
  const sub = (n) => ({ endpoint: `https://push.example.com/send/${run}-${n}`, keys: { p256dh: `p256-${n}`, auth: `auth-${n}` } });

  before(async () => {
    __setPushSenderForTests(async (s, payload) => { sent.push({ endpoint: s.endpoint, ...JSON.parse(payload) }); });
    const app = (await import('../server.js')).default;
    await new Promise(resolve => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; resolve(); }); });
    Object.values(users).forEach(u => db.insert('users', u));
  });

  after(async () => {
    __setPushSenderForTests(undefined, { forceEnabled: false });
    orderIds.forEach(id => db.delete('orders', id));
    Object.values(users).forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  it('exposes the public key and validates subscriptions', async () => {
    const key = await request('/api/push/public-key');
    assert.equal(key.data.enabled, true);
    assert.ok(key.data.publicKey);

    const anon = await request('/api/push/subscribe', { method: 'POST', body: { subscription: sub('x') } });
    assert.equal(anon.status, 401, 'must be signed in');

    const bad = await request('/api/push/subscribe', { method: 'POST', headers: auth(users.customer), body: { subscription: { endpoint: 'http://insecure', keys: {} } } });
    assert.equal(bad.status, 400);

    for (const [name, u] of Object.entries(users)) {
      const ok = await request('/api/push/subscribe', { method: 'POST', headers: auth(u), body: { subscription: sub(name) } });
      assert.equal(ok.status, 201, `${name} subscribe`);
    }
  });

  it('notifies the auto-assigned shop and rider when a COD order is placed', async () => {
    // Make our shop/rider the only available ones so dispatch is deterministic.
    const others = db.get('users').filter(u => (u.role === 'partner' || u.role === 'rider') && ![users.partner.id, users.rider.id].includes(u.id) && u.approvalStatus === 'approved');
    others.forEach(u => db.update('users', u.id, { approvalStatus: 'hidden_for_test' }));
    const product = db.get('products').find(p => (p.stock ?? 0) > 2);
    sent.length = 0;
    try {
      const res = await request('/api/orders', {
        method: 'POST', headers: auth(users.customer),
        body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash', deliveryAddress: 'Push lane' }
      });
      assert.equal(res.status, 201, JSON.stringify(res.data));
      const order = res.data.order || res.data;
      orderIds.push(order.id);
      await flush();
      const toShop = sent.find(s => s.endpoint === sub('partner').endpoint);
      const toRider = sent.find(s => s.endpoint === sub('rider').endpoint);
      assert.ok(toShop, 'shop notified');
      assert.match(toShop.title, /New order/);
      assert.equal(toShop.url, '/partner');
      assert.ok(toRider, 'rider notified');
      assert.equal(toRider.url, '/rider');
      assert.ok(!sent.some(s => s.endpoint === sub('customer').endpoint), 'customer not spammed on placement');
      assert.ok(!JSON.stringify(sent).includes(order.deliveryPin || '@@none@@'), 'no PIN in any notification');
    } finally {
      others.forEach(u => db.update('users', u.id, { approvalStatus: 'approved' }));
    }
  });

  it('notifies the customer when the rider marks the order out for delivery, and only then reveals rider location', async () => {
    const id = `n_order_${run}`;
    orderIds.push(id);
    db.insert('orders', {
      id, orderNumber: `BB-N-${run}`, userId: users.customer.id, riderId: users.rider.id, partnerId: users.partner.shopId,
      orderStatus: 'READY_FOR_PICKUP', lifecycleStatus: 'READY_FOR_PICKUP', deliveryPin: '4321', pickupCode: '1234',
      riderLocation: { lat: 17.4, lng: 78.5, timestamp: new Date().toISOString() }
    });

    // Before dispatch the customer must not see where the rider is.
    let mine = await request(`/api/orders/${id}`, { headers: auth(users.customer) });
    assert.equal(mine.status, 200);
    assert.equal(mine.data.riderLocation, null, 'location hidden before out-for-delivery');

    sent.length = 0;
    // The order leaves the shop when the butcher enters the rider's pickup code.
    const move = await request(`/api/partner/orders/${id}/handover`, {
      method: 'POST', headers: auth(users.partner), body: { pickupCode: '1234' }
    });
    assert.equal(move.status, 200, JSON.stringify(move.data));
    await flush();
    const toCustomer = sent.find(s => s.endpoint === sub('customer').endpoint);
    assert.ok(toCustomer, 'customer notified');
    assert.match(toCustomer.title, /Out for delivery/i);
    assert.equal(toCustomer.url, '/tracking');

    mine = await request(`/api/orders/${id}`, { headers: auth(users.customer) });
    assert.equal(mine.data.riderLocation?.lat, 17.4, 'location visible while on the road');
  });

  it('admin assigning a rider notifies them and no longer jumps the order to out-for-delivery', async () => {
    const id = `n_assign_${run}`;
    orderIds.push(id);
    db.insert('orders', { id, orderNumber: `BB-A-${run}`, userId: users.customer.id, partnerId: users.partner.shopId, riderId: null, orderStatus: 'CONFIRMED', lifecycleStatus: 'CONFIRMED' });
    sent.length = 0;
    const res = await request(`/api/admin/orders/${id}/assign`, { method: 'PATCH', headers: auth(users.admin), body: { riderId: users.rider.id } });
    assert.equal(res.status, 200);
    const after = db.findById('orders', id);
    assert.equal(after.riderId, users.rider.id);
    assert.equal(after.orderStatus, 'CONFIRMED', 'stage unchanged');
    assert.equal(after.lifecycleStatus, 'CONFIRMED', 'stage unchanged');
    await flush();
    assert.ok(sent.some(s => s.endpoint === sub('rider').endpoint && /New delivery run/.test(s.title)));
  });

  it('the response is held until the push has actually been sent (serverless freeze safety)', async () => {
    // Slow push service: 600 ms per send. No flush() here: the response itself must wait.
    const slowSent = [];
    __setPushSenderForTests(async (s, payload) => {
      await new Promise(r => setTimeout(r, 600));
      slowSent.push({ endpoint: s.endpoint, ...JSON.parse(payload) });
    });
    try {
      const id = `n_slow_${run}`;
      orderIds.push(id);
      db.insert('orders', { id, userId: users.customer.id, riderId: users.rider.id, partnerId: users.partner.shopId, orderStatus: 'READY_FOR_PICKUP', lifecycleStatus: 'READY_FOR_PICKUP', deliveryPin: '5555', pickupCode: '6666' });
      const t0 = Date.now();
      const res = await request(`/api/partner/orders/${id}/handover`, {
        method: 'POST', headers: auth(users.partner), body: { pickupCode: '6666' }
      });
      const elapsed = Date.now() - t0;
      assert.equal(res.status, 200);
      assert.ok(slowSent.some(s => s.endpoint === sub('customer').endpoint), 'push delivered before the response returned');
      assert.ok(elapsed >= 550, `response waited for the push (${elapsed} ms)`);

      // A request with no push pending is not delayed.
      const t1 = Date.now();
      await request('/api/push/public-key');
      assert.ok(Date.now() - t1 < 500, 'no delay when nothing is pending');
    } finally {
      __setPushSenderForTests(async (s, payload) => { sent.push({ endpoint: s.endpoint, ...JSON.parse(payload) }); });
    }
  });

  it('test endpoint reports delivery per device, including push-service rejections', async () => {
    sent.length = 0;
    const ok = await request('/api/push/test', { method: 'POST', headers: auth(users.rider) });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.enabled, true);
    assert.equal(ok.data.subscriptions, 1);
    assert.deepEqual(ok.data.results.map(r => r.ok), [true]);
    assert.equal(ok.data.results[0].host, 'push.example.com');
    // Tapping the test opens the user's own portal, not the customer homepage.
    assert.equal(sent.find(s => s.endpoint === sub('rider').endpoint)?.url, '/rider');
    sent.length = 0;
    await request('/api/push/test', { method: 'POST', headers: auth(users.partner) });
    assert.equal(sent.find(s => s.endpoint === sub('partner').endpoint)?.url, '/partner');

    __setPushSenderForTests(async () => { const e = new Error('Received unexpected response code'); e.statusCode = 403; e.body = 'BadJwtToken'; throw e; });
    try {
      const bad = await request('/api/push/test', { method: 'POST', headers: auth(users.rider) });
      assert.equal(bad.data.results[0].ok, false);
      assert.equal(bad.data.results[0].statusCode, 403);
      assert.match(bad.data.results[0].message, /BadJwtToken/);
    } finally {
      __setPushSenderForTests(async (s, payload) => { sent.push({ endpoint: s.endpoint, ...JSON.parse(payload) }); });
    }

    const none = await request('/api/push/test', { method: 'POST', headers: auth(users.admin) });
    assert.equal(none.status, 200);
    const anon = await request('/api/push/test', { method: 'POST' });
    assert.equal(anon.status, 401);
  });

  it('unsubscribe stops notifications for that device', async () => {
    const res = await request('/api/push/unsubscribe', { method: 'POST', headers: auth(users.customer), body: { endpoint: sub('customer').endpoint } });
    assert.equal(res.status, 200);
    const id = `n_unsub_${run}`;
    orderIds.push(id);
    db.insert('orders', { id, userId: users.customer.id, riderId: users.rider.id, partnerId: users.partner.shopId, orderStatus: 'READY_FOR_PICKUP', lifecycleStatus: 'READY_FOR_PICKUP', deliveryPin: '1111', pickupCode: '2222' });
    sent.length = 0;
    await request(`/api/partner/orders/${id}/handover`, { method: 'POST', headers: auth(users.partner), body: { pickupCode: '2222' } });
    await flush();
    assert.ok(!sent.some(s => s.endpoint === sub('customer').endpoint));
  });

  it('admin document list returns metadata only; the image comes from the per-document endpoint; others are refused', async () => {
    const docId = `n_doc_${run}`;
    db.insert('userDocuments', { id: docId, userId: users.rider.id, docType: 'licenseDoc', data: 'data:image/jpeg;base64,AAAA', fileSize: 3 });
    try {
      const list = await request(`/api/admin/users/${users.rider.id}/documents`, { headers: auth(users.admin) });
      assert.equal(list.status, 200);
      const meta = list.data.find(d => d.id === docId);
      assert.ok(meta, JSON.stringify(list.data));
      assert.equal(meta.data, undefined, 'list must not carry image data');
      assert.equal(meta.mimeType, 'image/jpeg');

      const one = await request(`/api/admin/users/${users.rider.id}/documents/${docId}`, { headers: auth(users.admin) });
      assert.equal(one.data.data, 'data:image/jpeg;base64,AAAA');

      const asRider = await request(`/api/admin/users/${users.rider.id}/documents`, { headers: auth(users.rider) });
      assert.equal(asRider.status, 403);
    } finally {
      db.delete('userDocuments', docId);
    }
  });

  it('a rider without real customer ratings shows no rating (no invented 4.9)', async () => {
    db.update('users', users.rider.id, { rating: 4.9 }); // legacy default stored on old accounts
    const me = await request('/api/rider/me', { headers: auth(users.rider) });
    assert.equal(me.status, 200);
    assert.equal(me.data.rating, null);
    assert.equal(me.data.ratingCount, 0);

    db.update('users', users.rider.id, { rating: 4.6, ratingCount: 12 });
    const rated = await request('/api/rider/me', { headers: auth(users.rider) });
    assert.equal(rated.data.rating, 4.6);
  });
});

describe('Pickup handover is verified by the shop', () => {
  it('a rider cannot mark a packed order as picked up or out for delivery by themselves', async () => {
    const { canRoleExecuteTransition } = await import('../services/orderStateMachine.js');
    assert.equal(canRoleExecuteTransition('rider', 'PACKED', 'PICKED_UP'), false);
    assert.equal(canRoleExecuteTransition('rider', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'), false);
    assert.equal(canRoleExecuteTransition('partner', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'), true);
  });
});
