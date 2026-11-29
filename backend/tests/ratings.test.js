import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_ratings_suite_32bytes_long_enough!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');

let server;
let baseUrl;
const request = async (path, { method = 'GET', headers = {}, body } = {}) => {
  const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
};
const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });

describe('Delivery ratings', () => {
  const run = Date.now().toString(36);
  const customer = { id: `rt_c_${run}`, name: 'Rater', email: `rt.c.${run}@example.com`, role: 'customer' };
  const stranger = { id: `rt_s_${run}`, name: 'Other', email: `rt.s.${run}@example.com`, role: 'customer' };
  const rider = { id: `rt_r_${run}`, name: 'Ravi', email: `rt.r.${run}@example.com`, role: 'rider', approvalStatus: 'approved', rating: 4, ratingCount: 3 };
  const partner = { id: `rt_p_${run}`, shopId: `rt_shop_${run}`, name: 'Owner', shopName: 'Rate Shop', email: `rt.p.${run}@example.com`, role: 'partner', approvalStatus: 'approved' };
  const delivered = { id: `rt_o1_${run}`, userId: customer.id, riderId: rider.id, partnerId: partner.shopId, orderStatus: 'DELIVERED', lifecycleStatus: 'DELIVERED' };
  const onRoad = { id: `rt_o2_${run}`, userId: customer.id, riderId: rider.id, partnerId: partner.shopId, orderStatus: 'OUT_FOR_DELIVERY', lifecycleStatus: 'OUT_FOR_DELIVERY' };

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [customer, stranger, rider, partner].forEach(u => db.insert('users', u));
    [delivered, onRoad].forEach(o => db.insert('orders', o));
  });
  after(async () => {
    [delivered, onRoad].forEach(o => db.delete('orders', o.id));
    [customer, stranger, rider, partner].forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  it('only the ordering customer can rate, and only after delivery', async () => {
    assert.equal((await request(`/api/orders/${delivered.id}/rate`, { method: 'POST', headers: auth(stranger), body: { riderRating: 5 } })).status, 403);
    assert.equal((await request(`/api/orders/${delivered.id}/rate`, { method: 'POST', headers: auth(rider), body: { riderRating: 5 } })).status, 403);
    assert.equal((await request(`/api/orders/${onRoad.id}/rate`, { method: 'POST', headers: auth(customer), body: { riderRating: 5 } })).status, 400);
  });

  it('rejects ratings outside 1-5 or empty submissions', async () => {
    for (const body of [{ riderRating: 0 }, { riderRating: 6 }, { shopRating: 4.5 }, { riderRating: '5' }, {}]) {
      const r = await request(`/api/orders/${delivered.id}/rate`, { method: 'POST', headers: auth(customer), body });
      assert.equal(r.status, 400, JSON.stringify(body));
    }
  });

  it('updates the rider and shop averages, and cannot be submitted twice', async () => {
    const r = await request(`/api/orders/${delivered.id}/rate`, { method: 'POST', headers: auth(customer), body: { riderRating: 2, shopRating: 5, comment: 'Shop great, rider late' } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.order.customerRating.riderRating, 2);

    const riderAfter = db.findById('users', rider.id);
    assert.equal(riderAfter.ratingCount, 4);
    assert.equal(riderAfter.rating, 3.5); // (4*3 + 2) / 4
    const shopAfter = db.findById('users', partner.id);
    assert.equal(shopAfter.ratingCount, 1);
    assert.equal(shopAfter.rating, 5);

    const again = await request(`/api/orders/${delivered.id}/rate`, { method: 'POST', headers: auth(customer), body: { riderRating: 5 } });
    assert.equal(again.status, 409);
    assert.equal(db.findById('users', rider.id).ratingCount, 4, 'not counted twice');

    const shopMe = await request('/api/partner/me', { headers: auth(partner) });
    assert.equal(shopMe.data.rating, 5);
    assert.equal(shopMe.data.ratingCount, 1);
  });
});
