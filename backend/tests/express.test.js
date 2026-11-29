import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_express_suite_32bytes_long_enough!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');
const { getExpressAvailability, EXPRESS_CONFIG } = await import('../services/expressDelivery.js');

// Build a Date for a given IST wall-clock time today.
const ist = (hh, mm) => new Date(`2026-12-01T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:30`);

describe('Express delivery', () => {
  let server, baseUrl;
  const run = Date.now().toString(36);
  const customer = { id: `ex_c_${run}`, name: 'Cust', email: `ex.c.${run}@example.com`, role: 'customer', phone: '9000000000' };
  const shop = { id: `ex_p_${run}`, shopId: `ex_shop_${run}`, name: 'Owner', shopName: 'Express Shop', email: `ex.p.${run}@example.com`, role: 'partner', approvalStatus: 'approved' };
  const rider = { id: `ex_r_${run}`, name: 'Rider', email: `ex.r.${run}@example.com`, role: 'rider', approvalStatus: 'approved', isOnline: true };
  let hidden = [];
  const orderIds = [];
  const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
  const request = async (path, { method = 'GET', headers = {}, body } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) };
  };

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    // Isolate from seed users so availability depends only on this test's shop and rider.
    hidden = db.get('users').filter(u => (u.role === 'partner' || u.role === 'rider') && u.approvalStatus === 'approved');
    hidden.forEach(u => db.update('users', u.id, { approvalStatus: 'hidden_for_test' }));
    [customer, shop, rider].forEach(u => db.insert('users', u));
  });
  after(async () => {
    orderIds.forEach(id => db.delete('orders', id));
    [customer, shop, rider].forEach(u => db.delete('users', u.id));
    hidden.forEach(u => db.update('users', u.id, { approvalStatus: 'approved' }));
    if (server) await new Promise(r => server.close(r));
  });

  it('is available during opening hours with a shop and an online rider; closed otherwise', async () => {
    const ok = await getExpressAvailability(ist(12, 0));
    assert.equal(ok.available, true);
    assert.equal(ok.fee, EXPRESS_CONFIG.fee);
    assert.equal(new Date(ok.promisedBy).getTime() - ist(12, 0).getTime(), EXPRESS_CONFIG.minutes * 60000);

    assert.equal((await getExpressAvailability(ist(5, 30))).available, false, 'before opening');
    assert.equal((await getExpressAvailability(ist(21, 0))).available, false, 'too late to deliver before closing');

    db.update('users', rider.id, { isOnline: false });
    const noRider = await getExpressAvailability(ist(12, 0));
    assert.equal(noRider.available, false);
    assert.match(noRider.reason, /rider/i);
    db.update('users', rider.id, { isOnline: true });

    db.update('users', shop.id, { acceptingOrders: false });
    assert.match((await getExpressAvailability(ist(12, 0))).reason, /shop/i);
    db.update('users', shop.id, { acceptingOrders: true });
  });

  it('default config is 90 minutes for ₹49', () => {
    assert.equal(EXPRESS_CONFIG.minutes, 90);
    assert.equal(EXPRESS_CONFIG.fee, 49);
  });

  // The order endpoints check availability at the real current time, so only assert when open now.
  it('an express COD order is charged the server fee, gets a promise time and no slot', async (t) => {
    const now = await getExpressAvailability();
    if (!now.available) { t.skip(`express closed at test time: ${now.reason}`); return; }
    const product = db.get('products').find(p => (p.stock ?? 0) > 2);
    const res = await request('/api/orders', {
      method: 'POST', headers: auth(customer),
      body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash', deliveryAddress: 'Express lane', deliveryType: 'express', expressFee: 0 }
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    const order = db.findById('orders', (res.data.order || res.data).id);
    orderIds.push(order.id);
    assert.equal(order.deliveryType, 'express');
    assert.equal(order.expressFee, 49, 'client-sent fee ignored');
    assert.equal(order.deliverySlotId, null);
    assert.ok(order.promisedBy);
    assert.match(order.deliverySlot, /Express/);
  });

  it('express is refused when no rider is online, scheduled still works', async () => {
    db.update('users', rider.id, { isOnline: false });
    try {
      const product = db.get('products').find(p => (p.stock ?? 0) > 2);
      const res = await request('/api/orders', {
        method: 'POST', headers: auth(customer),
        body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash', deliveryAddress: 'Lane', deliveryType: 'express' }
      });
      assert.equal(res.status, 400);
      const pub = await request('/api/delivery/express');
      assert.equal(pub.status, 200);
      assert.equal(pub.data.available, false);
    } finally {
      db.update('users', rider.id, { isOnline: true });
    }
  });
});
