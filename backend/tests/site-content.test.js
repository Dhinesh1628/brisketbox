import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_site_content_key_32bytes_x';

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

const run = Date.now().toString(36);
const admin = { id: `site_a_${run}`, name: 'Admin', email: `site.a.${run}@x.in`, role: 'admin', approvalStatus: 'approved' };
const customer = { id: `site_c_${run}`, name: 'Customer', email: `site.c.${run}@x.in`, role: 'customer', approvalStatus: 'approved' };
const bearer = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, role: u.role, email: u.email }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
const save = (body, user = admin) => request(app).post('/api/site/admin/content').set(bearer(user)).send(body);

describe('Website content', () => {
  before(async () => {
    await connectMongoDB();
    for (const u of [admin, customer]) {
      db.insert('users', u);
      await mongoose.connection.collection('users').updateOne({ id: u.id }, { $set: { ...u } }, { upsert: true }); // db.insert may have saved it already
    }
  });
  after(async () => {
    [admin, customer].forEach((u) => db.delete('users', u.id));
    await mongoose.disconnect();
    await replSet.stop().catch(() => {}); // Windows can hold the temp files for a moment
  });

  it('only an admin can change content', async () => {
    assert.equal((await request(app).post('/api/site/admin/content').send({})).status, 401);
    assert.equal((await save({ type: 'faq', title: 'Q' }, customer)).status, 403);
    assert.equal((await request(app).get('/api/site/admin/applications').set(bearer(customer))).status, 403);
  });

  it('lets an admin appoint an editor who can edit content but not run the shop', async () => {
    const setEditor = (allow, user) => request(app).put('/api/site/admin/editors').set(bearer(user)).send({ email: customer.email, allow });
    assert.equal((await setEditor(true, customer)).status, 403);
    assert.equal((await setEditor(true, admin)).status, 200);
    const editor = { ...customer, role: 'editor' };
    assert.equal((await save({ type: 'faq', title: 'By editor' }, editor)).status, 201);
    assert.equal((await setEditor(true, editor)).status, 403);
    assert.equal((await request(app).get('/api/admin/backup').set(bearer(editor))).status, 403);
    assert.equal((await setEditor(false, admin)).status, 200);
    assert.equal((await save({ type: 'faq', title: 'No longer' }, customer)).status, 403);
  });

  it('shows visitors published items only, and updates and deletes apply', async () => {
    const draft = await save({ type: 'faq', title: 'Hidden?', body: 'Yes' });
    const live = await save({ type: 'faq', title: 'Live?', body: 'Yes', published: true });
    assert.equal(draft.status, 201);
    let list = (await request(app).get('/api/site?types=faq')).body;
    assert.deepEqual(list.map((i) => i.title), ['Live?']);
    await request(app).put(`/api/site/admin/content/${live.body.id}`).set(bearer(admin)).send({ type: 'faq', title: 'Changed?', published: true });
    list = (await request(app).get('/api/site?types=faq')).body;
    assert.deepEqual(list.map((i) => i.title), ['Changed?']);
    await request(app).delete(`/api/site/admin/content/${live.body.id}`).set(bearer(admin));
    assert.equal((await request(app).get('/api/site?types=faq')).body.length, 0);
  });

  it('refuses unsafe links and duplicate blog addresses', async () => {
    assert.equal((await save({ type: 'client', title: 'X', link: 'javascript:alert(1)' })).status, 400);
    assert.equal((await save({ type: 'client', title: 'X', image: '//evil.example/a.png' })).status, 400);
    const first = await save({ type: 'post', title: 'Fresh Fish Friday' });
    assert.equal(first.body.key, 'fresh-fish-friday');
    assert.equal((await save({ type: 'post', title: 'Fresh fish Friday!' })).status, 400);
  });

  it('adds the starter text once and checks video addresses', async () => {
    const starter = () => request(app).post('/api/site/admin/starter').set(bearer(admin));
    assert.ok((await starter()).body.added > 10);
    assert.equal((await starter()).body.added, 0);
    assert.equal((await save({ type: 'post', title: 'With video', video: 'https://youtu.be/dQw4w9WgXcQ' })).status, 201);
    assert.equal((await save({ type: 'post', title: 'Bad video', video: 'https://example.com/page' })).status, 400);
  });

  it('accepts an image upload and serves it back', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const up = await request(app).post('/api/site/admin/images').set(bearer(admin)).send({ image: png });
    assert.equal(up.status, 201);
    const got = await request(app).get(up.body.url);
    assert.equal(got.headers['content-type'], 'image/png');
    const bad = await request(app).post('/api/site/admin/images').set(bearer(admin)).send({ image: 'data:text/html;base64,PGgxPg==' });
    assert.equal(bad.status, 400);
  });

  it('takes applications only for a published opening', async () => {
    const job = await save({ type: 'job', title: 'Butcher', published: true });
    const person = { name: 'Ravi', email: 'ravi@example.com', phone: '9876543210', jobId: job.body.id };
    assert.equal((await request(app).post('/api/site/applications').send(person)).status, 201);
    assert.equal((await request(app).post('/api/site/applications').send({ ...person, jobId: 'nope' })).status, 400);
    assert.equal((await request(app).post('/api/site/applications').send({ ...person, email: 'bad' })).status, 400);
    const list = (await request(app).get('/api/site/admin/applications').set(bearer(admin))).body;
    assert.equal(list.length, 1);
    assert.equal(list[0].jobTitle, 'Butcher');
  });
});
