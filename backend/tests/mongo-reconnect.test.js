import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Regression: on a warm serverless instance whose MongoDB connection dropped, connectMongoDB()
// used to return the cached (dead) connection, so every request failed with
// "Database connection is offline" until the instance was recycled.
describe('connectMongoDB reconnects after a dropped connection', () => {
  let mongod;
  let connectMongoDB;

  before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri();
    ({ connectMongoDB } = await import('../mongo.js'));
  }, { timeout: 60000 }); // starting a throwaway database can be slow while other suites run

  after(async () => {
    await mongoose.disconnect().catch(() => {});
    await mongod?.stop();
  }, { timeout: 60000 });

  it('re-establishes the connection instead of reusing the cached dead one', async () => {
    await connectMongoDB();
    assert.equal(mongoose.connection.readyState, 1, 'initial connect');

    // Simulate the connection being dropped while the instance stays warm.
    await mongoose.connection.close();
    assert.notEqual(mongoose.connection.readyState, 1, 'connection is down');

    await connectMongoDB();
    assert.equal(mongoose.connection.readyState, 1, 'must reconnect on next call');

    // And it is actually usable.
    const ping = await mongoose.connection.db.admin().ping();
    assert.equal(ping.ok, 1);
  });
});
