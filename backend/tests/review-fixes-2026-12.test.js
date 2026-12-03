// Regression tests for the December 2026 review fixes: async error handling, shop decline,
// orderStatus/lifecycleStatus kept in step, rider offer acceptance, stock ownership, chatbot
// privacy and coupons, and zod v4 validation details.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';

process.env.NODE_ENV = 'test'; // disables the server's background timers so the process can exit
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_review_fixes_suite_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

let server;
let baseUrl;
const JWT_SECRET = process.env.JWT_SECRET;

const request = async (path, options = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
    // A hanging request (the old Express 4 async bug) fails the test instead of stalling the run.
    signal: AbortSignal.timeout(8000)
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
};
const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, JWT_SECRET, { expiresIn: '1h' })}` });

describe('Review fixes (2026-12)', () => {
  const run = Date.now().toString(36);
  const users = {
    customer: { id: `rf_cust_${run}`, name: 'Review Customer', email: `rf.cust.${run}@example.com`, role: 'customer', phone: '+919811100001' },
    other: { id: `rf_other_${run}`, name: 'Other Customer', email: `rf.other.${run}@example.com`, role: 'customer', phone: '+919822200002' },
    shopA: { id: `rf_partA_${run}`, shopId: `rf_shopA_${run}`, shopName: 'Shop A', name: 'Owner A', email: `rf.a.${run}@example.com`, role: 'partner', approvalStatus: 'approved' },
    shopB: { id: `rf_partB_${run}`, shopId: `rf_shopB_${run}`, shopName: 'Shop B', name: 'Owner B', email: `rf.b.${run}@example.com`, role: 'partner', approvalStatus: 'approved' },
    rider: { id: `rf_rider_${run}`, name: 'Review Rider', email: `rf.rider.${run}@example.com`, role: 'rider', approvalStatus: 'approved', isOnline: true },
    admin: { id: `rf_admin_${run}`, name: 'Admin', email: `rf.admin.${run}@example.com`, role: 'admin' }
  };
  const orderIds = [];
  const productIds = [];
  let hidden = [];

  const newOrder = (suffix, extra = {}) => {
    const id = `rf_order_${suffix}_${run}`;
    orderIds.push(id);
    db.insert('orders', {
      id, orderNumber: `BB-RF-${suffix}-${run}`, userId: users.customer.id, customerPhone: users.customer.phone,
      partnerId: users.shopA.shopId, partnerAssignedAt: new Date().toISOString(),
      orderStatus: 'CONFIRMED', lifecycleStatus: 'CONFIRMED', status: 'Preparing',
      paymentMethod: 'Cash on Delivery (Pay at Doorstep)', paymentStatus: 'PENDING',
      items: [], total: 500, totalAmount: 500, deliveryPin: '4321', pickupCode: '1234',
      trackingCode: `BB-TRK-RF${suffix}`, createdAt: new Date().toISOString(), ...extra
    });
    return id;
  };

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(resolve => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; resolve(); }); });
    Object.values(users).forEach(u => db.insert('users', u));
    // Only our two shops / one rider are dispatchable, so reassignment is deterministic.
    hidden = db.get('users').filter(u => (u.role === 'partner' || u.role === 'rider') && u.approvalStatus === 'approved' && !Object.values(users).some(x => x.id === u.id));
    hidden.forEach(u => db.update('users', u.id, { approvalStatus: 'hidden_for_test' }));
  });

  after(async () => {
    hidden.forEach(u => db.update('users', u.id, { approvalStatus: 'approved' }));
    orderIds.forEach(id => db.delete('orders', id));
    productIds.forEach(id => db.delete('products', id));
    Object.values(users).forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  it('answers a throwing async route with an error instead of hanging', async () => {
    const product = db.get('products').find(p => (p.stock ?? 0) > 2);
    // A numeric deliverySlotId makes the handler call .trim() on a number after its first await.
    const res = await request('/api/orders', {
      method: 'POST', headers: auth(users.customer),
      body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash', deliverySlotId: 12345 }
    });
    assert.equal(res.status, 500);
    assert.ok(res.data?.error);
  });

  it('returns field details for zod v4 validation errors', async () => {
    const res = await request('/api/admin/coolers/BOX-X/action', { method: 'POST', headers: auth(users.admin), body: { action: 'explode' } });
    assert.equal(res.status, 400);
    assert.equal(res.data.error, 'Validation failed');
    assert.ok(Array.isArray(res.data.details) && res.data.details.length > 0);
    assert.equal(res.data.details[0].field, 'action');
  });

  it('lets a shop decline a new order: it goes to the next shop instead of a 403', async () => {
    const id = newOrder('decline');
    const res = await request(`/api/partner/orders/${id}/status`, {
      method: 'PATCH', headers: auth(users.shopA),
      body: { status: 'Cancelled by Store', lifecycleStatus: 'CANCELLED', declineReason: 'Out of Stock' }
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.declined, true);
    assert.equal(res.data.reassigned, true);
    const order = db.findById('orders', id);
    assert.equal(order.partnerId, users.shopB.shopId, 'offered to the other shop');
    assert.equal(order.orderStatus, 'CONFIRMED', 'still a live order for the customer');
    assert.equal(order.partnerDeclineHistory.at(-1).reason, 'declined_by_shop');
    assert.equal(order.partnerDeclineHistory.at(-1).note, 'Out of Stock');

    // Shop A gave the order up, so it can no longer act on it.
    const again = await request(`/api/partner/orders/${id}/status`, {
      method: 'PATCH', headers: auth(users.shopA), body: { lifecycleStatus: 'CANCELLED' }
    });
    assert.equal(again.status, 403);
  });

  it('refuses to decline an order the shop already accepted', async () => {
    const id = newOrder('accepted', { lifecycleStatus: 'PREPARING', orderStatus: 'PREPARING', partnerAcceptedAt: new Date().toISOString() });
    const res = await request(`/api/partner/orders/${id}/status`, {
      method: 'PATCH', headers: auth(users.shopA), body: { lifecycleStatus: 'CANCELLED' }
    });
    assert.equal(res.status, 400);
    assert.equal(db.findById('orders', id).partnerId, users.shopA.shopId);
  });

  it('keeps orderStatus in step with the shop, and the customer can still cancel while it is being cut', async () => {
    const id = newOrder('sync');
    const accept = await request(`/api/partner/orders/${id}/status`, {
      method: 'PATCH', headers: auth(users.shopA), body: { status: 'Preparing Cut', lifecycleStatus: 'PREPARING' }
    });
    assert.equal(accept.status, 200, JSON.stringify(accept.data));
    assert.equal(db.findById('orders', id).orderStatus, 'PREPARING', 'tracking page reads orderStatus');

    const cancel = await request(`/api/orders/${id}/cancel`, { method: 'POST', headers: auth(users.customer), body: { reason: 'Changed my mind' } });
    assert.equal(cancel.status, 200, JSON.stringify(cancel.data));
    assert.equal(db.findById('orders', id).orderStatus, 'CANCELLED');

    const id2 = newOrder('pack', { lifecycleStatus: 'PREPARING', orderStatus: 'PREPARING', partnerAcceptedAt: new Date().toISOString() });
    const pack = await request(`/api/partner/orders/${id2}/status`, {
      method: 'PATCH', headers: auth(users.shopA), body: { status: 'Cold Box Packed', lifecycleStatus: 'READY_FOR_PICKUP' }
    });
    assert.equal(pack.status, 200, JSON.stringify(pack.data));
    const packed = db.findById('orders', id2);
    assert.equal(packed.lifecycleStatus, 'PACKED');
    assert.equal(packed.orderStatus, 'PACKED');
  });

  it('admin status changes move lifecycleStatus too; a status-less update changes no stage', async () => {
    const id = newOrder('admin');
    const res = await request(`/api/orders/${id}/status`, { method: 'PATCH', headers: auth(users.admin), body: { status: 'PREPARING' } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    let order = db.findById('orders', id);
    assert.equal(order.orderStatus, 'PREPARING');
    assert.equal(order.lifecycleStatus, 'PREPARING');
    assert.ok(order.lifecycleTimestamps?.preparingAt);

    const next = await request(`/api/orders/${id}/status`, { method: 'PATCH', headers: auth(users.admin), body: { status: 'PACKED' } });
    assert.equal(next.status, 200, JSON.stringify(next.data));

    // A GPS-style update with no status must not roll the order back to CONFIRMED.
    const ping = await request(`/api/orders/${id}/status`, { method: 'PATCH', headers: auth(users.admin), body: { riderLocation: { lat: 12.9, lng: 77.6 } } });
    assert.equal(ping.status, 200, JSON.stringify(ping.data));
    order = db.findById('orders', id);
    assert.equal(order.orderStatus, 'READY_FOR_PICKUP');
    assert.equal(order.lifecycleStatus, 'READY_FOR_PICKUP');
    assert.equal(order.riderLocation.lat, 12.9);
  });

  it('only the rider a run is offered to can accept it', async () => {
    const unassigned = newOrder('offer_none', { riderId: null });
    const res = await request(`/api/rider/orders/${unassigned}/accept`, { method: 'POST', headers: auth(users.rider) });
    assert.equal(res.status, 409);
    assert.ok(!db.findById('orders', unassigned).riderAcceptedAt);

    const mine = newOrder('offer_mine', { riderId: users.rider.id });
    const ok = await request(`/api/rider/orders/${mine}/accept`, { method: 'POST', headers: auth(users.rider) });
    assert.equal(ok.status, 200);
    assert.ok(db.findById('orders', mine).riderAcceptedAt);
  });

  it('a shop cannot change stock on another shop\'s product', async () => {
    const id = `rf_prod_${run}`;
    productIds.push(id);
    db.insert('products', { id, name: 'Shop B Special', category: 'Mutton', price: 500, stock: 10, inStock: true, partnerId: users.shopB.shopId });
    const denied = await request(`/api/partner/products/${id}/stock`, { method: 'PATCH', headers: auth(users.shopA), body: { stock: 0 } });
    assert.equal(denied.status, 403);
    assert.equal(db.findById('products', id).stock, 10);
    const allowed = await request(`/api/partner/products/${id}/stock`, { method: 'PATCH', headers: auth(users.shopB), body: { stock: 4 } });
    assert.equal(allowed.status, 200);
    assert.equal(db.findById('products', id).stock, 4);
  });

  it('chatbot order lookup only uses the signed-in customer\'s own phone', async () => {
    newOrder('chat');
    // Anonymous caller naming someone else's phone gets nothing.
    const anon = await request('/api/whatsapp/chatbot/chat', { method: 'POST', body: { message: 'where is my order', phone: users.customer.phone } });
    assert.equal(anon.status, 200);
    assert.doesNotMatch(anon.data.reply, /BB-TRK-RF/);
    // Another signed-in customer cannot read it either.
    const other = await request('/api/whatsapp/chatbot/chat', { method: 'POST', headers: auth(users.other), body: { message: 'where is my order', phone: users.customer.phone } });
    assert.doesNotMatch(other.data.reply, /BB-TRK-RF/);
    // The owner sees their own order.
    const own = await request('/api/whatsapp/chatbot/chat', { method: 'POST', headers: auth(users.customer), body: { message: 'where is my order' } });
    assert.match(own.data.reply, /BB-TRK-RFchat/);
  });

  it('chatbot only offers real coupons, and only one the cart qualifies for', async () => {
    const { COUPON_REGISTRY } = await import('../services/couponService.js');
    const empty = await request('/api/whatsapp/chatbot/chat', { method: 'POST', body: { message: 'show deals' } });
    assert.doesNotMatch(empty.data.reply, /FRESH20/);
    assert.equal(empty.data.action, undefined, 'nothing applied to an empty cart');

    const big = await request('/api/whatsapp/chatbot/chat', { method: 'POST', body: { message: 'show deals', cartSummary: { subtotal: 900, items: [] } } });
    assert.equal(big.data.action.type, 'APPLY_COUPON');
    const coupon = COUPON_REGISTRY[big.data.action.code];
    assert.ok(coupon, 'applied code exists in the registry');
    assert.ok(900 >= coupon.minOrderValue);
  });
});
