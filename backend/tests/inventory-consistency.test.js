import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_inventory_suite_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');

// Stock must always equal what is genuinely left: no overselling, no leaks on failure, no double restores
describe('Inventory stays consistent', () => {
  let server, baseUrl, product, originalStock;
  const run = Date.now().toString(36);
  const customers = [1, 2, 3, 4, 5].map(n => ({ id: `inv_c${n}_${run}`, name: `Buyer ${n}`, email: `inv.c${n}.${run}@example.com`, role: 'customer', phone: `90000001${n}0` }));
  const admin = { id: `inv_a_${run}`, name: 'Admin', email: `inv.a.${run}@example.com`, role: 'admin' };
  const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
  const api = (path, u, body, method = 'POST') => fetch(`${baseUrl}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...auth(u) }, body: body ? JSON.stringify(body) : undefined
  }).then(async r => ({ status: r.status, data: await r.json().catch(() => null) }));
  const order = (u, qty = 1) => api('/api/orders', u, {
    items: [{ productId: product.id, quantity: qty }], paymentMethod: 'cash', deliveryAddress: 'MG Road Bengaluru 560001',
    addressDetails: { pincode: '560001', city: 'Bengaluru', street: 'MG Road' }
  });
  const stock = () => db.findById('products', product.id).stock;
  const setStock = (n) => db.update('products', product.id, { stock: n });

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [...customers, admin].forEach(u => db.insert('users', u));
    product = db.get('products').find(p => (p.stock ?? 0) > 10);
    originalStock = product.stock;
  });
  after(async () => {
    db.get('orders').filter(o => customers.some(c => c.id === o.userId)).forEach(o => db.delete('orders', o.id));
    [...customers, admin].forEach(u => db.delete('users', u.id));
    if (product) setStock(originalStock);
    if (server) await new Promise(r => server.close(r));
  });

  it('five buyers racing for the last unit: exactly one gets it, stock ends at 0, never negative', async () => {
    setStock(1);
    const results = await Promise.all(customers.map(c => order(c)));
    const won = results.filter(r => r.status === 201);
    assert.equal(won.length, 1, JSON.stringify(results.map(r => r.status)));
    assert.ok(results.filter(r => r.status !== 201).every(r => r.status === 409), 'the others are told it ran out');
    assert.equal(stock(), 0);
  });

  it('a refused order (not enough stock) leaves stock exactly as it was', async () => {
    setStock(3);
    const res = await order(customers[0], 5);
    assert.ok(res.status >= 400);
    assert.equal(stock(), 3);
  });

  it('cancelling gives the stock back once, and a second cancel does not give it back again', async () => {
    setStock(5);
    const placed = await order(customers[1], 2);
    assert.equal(placed.status, 201, JSON.stringify(placed.data));
    assert.equal(stock(), 3);
    const id = placed.data.id;
    const [a, b] = await Promise.all([api(`/api/orders/${id}/cancel`, admin), api(`/api/orders/${id}/cancel`, admin)]);
    assert.ok([a.status, b.status].includes(200), JSON.stringify([a.status, b.status, a.data, b.data]));
    assert.equal(stock(), 5, 'restored exactly once, not twice');
    const third = await api(`/api/orders/${id}/cancel`, admin);
    assert.ok(third.status >= 400);
    assert.equal(stock(), 5);
  });

  it('many sequential orders drain stock exactly and the next one is refused', async () => {
    // a fresh key per order marks each as a deliberate, separate purchase
    setStock(3);
    let made = 0;
    for (let i = 0; i < 5; i++) {
      const r = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...auth(customers[i]), 'Idempotency-Key': `drain-${run}-${i}-x` },
        body: JSON.stringify({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash', deliveryAddress: 'MG Road Bengaluru 560001', addressDetails: { pincode: '560001', city: 'Bengaluru', street: 'MG Road' } })
      });
      if (r.status === 201) made++;
    }
    assert.equal(made, 3);
    assert.equal(stock(), 0);
  });

  it('cancelling an order gives its coupon use back', async () => {
    setStock(5);
    const used = () => (db.get('couponUsages') || []).filter(u => u.userId === customers[2].id);
    const res = await api('/api/orders', customers[2], {
      items: [{ productId: product.id, quantity: 2 }], paymentMethod: 'cash', couponCode: 'FREESHIP', deliveryAddress: 'MG Road Bengaluru 560001',
      addressDetails: { pincode: '560001', city: 'Bengaluru', street: 'MG Road' }
    });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.couponCode, 'FREESHIP', 'the coupon applied to this cart');
    assert.equal(used().length, 1, 'the coupon use was recorded');
    const cancelled = await api(`/api/orders/${res.data.id}/cancel`, admin);
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.data));
    assert.equal(used().length, 0, 'the coupon use went back');
  });
});
