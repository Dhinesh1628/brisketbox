import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../db.js';
import { assignFleetRiderForOrder, assignPartnerForOrder } from '../dispatch.js';

// Unit tests for auto-dispatch (in-memory store; mongoose is not connected here).
describe('Auto-dispatch: shops and riders', () => {
  const run = Date.now().toString(36);
  const ids = { users: [], orders: [] };
  const addUser = (u) => { db.insert('users', u); ids.users.push(u.id); return u; };
  const addOrder = (o) => { db.insert('orders', o); ids.orders.push(o.id); return o; };

  let savedUsers;

  before(() => {
    // Isolate from seed data: hide existing riders/partners for the duration of these tests.
    savedUsers = db.get('users').filter(u => u.role === 'rider' || u.role === 'partner');
    savedUsers.forEach(u => db.update('users', u.id, { approvalStatus: `hidden_${u.approvalStatus}` }));
  });

  after(() => {
    ids.orders.forEach(id => db.delete('orders', id));
    ids.users.forEach(id => db.delete('users', id));
    savedUsers.forEach(u => db.update('users', u.id, { approvalStatus: u.approvalStatus }));
  });

  it('assigns a shop that is approved and accepting orders, skipping paused and unapproved shops', async () => {
    addUser({ id: `p_paused_${run}`, shopId: `shop_paused_${run}`, role: 'partner', approvalStatus: 'approved', acceptingOrders: false, shopName: 'Paused' });
    addUser({ id: `p_pending_${run}`, shopId: `shop_pending_${run}`, role: 'partner', approvalStatus: 'pending_approval', shopName: 'Pending' });
    addUser({ id: `p_live_${run}`, shopId: `shop_live_${run}`, role: 'partner', approvalStatus: 'approved', shopName: 'Live Shop' });

    const result = await assignPartnerForOrder();
    assert.equal(result.partnerId, `shop_live_${run}`);
    assert.equal(result.partnerName, 'Live Shop');
    assert.ok(result.partnerAssignedAt);
  });

  it('spreads orders to the least-loaded shop and honours the exclude list', async () => {
    addUser({ id: `p_busy_${run}`, shopId: `shop_busy_${run}`, role: 'partner', approvalStatus: 'approved', shopName: 'Busy' });
    // shop_live gets two open orders, shop_busy none -> next order goes to shop_busy
    addOrder({ id: `o1_${run}`, partnerId: `shop_live_${run}`, orderStatus: 'CONFIRMED', lifecycleStatus: 'CONFIRMED' });
    addOrder({ id: `o2_${run}`, partnerId: `shop_live_${run}`, orderStatus: 'PREPARING', lifecycleStatus: 'PREPARING' });
    // delivered orders do not count as load
    addOrder({ id: `o3_${run}`, partnerId: `shop_busy_${run}`, orderStatus: 'DELIVERED', lifecycleStatus: 'DELIVERED' });

    assert.equal((await assignPartnerForOrder()).partnerId, `shop_busy_${run}`);
    assert.equal((await assignPartnerForOrder(null, { excludePartnerIds: [`shop_busy_${run}`] })).partnerId, `shop_live_${run}`);
    assert.equal((await assignPartnerForOrder(null, { excludePartnerIds: [`shop_busy_${run}`, `shop_live_${run}`] })).partnerId, null,
      'no shop left -> admin dispatch queue');
  });

  it('prefers online riders over offline ones and never returns an excluded rider', async () => {
    addUser({ id: `r_off_${run}`, name: 'Offline Rider', role: 'rider', approvalStatus: 'approved', isOnline: false });
    addUser({ id: `r_on_${run}`, name: 'Online Rider', role: 'rider', approvalStatus: 'approved', isOnline: true, vehicleType: 'Scooter' });

    const first = await assignFleetRiderForOrder();
    assert.equal(first.riderId, `r_on_${run}`, 'online rider must be preferred');
    assert.equal(first.riderVehicle, 'Scooter');

    // Online rider excluded (e.g. rejected) and nobody else online -> falls back to an approved offline rider
    const fallback = await assignFleetRiderForOrder(null, { excludeRiderIds: [`r_on_${run}`] });
    assert.equal(fallback.riderId, `r_off_${run}`);

    const none = await assignFleetRiderForOrder(null, { excludeRiderIds: [`r_on_${run}`, `r_off_${run}`] });
    assert.equal(none.riderId, null);
  });

  it('does not invent a vehicle for riders who did not register one', async () => {
    addUser({ id: `r_novehicle_${run}`, name: 'No Vehicle', role: 'rider', approvalStatus: 'approved', isOnline: true });
    const r = await assignFleetRiderForOrder(null, { excludeRiderIds: [`r_on_${run}`] });
    assert.equal(r.riderId, `r_novehicle_${run}`);
    assert.equal(r.riderVehicle, null);
  });
});
