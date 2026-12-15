import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_order_policy_32bytes_long_enough!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';
process.env.MAX_ORDERS_PER_SLOT = '100000';

const { customerOrderPolicy } = await import('../services/orderPolicy.js');
const { db } = await import('../db.js');
const { getAvailableDeliverySlots } = await import('../services/deliverySlotService.js');

const slotIdAt = (d) => {
  // IST slot id for the 2-hour window starting at d's IST hour
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const end = String((ist.getUTCHours() + 2) % 24).padStart(2, '0');
  return `${ist.toISOString().slice(0, 10)}_${hh}-${end}`;
};

describe('cancellation & reschedule policy (pure rules)', () => {
  const now = new Date('2026-12-01T06:30:00Z'); // 12:00 IST
  const at = (minsFromNow) => new Date(now.getTime() + minsFromNow * 60000);

  it('express: free cancel within 5 minutes, never reschedulable', () => {
    const fresh = customerOrderPolicy({ deliveryType: 'express', orderStatus: 'CONFIRMED', createdAt: at(-3).toISOString() }, now);
    assert.equal(fresh.canCancel, true);
    assert.equal(fresh.canReschedule, false);
    const late = customerOrderPolicy({ deliveryType: 'express', orderStatus: 'CONFIRMED', createdAt: at(-6).toISOString() }, now);
    assert.equal(late.canCancel, false);
    assert.match(late.cancelReason, /5 minutes/);
  });

  it('scheduled: free until 2 hours before the slot, then closed', () => {
    const early = customerOrderPolicy({ orderStatus: 'CONFIRMED', deliverySlotId: slotIdAt(at(180)) }, now);
    assert.equal(early.canCancel, true);
    assert.equal(early.canReschedule, true);
    const close = customerOrderPolicy({ orderStatus: 'CONFIRMED', deliverySlotId: slotIdAt(at(90)) }, now);
    assert.equal(close.canCancel, false);
    assert.equal(close.canReschedule, false);
    assert.match(close.cancelReason, /2 hours/);
  });

  it('5-minute grace: a just-placed order for a slot starting soon can still be cancelled (not rescheduled)', () => {
    const just = customerOrderPolicy({ orderStatus: 'CONFIRMED', deliverySlotId: slotIdAt(at(90)), createdAt: at(-2).toISOString() }, now);
    assert.equal(just.canCancel, true);
    assert.equal(just.canReschedule, false);
    const older = customerOrderPolicy({ orderStatus: 'CONFIRMED', deliverySlotId: slotIdAt(at(90)), createdAt: at(-6).toISOString() }, now);
    assert.equal(older.canCancel, false);
  });

  it('packed or later: locked, even if orderStatus still says CONFIRMED', () => {
    const p = customerOrderPolicy({ orderStatus: 'CONFIRMED', lifecycleStatus: 'PACKED', deliverySlotId: slotIdAt(at(600)) }, now);
    assert.equal(p.canCancel, false);
    assert.equal(p.canReschedule, false);
  });

  it('reschedule limited to 2 times; unpaid orders cannot reschedule', () => {
    const slot = slotIdAt(at(600));
    assert.equal(customerOrderPolicy({ orderStatus: 'CONFIRMED', deliverySlotId: slot, rescheduleCount: 2 }, now).canReschedule, false);
    assert.equal(customerOrderPolicy({ orderStatus: 'PENDING_PAYMENT', deliverySlotId: slot }, now).canReschedule, false);
  });
});

describe('cancellation & reschedule endpoints', () => {
  let server, baseUrl;
  const run = Date.now().toString(36);
  const customer = { id: `op_c_${run}`, name: 'Cust', email: `op.c.${run}@example.com`, role: 'customer' };
  const admin = { id: `op_a_${run}`, name: 'Admin', email: `op.a.${run}@example.com`, role: 'admin' };
  const ids = [];
  const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
  const request = async (path, { method = 'GET', headers = {}, body } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  const addOrder = (extra) => {
    const o = { id: `op_o_${ids.length}_${run}`, orderNumber: `OP-${ids.length}-${run}`, userId: customer.id, orderStatus: 'CONFIRMED', lifecycleStatus: 'CONFIRMED', paymentStatus: 'PENDING', items: [], createdAt: new Date().toISOString(), ...extra };
    db.insert('orders', o); ids.push(o.id); return o;
  };
  let farSlots = [];

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [customer, admin].forEach(u => db.insert('users', u));
    const { slots } = await getAvailableDeliverySlots({ includeFull: false });
    const minStart = Date.now() + 2.5 * 3600000;
    farSlots = slots.filter(s => {
      const m = s.id.match(/^(\d{4}-\d{2}-\d{2})_(\d{2})/);
      return m && new Date(`${m[1]}T${m[2]}:00:00+05:30`).getTime() > minStart;
    });
  });
  after(async () => {
    ids.forEach(id => db.delete('orders', id));
    [customer, admin].forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  it('customer cannot cancel inside the 2-hour window; admin still can', async () => {
    const soon = addOrder({ deliverySlotId: slotIdAt(new Date(Date.now() + 60 * 60000)), createdAt: new Date(Date.now() - 10 * 60000).toISOString() });
    const blocked = await request(`/api/orders/${soon.id}/cancel`, { method: 'POST', headers: auth(customer) });
    assert.equal(blocked.status, 400);
    assert.match(blocked.data.error, /2 hours/);
    const byAdmin = await request(`/api/orders/${soon.id}/cancel`, { method: 'POST', headers: auth(admin) });
    assert.equal(byAdmin.status, 200, JSON.stringify(byAdmin.data));
  });

  it('customer can cancel well before the slot, and sees the policy on their order', async (t) => {
    if (farSlots.length === 0) return t.skip('no slot more than 2.5h away right now');
    const ok = addOrder({ deliverySlotId: farSlots[0].id });
    const view = await request(`/api/orders/${ok.id}`, { headers: auth(customer) });
    assert.equal(view.data.customerPolicy.canCancel, true);
    const res = await request(`/api/orders/${ok.id}/cancel`, { method: 'POST', headers: auth(customer) });
    assert.equal(res.status, 200, JSON.stringify(res.data));
  });

  it('reschedule moves the order to a new slot and counts it; a third time is refused', async (t) => {
    if (farSlots.length < 3) return t.skip('need 3 future slots');
    const o = addOrder({ deliverySlotId: farSlots[0].id, deliverySlot: farSlots[0].label });
    const r1 = await request(`/api/orders/${o.id}/reschedule`, { method: 'POST', headers: auth(customer), body: { deliverySlotId: farSlots[1].id } });
    assert.equal(r1.status, 200, JSON.stringify(r1.data));
    assert.equal(r1.data.order.deliverySlotId, farSlots[1].id);
    assert.equal(r1.data.order.rescheduleCount, 1);
    const same = await request(`/api/orders/${o.id}/reschedule`, { method: 'POST', headers: auth(customer), body: { deliverySlotId: farSlots[1].id } });
    assert.equal(same.status, 400);
    const r2 = await request(`/api/orders/${o.id}/reschedule`, { method: 'POST', headers: auth(customer), body: { deliverySlotId: farSlots[2].id } });
    assert.equal(r2.status, 200);
    const r3 = await request(`/api/orders/${o.id}/reschedule`, { method: 'POST', headers: auth(customer), body: { deliverySlotId: farSlots[0].id } });
    assert.equal(r3.status, 400);
    assert.match(r3.data.error, /at most 2/);
  });

  it('a cash-on-delivery order can move to a pre-order day until the open pre-order limit', async (t) => {
    const pre = farSlots.find(s => s.isPreorder);
    if (!pre) return t.skip('no pre-order slot on offer right now');
    const cod = { paymentMethod: 'Cash on Delivery', deliverySlotId: farSlots[0].id, deliverySlot: farSlots[0].label };
    const first = addOrder(cod);
    const move = () => request(`/api/orders/${first.id}/reschedule`, { method: 'POST', headers: auth(customer), body: { deliverySlotId: pre.id } });
    const open = Array.from({ length: 5 }, () => addOrder({ paymentMethod: 'Cash on Delivery', isPreorder: true }));
    const refused = await move();
    assert.equal(refused.status, 400, JSON.stringify(refused.data));
    assert.match(refused.data.error, /cash-on-delivery pre-orders/);
    open.forEach(o => db.delete('orders', o.id));
    const moved = await move();
    assert.equal(moved.status, 200, JSON.stringify(moved.data));
    assert.equal(moved.data.order.isPreorder, true);
  });

  it('express orders cannot be rescheduled; strangers cannot touch the order', async () => {
    const ex = addOrder({ deliveryType: 'express' });
    const r = await request(`/api/orders/${ex.id}/reschedule`, { method: 'POST', headers: auth(customer), body: { deliverySlotId: 'x' } });
    assert.equal(r.status, 400);
    const stranger = { id: `op_x_${run}`, name: 'Stranger', email: `op.x.${run}@example.com`, role: 'customer' };
    db.insert('users', stranger);
    try {
      assert.equal((await request(`/api/orders/${ex.id}/reschedule`, { method: 'POST', headers: auth(stranger), body: { deliverySlotId: 'x' } })).status, 403);
      assert.equal((await request(`/api/orders/${ex.id}/cancel`, { method: 'POST', headers: auth(stranger) })).status, 403);
    } finally {
      db.delete('users', stranger.id);
    }
  });
});
