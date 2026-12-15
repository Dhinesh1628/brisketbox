import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_cart_quote_32bytes_long_enough!';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

describe('cart quote', () => {
  let server, baseUrl, product;
  const quote = async (body) => {
    const res = await fetch(`${baseUrl}/api/cart/quote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    const list = await (await fetch(`${baseUrl}/api/products`)).json();
    product = list.find(p => p.inStock !== false && p.stock > 0 && p.price >= 100);
  });
  after(async () => { if (server) await new Promise(r => server.close(r)); });

  it('prices lines from the catalogue and ignores any price the client sends', async () => {
    const res = await quote({ items: [{ productId: product.id, selectedWeight: product.unit, quantity: 2, unitPrice: 1 }] });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.subtotal, product.price * 2);
    assert.equal(res.data.lines[0].unitPrice, product.price);
    assert.equal(res.data.lines[0].stock, product.stock);
    assert.equal(res.data.discount, 0);
  });

  it('explains why a coupon does not apply', async () => {
    const items = [{ productId: product.id, selectedWeight: product.unit, quantity: 1 }];
    assert.match((await quote({ items, couponCode: 'NOPE' })).data.couponError, /invalid/);
    const res = await quote({ items: [{ ...items[0], quantity: 5 }], couponCode: 'WELCOME50' });
    assert.match(res.data.couponError, /sign in/i);
    assert.equal(res.data.discount, 0);
  });

  it('marks a product that no longer exists and refuses an empty cart', async () => {
    const res = await quote({ items: [{ productId: 'gone', selectedWeight: '500g', quantity: 1 }] });
    assert.deepEqual(res.data.lines[0], { productId: 'gone', selectedWeight: '500g', unitPrice: null, stock: 0 });
    assert.equal((await quote({ items: [] })).status, 400);
  });
});
