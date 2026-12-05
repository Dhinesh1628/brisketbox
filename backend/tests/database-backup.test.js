import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_database_backup_key_32bytes';

const localBinaryPath = 'C:\\Users\\dines\\.cache\\mongodb-binaries\\mongod-x64-win32-5.0.19.exe';
const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync(localBinaryPath) ? localBinaryPath : undefined);
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
  binary: systemBinary ? { systemBinary } : { version: '7.0.14' }
});
process.env.MONGODB_URI = replSet.getUri();

const { default: app } = await import('../server.js');
const { connectMongoDB } = await import('../mongo.js');
const { restoreBackup } = await import('../services/databaseBackup.js');

const admin = { id: 'a1', name: 'Admin', email: 'a1@x.in', role: 'admin', approvalStatus: 'approved', password: 'HASH-ADMIN' };
const customer = { id: 'c1', name: 'Customer', email: 'c1@x.in', role: 'customer', approvalStatus: 'approved', password: 'HASH-CUSTOMER' };
const bearer = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, role: u.role, email: u.email }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
const get = (path, user = admin) => request(app).get(path).set(bearer(user));

describe('Admin database backup', () => {
  let db;
  const placed = new Date('2026-12-01T05:30:00.000Z');

  /** Downloads everything the way the admin page does. */
  const download = async () => {
    const collections = {};
    for (const { name } of (await get('/api/admin/backup')).body) {
      collections[name] = [];
      for (let skip = 0; skip !== null;) {
        const page = (await get(`/api/admin/backup/${name}?skip=${skip}`)).body;
        collections[name].push(...page.docs);
        skip = page.next;
      }
    }
    return JSON.stringify({ app: 'brisketbox', exportedAt: new Date().toISOString(), collections });
  };

  before(async () => {
    await connectMongoDB();
    db = mongoose.connection.db;
    for (const name of ['users', 'orders', 'otpcodes']) await db.collection(name).deleteMany({});
    await db.collection('users').insertMany([{ ...admin }, { ...customer }]);
    await db.collection('orders').insertMany(Array.from({ length: 620 }, (_, i) => ({ id: `o${i}`, orderNumber: `BB-${i}`, total: 499.5, createdAt: placed })));
    await db.collection('otpcodes').insertOne({ phone: '+910000000000', code: 'SECRET-OTP' });
  });

  after(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  });

  it('is for admins only and refuses unknown collections', async () => {
    assert.equal((await request(app).get('/api/admin/backup')).status, 401);
    assert.equal((await get('/api/admin/backup', customer)).status, 403);
    assert.equal((await get('/api/admin/backup/orders', customer)).status, 403);
    assert.equal((await get('/api/admin/backup/otpcodes')).status, 404);
    assert.equal((await get('/api/admin/backup/nothing_here')).status, 404);
  });

  it('downloads every record in pages without passwords or codes, and restores only what is missing', async () => {
    const text = await download();
    assert.ok(!text.includes('HASH-') && !text.includes('SECRET-OTP'));
    assert.equal(JSON.parse(text).collections.orders.length, 620);

    await db.collection('orders').deleteMany({ id: { $in: ['o1', 'o2'] } });
    await db.collection('orders').updateOne({ id: 'o3' }, { $set: { total: 10 } });

    const look = await restoreBackup(text);
    assert.equal(look.orders.missing, 2);
    assert.equal(await db.collection('orders').countDocuments(), 618, 'looking changes nothing');

    const done = await restoreBackup(text, { write: true });
    assert.equal(done.orders.added, 2);
    const back = await db.collection('orders').findOne({ id: 'o1' });
    assert.ok(back._id instanceof mongoose.mongo.ObjectId);
    assert.equal(back.createdAt.toISOString(), placed.toISOString());
    assert.equal(back.total, 499.5);
    assert.equal((await db.collection('orders').findOne({ id: 'o3' })).total, 10, 'newer records are not overwritten');
    assert.equal((await db.collection('users').findOne({ id: 'a1' })).password, 'HASH-ADMIN');
  });

  it('rejects a file that is not a backup', async () => {
    await assert.rejects(() => restoreBackup('{"hello":1}'), /not a BrisketBox backup/);
  });
});
