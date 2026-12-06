import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_client_errors_key_32bytes!!';

const localBinaryPath = 'C:\Users\dines\.cache\mongodb-binaries\mongod-x64-win32-5.0.19.exe';
const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync(localBinaryPath) ? localBinaryPath : undefined);
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
  binary: systemBinary ? { systemBinary } : { version: '7.0.14' }
});
process.env.MONGODB_URI = replSet.getUri();

const { default: app } = await import('../server.js');
const { connectMongoDB } = await import('../mongo.js');

describe('Browser crash reports', () => {
  before(async () => { await connectMongoDB(); });
  after(async () => { await mongoose.disconnect(); await replSet.stop(); });

  it('accepts a report, logs one clipped line and returns no content', async () => {
    const lines = [];
    const original = console.error;
    console.error = (...args) => { lines.push(args.join(' ')); };
    let res;
    try {
      res = await request(app).post('/api/client-errors').send({ message: 'boom\nsecond line', stack: 'x'.repeat(5000), page: '/partner' });
    } finally { console.error = original; }
    assert.equal(res.status, 204);
    const line = lines.find(l => l.startsWith('[client-error]'));
    assert.ok(line, 'a [client-error] log line was written');
    const logged = JSON.parse(line.slice('[client-error] '.length));
    assert.equal(logged.message, 'boom second line');
    assert.equal(logged.stack.length, 800);
    assert.equal(logged.page, '/partner');
  });

  it('ignores a body that is not an object', async () => {
    const res = await request(app).post('/api/client-errors').set('Content-Type', 'application/json').send('[1,2]');
    assert.equal(res.status, 204);
  });
});
