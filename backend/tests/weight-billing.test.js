import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { packGrams, computeWeightAdjustment, splitWeightRefund } from '../services/weightBilling.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_weight_billing_32bytes_long_enough!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

describe('weight billing: calculation', () => {
  it('parses pack sizes and ignores non-weight packs', () => {
    assert.equal(packGrams('500g'), 500);
    assert.equal(packGrams('1kg'), 1000);
    assert.equal(packGrams('1.5 kg'), 1500);
    assert.equal(packGrams('800 g'), 800);
    assert.equal(packGrams('12 Eggs'), null);
  });

  const order = {
    subtotal: 1500, discountAmount: 0,
    items: [
      { productId: 'a', name: 'Chicken', price: 300, quantity: 2, netWeight: '500g' },   // line 600, 1000g
      { productId: 'b', name: 'Mutton', price: 900, quantity: 1, netWeight: '1kg' },     // line 900, 1000g
      { productId: 'e', name: 'Eggs', price: 90, quantity: 1, netWeight: '12 Eggs' }
    ]
  };

  it('refunds an underweight line proportionally, using server-side ordered weight', () => {
    const r = computeWeightAdjustment(order, [
      { productId: 'a', targetGrams: 1, weighedGrams: 900 },   // client target ignored; 10% short
      { productId: 'b', weighedGrams: 1000 }
    ]);
    assert.equal(r.amount, 60);
    assert.deepEqual(r.items.map(i => [i.productId, i.orderedGrams, i.packedGrams, i.refund]), [['a', 1000, 900, 60]]);
  });

  it('ignores scale noise within 2%, overweight packs, eggs, and implausible readings', () => {
    assert.equal(computeWeightAdjustment(order, [{ productId: 'a', weighedGrams: 985 }]).amount, 0);
    assert.equal(computeWeightAdjustment(order, [{ productId: 'a', weighedGrams: 1300 }]).amount, 0);
    assert.equal(computeWeightAdjustment(order, [{ productId: 'e', weighedGrams: 1 }]).amount, 0);
    assert.equal(computeWeightAdjustment(order, [{ productId: 'a', weighedGrams: 99999 }]).amount, 0);
    assert.equal(computeWeightAdjustment(order, [{ productId: 'a', weighedGrams: 'abc' }]).amount, 0);
  });

  it('never refunds more than was paid for the goods', () => {
    const r = computeWeightAdjustment({ ...order, subtotal: 1500, discountAmount: 1480 }, [{ productId: 'b', weighedGrams: 0 }]);
    assert.equal(r.amount, 20);
  });

  it('settles against cash due first, then wallet', () => {
    assert.deepEqual(splitWeightRefund({ paymentStatus: 'PENDING', totalAmount: 500 }, 60), { codReduced: 60, walletCredited: 0 });
    assert.deepEqual(splitWeightRefund({ paymentStatus: 'PAID', totalAmount: 500 }, 60), { codReduced: 0, walletCredited: 60 });
    assert.deepEqual(splitWeightRefund({ paymentStatus: 'PENDING', totalAmount: 40 }, 60), { codReduced: 40, walletCredited: 20 });
  });
});

describe('weight billing: packing endpoint', () => {
  let server, baseUrl, db;
  const run = Date.now().toString(36);
  const customer = { id: `wb_c_${run}`, name: 'Cust', email: `wb.c.${run}@example.com`, role: 'customer', walletBalance: 0 };
  const partner = { id: `wb_p_${run}`, shopId: `wb_shop_${run}`, name: 'Owner', shopName: 'WB Shop', email: `wb.p.${run}@example.com`, role: 'partner', approvalStatus: 'approved' };
  const base = (id, extra) => ({
    id, orderNumber: id, userId: customer.id, partnerId: partner.shopId, orderStatus: 'PREPARING', lifecycleStatus: 'PREPARING',
    subtotal: 600, discountAmount: 0, items: [{ productId: 'pa', name: 'Chicken', price: 300, quantity: 2, netWeight: '500g' }], ...extra
  });
  const cod = base(`wb_cod_${run}`, { paymentStatus: 'PENDING', totalAmount: 640, total: 640 });
  const paid = base(`wb_paid_${run}`, { paymentStatus: 'PAID', totalAmount: 640, total: 640 });
  const exact = base(`wb_exact_${run}`, { paymentStatus: 'PENDING', totalAmount: 640, total: 640 });
  const request = async (path, { method = 'GET', headers = {}, body } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  const auth = { Authorization: `Bearer ${jwt.sign({ id: partner.id, email: partner.email, role: 'partner' }, process.env.JWT_SECRET, { expiresIn: '1h' })}` };
  const pack = (orderId, grams) => request(`/api/partner/orders/${orderId}/status`, {
    method: 'PATCH', headers: auth,
    body: { status: 'Cold Box Packed', lifecycleStatus: 'READY_FOR_PICKUP', coolerId: 'BOX-1', itemPrepList: [{ productId: 'pa', name: 'Chicken', targetGrams: 1000, weighedGrams: grams }] }
  });

  before(async () => {
    ({ db } = await import('../db.js'));
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [customer, partner].forEach(u => db.insert('users', u));
    [cod, paid, exact].forEach(o => db.insert('orders', o));
  });
  after(async () => {
    [cod, paid, exact].forEach(o => db.delete('orders', o.id));
    [customer, partner].forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  it('cash order packed 10% short: the cash to collect drops by the refund', async () => {
    const r = await pack(cod.id, 900);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.weightAdjustment.amount, 60);
    assert.equal(r.data.weightAdjustment.codReduced, 60);
    assert.equal(db.findById('orders', cod.id).totalAmount, 580);
  });

  it('prepaid order packed short: the refund goes to the customer wallet, once', async () => {
    const r = await pack(paid.id, 900);
    assert.equal(r.data.weightAdjustment.walletCredited, 60);
    assert.equal(db.findById('users', customer.id).walletBalance, 60);
    assert.equal(db.findById('orders', paid.id).totalAmount, 640, 'prepaid total unchanged');
    await pack(paid.id, 500); // packing again must not refund again
    assert.equal(db.findById('users', customer.id).walletBalance, 60);
  });

  it('full-weight pack: no adjustment', async () => {
    const r = await pack(exact.id, 1000);
    assert.equal(r.data.weightAdjustment ?? null, null);
    assert.equal(db.findById('orders', exact.id).totalAmount, 640);
  });
});
