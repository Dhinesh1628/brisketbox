import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { CouponUsage } from '../models/CouponUsage.js';

// Regression: CouponUsage's unique index on {code, userId} allowed only one usage row ever,
// per user, per code — contradicting coupons defined with maxPerUser > 1 (FREESHIP: 3,
// MEATFEAST: 2). A legitimate second use threw a duplicate-key error from recordCouponUsage,
// which server.js/payments.js did not catch, leaving an order's stock/wallet/slot already
// consumed with no order ever created.
describe('recordCouponUsage allows a multi-use coupon\'s second legitimate use', () => {
  let mongod;
  let recordCouponUsage;
  let validateAndApplyCoupon;

  before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri();
    await mongoose.connect(mongod.getUri());
    await CouponUsage.init(); // wait for indexes to build: autoIndex is async otherwise
    ({ recordCouponUsage, validateAndApplyCoupon } = await import('../services/couponService.js'));
  });

  after(async () => {
    await mongoose.disconnect().catch(() => {});
    await mongod?.stop();
  });

  it('does not throw a duplicate-key error on the second redemption of a maxPerUser:3 coupon', async () => {
    const user = { id: 'usr_multi_use_tester', phone: '+91 98888 22222' };

    const first = await validateAndApplyCoupon('FREESHIP', user, 300);
    assert.equal(first.valid, true);
    await recordCouponUsage('FREESHIP', user, 'BB-MULTI-001', first.discount);

    const second = await validateAndApplyCoupon('FREESHIP', user, 300);
    assert.equal(second.valid, true, 'FREESHIP allows 3 uses per user; the 2nd must still validate');
    await assert.doesNotReject(
      recordCouponUsage('FREESHIP', user, 'BB-MULTI-002', second.discount),
      'recording the 2nd legitimate use must not throw a duplicate-key error'
    );

    const third = await validateAndApplyCoupon('FREESHIP', user, 300);
    assert.equal(third.valid, true, 'a 3rd use is still within maxPerUser');
    await recordCouponUsage('FREESHIP', user, 'BB-MULTI-003', third.discount);

    const fourth = await validateAndApplyCoupon('FREESHIP', user, 300);
    assert.equal(fourth.valid, false, 'a 4th use must be rejected: maxPerUser is 3');
    assert.match(fourth.error, /maximum number of times/);
  });

  it('still rejects two usage rows for the same order (the real uniqueness constraint)', async () => {
    const user = { id: 'usr_duplicate_order_tester', phone: '+91 97777 33333' };
    await recordCouponUsage('WELCOME50', user, 'BB-DUP-001', 50);

    await assert.rejects(
      recordCouponUsage('WELCOME50', user, 'BB-DUP-001', 50),
      'recording the same order twice must still fail (the {code, orderId} unique index)'
    );
  });
});
