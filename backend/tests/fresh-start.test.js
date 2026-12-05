import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const localBinaryPath = 'C:\\Users\\dines\\.cache\\mongodb-binaries\\mongod-x64-win32-5.0.19.exe';
const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync(localBinaryPath) ? localBinaryPath : undefined);

test('fresh start removes orders and customers, keeps products and staff, and backs up first', async () => {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    binary: systemBinary ? { systemBinary } : { version: '7.0.14' }
  });
  try {
    await mongoose.connect(replSet.getUri());
    const { plan, reset } = await import('../scripts/resetForFreshStart.js');
    const db = mongoose.connection.db;
    await db.collection('users').insertMany([
      { id: 'c1', name: 'Customer', email: 'c1@x.in', role: 'customer' },
      { id: 'a1', name: 'Admin', email: 'a1@x.in', role: 'admin', walletBalance: 50 },
      { id: 'r1', name: 'Rider', email: 'r1@x.in', role: 'rider', cashInHand: 900, totalDeliveries: 4 }
    ]);
    await db.collection('orders').insertMany([{ id: 'o1', userId: 'c1' }, { id: 'o2', userId: 'a1' }]);
    await db.collection('products').insertOne({ id: 'p1', stock: 7 });
    await db.collection('coolers').insertOne({ id: 'BOX-1', status: 'with_customer', currentOrderId: 'o1', currentUserId: 'c1' });
    await db.collection('deliveryslots').insertOne({ slotId: 's1', bookedCount: 3, confirmedCount: 2, holds: [{ orderId: 'o1' }] });
    await db.collection('pushsubscriptions').insertMany([{ userId: 'c1', endpoint: 'a' }, { userId: 'r1', endpoint: 'b' }]);

    assert.equal((await plan()).rows.Order, 2);
    assert.equal(await db.collection('orders').countDocuments(), 2, 'looking changes nothing');

    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fresh-')), 'backup.json');
    await reset(file);

    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(saved.orders.length, 2);
    assert.equal(saved.users.length, 3);
    assert.equal(await db.collection('orders').countDocuments(), 0);
    assert.deepEqual((await db.collection('users').find().toArray()).map(u => u.id).sort(), ['a1', 'r1']);
    const rider = await db.collection('users').findOne({ id: 'r1' });
    assert.deepEqual([rider.cashInHand, rider.totalDeliveries], [0, 0]);
    assert.equal((await db.collection('products').findOne({ id: 'p1' })).stock, 7);
    const box = await db.collection('coolers').findOne({ id: 'BOX-1' });
    assert.deepEqual([box.status, box.currentOrderId, box.currentUserId], ['available', null, null]);
    assert.equal((await db.collection('deliveryslots').findOne({ slotId: 's1' })).bookedCount, 0);
    assert.deepEqual((await db.collection('pushsubscriptions').find().toArray()).map(s => s.userId), ['r1']);
  } finally {
    await mongoose.disconnect();
    await replSet.stop();
  }
});
