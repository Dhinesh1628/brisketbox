import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = ['test', 'jwt', 'secret', 'insights', '32bytes'].join('_');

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
const { recordError, sourceName } = await import('../services/insights.js');

const run = Date.now().toString(36);
const admin = { id: `ins_a_${run}`, name: 'Admin', email: `ins.a.${run}@x.in`, role: 'admin', approvalStatus: 'approved' };
const buyer = { id: `ins_c_${run}`, name: 'Buyer', email: `ins.c.${run}@x.in`, role: 'customer', approvalStatus: 'approved' };
const bearer = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, role: u.role, email: u.email }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
const browser = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36';
const hit = (body, agent = browser) => request(app).post('/api/insights/hit').set('User-Agent', agent).send(body);
const report = async () => (await request(app).get('/api/insights/admin/report?days=7').set(bearer(admin))).body;

describe('Reports and monitoring', () => {
  before(async () => {
    await connectMongoDB();
    for (const u of [admin, buyer]) {
      db.insert('users', u);
      await mongoose.connection.collection('users').updateOne({ id: u.id }, { $set: { ...u, createdAt: new Date() } }, { upsert: true });
    }
    const order = (id, orderStatus, totalAmount) => ({ id, orderNumber: id, userId: buyer.id, orderStatus, totalAmount, createdAt: new Date() });
    await mongoose.connection.collection('orders').insertMany([
      order(`o1_${run}`, 'CONFIRMED', 300),
      { ...order(`o2_${run}`, 'DELIVERED', 200), customerRating: { riderRating: 5, shopRating: 4, comment: 'Quick' } },
      order(`o3_${run}`, 'PENDING_PAYMENT', 999)
    ]);
  });
  after(async () => {
    [admin, buyer].forEach((u) => db.delete('users', u.id));
    await mongoose.disconnect();
    await replSet.stop().catch(() => {});
  });

  it('keeps the report and settings for admins only', async () => {
    assert.equal((await request(app).get('/api/insights/admin/report')).status, 401);
    assert.equal((await request(app).get('/api/insights/admin/report').set(bearer(buyer))).status, 403);
    assert.equal((await request(app).put('/api/insights/admin/settings').set(bearer(buyer)).send({ gaId: 'G-ABC12345' })).status, 403);
  });

  it('counts visits and funnel steps, and ignores bots and unknown names', async () => {
    await hit({ path: '/', newVisit: true, referrer: 'https://www.google.com/' });
    await hit({ path: '/product/prod_1' });
    await hit({ path: '/$where.x', newVisit: false });
    await hit({ event: 'add_to_cart' });
    await hit({ event: 'events.$bad' });
    await hit({ path: '/', newVisit: true }, 'Googlebot/2.1');
    const r = await report();
    assert.equal(r.totals.visits, 1);
    assert.equal(r.totals.pageViews, 3);
    assert.deepEqual(r.pages, { home: 1, product: 1, other: 1 });
    assert.deepEqual(r.sources, { google: 1 });
    assert.deepEqual(r.events, { add_to_cart: 1 });
  });

  it('tells the phone app apart from the website', () => {
    assert.equal(sourceName('brisketbox-app', ''), 'app');
    assert.equal(sourceName('https://www.google.com/', ''), 'google');
    assert.equal(sourceName('', ''), 'direct');
    assert.equal(sourceName('https://brisketbox.cv/', ''), 'direct');
  });

  it('counts a phone app visit under its own source', async () => {
    const before = (await report()).sources.app || 0;
    await hit({ path: '/membership', newVisit: true, referrer: 'brisketbox-app' }, 'BrisketBoxApp/1.0');
    const r = await report();
    assert.equal(r.sources.app, before + 1);
    assert.ok(r.pages.membership >= 1);
  });

  it('reports sign-ups, real orders, first buyers and ratings', async () => {
    const r = await report();
    const customers = await mongoose.connection.collection('users').countDocuments({ role: 'customer' });
    assert.equal(r.totals.signups, customers); // everyone in this fresh database joined today
    assert.equal(r.totals.orders, 2); // the unpaid checkout is left out
    assert.equal(r.totals.revenue, 500);
    assert.equal(r.totals.firstOrders, 1);
    assert.equal(r.deliveryAverage, 4.5);
    assert.equal(r.daily.length, 7);
    assert.equal(r.daily[0].day, r.today);
  });

  it('collects feedback and refuses a bad rating', async () => {
    assert.equal((await request(app).post('/api/insights/feedback').send({ rating: 9 })).status, 400);
    assert.equal((await request(app).post('/api/insights/feedback').send({ rating: 4, comment: 'Nice', page: '/catalog' })).status, 201);
    const r = await report();
    assert.equal(r.feedbackAverage, 4);
    assert.equal(r.feedback[0].page, 'catalog');
  });

  it('counts a repeated error once, without query strings', async () => {
    await recordError('browser', 'Boom', '/catalog?token=secret');
    await request(app).post('/api/client-errors').send({ message: 'Boom', page: '/catalog' });
    const r = await report();
    assert.equal(r.errors.length, 1);
    assert.equal(r.errors[0].count, 2);
    assert.equal(r.errors[0].page, '/catalog');
  });

  it('accepts only a real measurement ID, and publishes it', async () => {
    const save = (gaId) => request(app).put('/api/insights/admin/settings').set(bearer(admin)).send({ gaId });
    assert.equal((await save('<script>')).status, 400);
    assert.equal((await save('g-abc12345')).status, 200);
    assert.equal((await request(app).get('/api/insights/config')).body.gaId, 'G-ABC12345');
  });

  it('health answers ok while the database is connected', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });
});
