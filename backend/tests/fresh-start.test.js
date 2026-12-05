import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_fresh_start_key_32bytes_long!!';

const localBinaryPath = 'C:\\Users\\dines\\.cache\\mongodb-binaries\\mongod-x64-win32-5.0.19.exe';
const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync(localBinaryPath) ? localBinaryPath : undefined);
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
  binary: systemBinary ? { systemBinary } : { version: '7.0.14' }
});
process.env.MONGODB_URI = replSet.getUri();

const { default: app } = await import('../server.js');
const { connectMongoDB } = await import('../mongo.js');

const token = (u) => jwt.sign({ id: u.id, role: u.role, email: u.email }, process.env.JWT_SECRET, { expiresIn: '1h' });
const admin = { id: 'a1', name: 'Admin', email: 'a1@x.in', role: 'admin', approvalStatus: 'approved', walletBalance: 50 };
const rider = { id: 'r1', name: 'Rider', email: 'r1@x.in', role: 'rider', approvalStatus: 'approved', cashInHand: 900, totalDeliveries: 4 };
const customer = { id: 'c1', name: 'Customer', email: 'c1@x.in', role: 'customer', approvalStatus: 'approved' };

describe('Admin fresh start', () => {
  let db;
  const send = (user, body) => request(app).post('/api/admin/fresh-start').set('Authorization', `Bearer ${token(user)}`).send(body);

  before(async () => {
    await connectMongoDB();
    db = mongoose.connection.db;
    for (const name of ['users', 'orders', 'products', 'coolers', 'deliveryslots', 'pushsubscriptions']) await db.collection(name).deleteMany({});
    await db.collection('users').insertMany([admin, rider, customer].map(u => ({ ...u })));
    await db.collection('orders').insertMany([{ id: 'o1', orderNumber: 'BB-1', userId: 'c1', paymentStatus: 'PAID' }, { id: 'o2', orderNumber: 'BB-2', userId: 'a1' }]);
    await db.collection('products').insertOne({ id: 'p1', stock: 7 });
    await db.collection('coolers').insertOne({ id: 'BOX-1', status: 'with_customer', currentOrderId: 'o1', currentUserId: 'c1' });
    await db.collection('deliveryslots').insertOne({ slotId: 's1', bookedCount: 3, confirmedCount: 2, holds: [{ orderId: 'o1' }] });
    await db.collection('pushsubscriptions').insertMany([{ userId: 'c1', endpoint: 'a' }, { userId: 'r1', endpoint: 'b' }]);
  });

  after(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  });

  it('only an admin who types CLEAR can run it', async () => {
    assert.equal((await request(app).post('/api/admin/fresh-start').send({ confirm: 'CLEAR' })).status, 401);
    assert.equal((await send(customer, { confirm: 'CLEAR' })).status, 403);
    assert.equal((await send(rider, { confirm: 'CLEAR' })).status, 403);
    assert.equal((await send(admin, {})).status, 400);
    assert.equal((await send(admin, { confirm: 'clear please' })).status, 400);
    assert.equal(await db.collection('orders').countDocuments(), 2);
  });

  it('shows what will go, then archives and removes it, keeping products and staff', async () => {
    const look = await request(app).get('/api/admin/fresh-start').set('Authorization', `Bearer ${token(admin)}`);
    assert.deepEqual(look.body, { orders: 2, paidOrders: 1, customers: 1 });

    const res = await send(admin, { confirm: 'CLEAR' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.removed, { orders: 2, customers: 1 });
    const { archive } = res.body;

    assert.equal(await db.collection('orders').countDocuments(), 0);
    assert.equal(await db.collection(`${archive}__orders`).countDocuments(), 2);
    assert.equal((await db.collection(`${archive}__users`).findOne({ id: 'c1' })).name, 'Customer');
    assert.deepEqual((await db.collection('users').find().toArray()).map(u => u.id).sort(), ['a1', 'r1']);
    const keptRider = await db.collection('users').findOne({ id: 'r1' });
    assert.deepEqual([keptRider.cashInHand, keptRider.totalDeliveries], [0, 0]);
    assert.equal((await db.collection(`${archive}_before__users`).findOne({ id: 'r1' })).cashInHand, 900);
    assert.equal((await db.collection('products').findOne({ id: 'p1' })).stock, 7);
    const box = await db.collection('coolers').findOne({ id: 'BOX-1' });
    assert.deepEqual([box.status, box.currentOrderId, box.currentUserId], ['available', null, null]);
    assert.equal((await db.collection('deliveryslots').findOne({ slotId: 's1' })).bookedCount, 0);
    assert.deepEqual((await db.collection('pushsubscriptions').find().toArray()).map(s => s.userId), ['r1']);
  });
});
