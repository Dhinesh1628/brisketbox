import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_product_cache_key_32bytes!!';

const localBinaryPath = 'C:\Users\dines\.cache\mongodb-binaries\mongod-x64-win32-5.0.19.exe';
const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync(localBinaryPath) ? localBinaryPath : undefined);
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
  binary: systemBinary ? { systemBinary } : { version: '7.0.14' }
});
process.env.MONGODB_URI = replSet.getUri();

const { default: app } = await import('../server.js');
const { connectMongoDB } = await import('../mongo.js');

describe('Product list edge caching', () => {
  before(async () => { await connectMongoDB(); });
  after(async () => { await mongoose.disconnect(); await replSet.stop(); });

  it('is shared briefly for signed-out visitors only', async () => {
    const open = await request(app).get('/api/products');
    assert.equal(open.status, 200);
    assert.equal(open.headers['vercel-cdn-cache-control'], 'max-age=30, stale-while-revalidate=30');
    const signedIn = await request(app).get('/api/products').set('Authorization', 'Bearer anything');
    assert.equal(signedIn.headers['vercel-cdn-cache-control'], undefined);
    const search = await request(app).get('/api/products?search=chicken');
    assert.equal(search.headers['vercel-cdn-cache-control'], undefined);
  });
});
