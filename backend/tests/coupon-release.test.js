import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { CouponUsage } from '../models/CouponUsage.js';

process.env.NODE_ENV = 'test';

// A coupon spent on an order that is cancelled (or never saved) must go back to the customer
describe('releaseCouponUsage', () => {
  let mongod, recordCouponUsage, releaseCouponUsage, validateAndApplyCoupon;
  const user = { id: 'usr_release_tester', phone: '+91 96666 44444' };

  before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri();
    await mongoose.connect(mongod.getUri());
    await CouponUsage.init();
    ({ recordCouponUsage, releaseCouponUsage, validateAndApplyCoupon } = await import('../services/couponService.js'));
  });
  after(async () => {
    await mongoose.disconnect().catch(() => {});
    await mongod?.stop();
  });

  it('frees the use so the customer can redeem again, and is safe to call twice', async () => {
    for (const n of [1, 2, 3]) await recordCouponUsage('FREESHIP', user, `BB-REL-00${n}`, 40);
    assert.equal((await validateAndApplyCoupon('FREESHIP', user, 300)).valid, false, 'all three uses are spent');

    assert.equal(await releaseCouponUsage('BB-REL-003'), 1);
    assert.equal((await validateAndApplyCoupon('FREESHIP', user, 300)).valid, true, 'one use is back');
    assert.equal(await releaseCouponUsage('BB-REL-003'), 0, 'a second release changes nothing');
    assert.equal(await releaseCouponUsage(null), 0);
  });

  it('only frees the named order, never another customer\'s use', async () => {
    const other = { id: 'usr_release_other', phone: '+91 95555 66666' };
    await recordCouponUsage('WELCOME50', other, 'BB-REL-OTHER', 50);
    await releaseCouponUsage('BB-REL-001');
    assert.equal(await CouponUsage.countDocuments({ orderId: 'BB-REL-OTHER' }), 1);
  });
});
