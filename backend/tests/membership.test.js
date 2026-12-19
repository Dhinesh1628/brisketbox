import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_membership_key_32bytes_xx';
process.env.RAZORPAY_KEY_ID = 'rzp_test_membership';
process.env.RAZORPAY_KEY_SECRET = 'test_membership_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_membership_webhook';

const localBinaryPath = 'C:\\Users\\dines\\.cache\\mongodb-binaries\\mongod-x64-win32-5.0.19.exe';
const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync(localBinaryPath) ? localBinaryPath : undefined);
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
  binary: systemBinary ? { systemBinary } : { version: '7.0.14' }
});
process.env.MONGODB_URI = replSet.getUri();

const { default: app } = await import('../server.js');
const { connectMongoDB } = await import('../mongo.js');
const { db } = await import('../db.js');
const { setRazorpayClient } = await import('../services/razorpayClient.js');
const { calculateOrderPricing } = await import('../services/pricingService.js');
const { Membership } = await import('../models/Membership.js');

const run = Date.now().toString(36);
const admin = { id: `mem_a_${run}`, name: 'Admin', email: `mem.a.${run}@x.in`, role: 'admin', approvalStatus: 'approved' };
const buyer = { id: `mem_c_${run}`, name: 'Buyer', email: `mem.c.${run}@x.in`, role: 'customer', approvalStatus: 'approved' };
const product = { id: `mem_prod_${run}`, name: 'Test cut', price: 320, unit: '500g', category: 'Chicken' };
const bearer = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, role: u.role, email: u.email }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
const call = (method, path, user = buyer) => request(app)[method](`/api/membership${path}`).set(bearer(user));
const sign = (order, payment) => crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${order}|${payment}`).digest('hex');
const price = () => calculateOrderPricing({ items: [{ productId: product.id, quantity: 1 }], user: buyer });

describe('Membership', () => {
  let orderCount = 0;
  const orders = new Map();
  before(async () => {
    await connectMongoDB();
    for (const u of [admin, buyer]) {
      db.insert('users', u);
      await mongoose.connection.collection('users').updateOne({ id: u.id }, { $set: { ...u } }, { upsert: true }); // db.insert may have saved it already
    }
    db.insert('products', product);
    setRazorpayClient({
      orders: { create: async ({ amount }) => { const id = `order_${run}_${++orderCount}`; orders.set(id, amount); return { id }; } },
      payments: { fetch: async (id) => { const orderId = id.replace('pay_', 'order_'); return { order_id: orderId, currency: 'INR', amount: orders.get(orderId), status: 'captured' }; } }
    });
  });
  after(async () => {
    [admin, buyer].forEach((u) => db.delete('users', u.id));
    db.delete('products', product.id);
    setRazorpayClient(null);
    await mongoose.disconnect();
    await replSet.stop().catch(() => {});
  });

  it('starts closed, with the three proposed plans', async () => {
    const res = await request(app).get('/api/membership/plans');
    assert.equal(res.body.salesOpen, false);
    assert.deepEqual(res.body.plans.map((p) => p.monthlyPrice), [0, 99, 199]);
    assert.equal((await call('post', '/checkout').send({ planId: 'fresh_plus' })).status, 403);
  });

  it('only an admin can open sales, and not while a promised discount is unset', async () => {
    assert.equal((await call('put', '/admin/settings').send({ salesOpen: true })).status, 403);
    const { plans } = (await call('get', '/admin/plans', admin)).body;
    await call('put', '/admin/plans/fresh_plus', admin).send({ ...plans[1], discountPercent: 0 });
    assert.equal((await call('put', '/admin/settings', admin).send({ salesOpen: true })).status, 400);
    for (const [id, discountPercent] of [['fresh_plus', 5], ['meat_lover', 10]]) {
      const plan = plans.find((p) => p.id === id);
      assert.equal((await call('put', `/admin/plans/${id}`, admin).send({ ...plan, discountPercent })).status, 200);
    }
    assert.equal((await call('put', '/admin/settings', admin).send({ salesOpen: true })).status, 200);
  });

  it('activates only a correctly signed payment, then prices orders for the member', async () => {
    const before = await price();
    assert.equal(before.shippingFee, 40);
    const checkout = await call('post', '/checkout').send({ planId: 'fresh_plus', billing: 'monthly', amount: 1 });
    assert.equal(checkout.body.amount, 9900);
    const orderId = checkout.body.razorpayOrderId;
    const paymentId = orderId.replace('order_', 'pay_');
    const body = { razorpay_order_id: orderId, razorpay_payment_id: paymentId };
    assert.equal((await call('post', '/verify').send({ ...body, razorpay_signature: 'forged' })).status, 400);
    assert.equal((await call('get', '/me')).body.active, null);
    assert.equal((await call('post', '/verify').send({ ...body, razorpay_signature: sign(orderId, paymentId) })).status, 200);
    await call('post', '/verify').send({ ...body, razorpay_signature: sign(orderId, paymentId) });
    assert.equal((await call('get', '/me')).body.history.length, 1);
    const after = await price();
    assert.equal(after.shippingFee, 0);
    assert.equal(after.memberDiscount, 16);
    assert.equal(after.netPayable, 304);

    // four free deliveries a month, then the fee is back
    const used = [1, 2, 3, 4].map((n) => ({ id: `o_${run}_${n}`, orderNumber: `o_${run}_${n}`, userId: buyer.id, memberFreeDelivery: true, createdAt: new Date(), orderStatus: 'ORDER_PLACED', paymentStatus: 'PAID' }));
    await mongoose.connection.collection('orders').insertMany(used);
    assert.equal((await price()).shippingFee, 40);
    assert.equal((await call('get', '/me')).body.active.freeDeliveriesLeft, 0);
    await mongoose.connection.collection('orders').updateOne({ id: used[0].id }, { $set: { orderStatus: 'CANCELLED' } });
    assert.equal((await price()).shippingFee, 0);
  });

  it('refuses a second plan while one runs, and cancelling keeps the paid time', async () => {
    assert.equal((await call('post', '/checkout').send({ planId: 'meat_lover' })).status, 409);
    assert.equal((await call('post', '/cancel')).status, 200);
    const me = (await call('get', '/me')).body;
    assert.ok(me.active.cancelledAt);
    assert.equal((await price()).shippingFee, 0);
  });

  it('ends the benefits on expiry and lists the member as expired', async () => {
    await Membership.updateMany({ userId: buyer.id }, { expiresAt: new Date(Date.now() - 1000) });
    assert.equal((await price()).shippingFee, 40);
    assert.equal((await call('get', '/admin/members?state=expired', admin)).body.length, 1);
    assert.equal((await call('get', '/admin/members', admin)).body.length, 0);
  });
});
