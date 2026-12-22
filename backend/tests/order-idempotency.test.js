import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_idempotency_suite_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');

// "One checkout attempt, one order": double taps, retries and concurrent requests must never create a second order
describe('Order placement is idempotent', () => {
  let server, baseUrl, product, startStock;
  const run = Date.now().toString(36);
  const customer = { id: `idem_c_${run}`, name: 'Idem Cust', email: `idem.c.${run}@example.com`, role: 'customer', phone: '9000000001' };
  const other = { id: `idem_o_${run}`, name: 'Other Cust', email: `idem.o.${run}@example.com`, role: 'customer', phone: '9000000002' };
  const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
  const place = (u, key, qty = 1) => fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth(u), ...(key ? { 'Idempotency-Key': key } : {}) },
    body: JSON.stringify({ items: [{ productId: product.id, quantity: qty }], paymentMethod: 'cash', deliveryAddress: 'MG Road Bengaluru 560001', addressDetails: { pincode: '560001', city: 'Bengaluru', street: 'MG Road' } })
  }).then(async r => ({ status: r.status, data: await r.json().catch(() => null) }));
  const mine = (u) => db.get('orders').filter(o => o.userId === u.id);

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [customer, other].forEach(u => db.insert('users', u));
    product = db.get('products').find(p => (p.stock ?? 0) > 10);
    startStock = product.stock;
  });
  after(async () => {
    [customer, other].forEach(u => mine(u).forEach(o => db.delete('orders', o.id)));
    [customer, other].forEach(u => db.delete('users', u.id));
    if (product) db.update('products', product.id, { stock: startStock });
    if (server) await new Promise(r => server.close(r));
  });

  it('five concurrent requests with one key create exactly one order and take stock once', async () => {
    const key = `attempt-${run}-aaaa`;
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => place(customer, key)));
    const ok = results.filter(r => r.status === 201 || r.status === 200);
    assert.equal(ok.length, 5, JSON.stringify(results.map(r => r.status)));
    assert.equal(new Set(ok.map(r => r.data.id)).size, 1, 'every caller is told about the same order');
    assert.equal(mine(customer).length, 1, 'only one order exists');
    assert.equal(db.findById('products', product.id).stock, startStock - 1, 'stock was deducted once');
  });

  it('a later retry with the same key returns the original order instead of a new one', async () => {
    const first = mine(customer)[0];
    const retry = await place(customer, `attempt-${run}-aaaa`);
    assert.equal(retry.status, 200);
    assert.equal(retry.data.id, first.id);
    assert.equal(retry.data.duplicate, true);
    assert.equal(mine(customer).length, 1);
    assert.equal(db.findById('products', product.id).stock, startStock - 1);
  });

  it('a new key is a new, deliberate order', async () => {
    const res = await place(customer, `attempt-${run}-bbbb`);
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(mine(customer).length, 2);
    assert.equal(db.findById('products', product.id).stock, startStock - 2);
  });

  it('without a key, an identical double tap within seconds still makes one order', async () => {
    const [a, b] = await Promise.all([place(other, null), place(other, null)]);
    assert.ok([a.status, b.status].every(s => s === 201 || s === 200));
    assert.equal(a.data.id, b.data.id);
    assert.equal(mine(other).length, 1);
  });

  it('one customer\'s key cannot return another customer\'s order', async () => {
    const stolen = await place(other, `attempt-${run}-aaaa`);
    assert.equal(stolen.status, 201);
    assert.notEqual(stolen.data.userId, customer.id);
    assert.equal(mine(other).filter(o => o.requestKey === `attempt-${run}-aaaa`).length, 1);
  });

  it('a refused order frees its key so the customer can try again', async () => {
    const key = `attempt-${run}-cccc`;
    const tooMany = await place(customer, key, 100000);
    assert.ok(tooMany.status >= 400, `expected a refusal, got ${tooMany.status}`);
    const retry = await place(customer, key, 1);
    assert.equal(retry.status, 201, JSON.stringify(retry.data));
  });

  it('the website checkout route (/api/payments/create-order) is protected the same way', async () => {
    const key = `attempt-${run}-web1`;
    const send = () => fetch(`${baseUrl}/api/payments/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth(other), 'Idempotency-Key': key },
      body: JSON.stringify({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cod', deliveryAddress: 'MG Road Bengaluru 560001', addressDetails: { pincode: '560001', city: 'Bengaluru', street: 'MG Road' } })
    }).then(async r => ({ status: r.status, data: await r.json().catch(() => null) }));
    const before = mine(other).length;
    const results = await Promise.all([send(), send(), send()]);
    assert.ok(results.every(r => r.status === 200 || r.status === 201), JSON.stringify(results.map(r => [r.status, r.data?.error])));
    assert.equal(mine(other).length, before + 1, 'exactly one new order');
    await new Promise(r => setTimeout(r, 50));
    const later = await send();
    assert.equal(later.status, 200);
    assert.equal(later.data.duplicate, true);
    assert.equal(mine(other).length, before + 1);
  });

  const online = (headers, extra = {}) => fetch(`${baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'razorpay', deliveryAddress: 'MG Road Bengaluru 560001', addressDetails: { pincode: '560001', city: 'Bengaluru', street: 'MG Road', fullName: 'Guest Buyer', phone: '9000000099', email: `guest.${run}@example.com` }, ...extra })
  }).then(async r => ({ status: r.status, data: await r.json().catch(() => null) }));

  it('a guest who double taps (with the app\'s key) still gets one order', async () => {
    const key = `guest-${run}-0001`;
    const before = db.get('orders').filter(o => o.requestKey === key).length;
    const results = await Promise.all([1, 2, 3].map(() => online({ 'Idempotency-Key': key })));
    assert.ok(results.every(r => r.status === 200), JSON.stringify(results.map(r => [r.status, r.data?.error])));
    assert.equal(new Set(results.map(r => r.data.orderId)).size, 1);
    await new Promise(r => setTimeout(r, 50));
    assert.equal(db.get('orders').filter(o => o.requestKey === key).length, before + 1);
    db.get('orders').filter(o => o.requestKey === key).forEach(o => db.delete('orders', o.id));
  });

  it('an online order retried after a lost answer resumes the same payment instead of failing', async () => {
    const key = `resume-${run}-0001`;
    const first = await online({ ...auth(customer), 'Idempotency-Key': key });
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.ok(first.data.razorpayOrderId);
    await new Promise(r => setTimeout(r, 50));
    const again = await online({ ...auth(customer), 'Idempotency-Key': key });
    assert.equal(again.status, 200);
    assert.equal(again.data.orderId, first.data.orderId);
    assert.equal(again.data.razorpayOrderId, first.data.razorpayOrderId, 'same gateway order, so the customer can pay it');
    assert.equal(again.data.amount, first.data.amount);
    assert.ok(again.data.keyId);
    assert.equal(db.get('orders').filter(o => o.requestKey === key).length, 1);
  });
});
