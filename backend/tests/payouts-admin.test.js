import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_payouts_admin_32bytes_long_enough!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');

describe('Manual payout settlement (admin)', () => {
  let server, baseUrl;
  const run = Date.now().toString(36);
  const admin = { id: `po_a_${run}`, name: 'Admin', email: `po.a.${run}@example.com`, role: 'admin' };
  const partner = { id: `po_p_${run}`, shopId: `po_shop_${run}`, name: 'Owner', shopName: 'Payout Shop', email: `po.p.${run}@example.com`, role: 'partner', approvalStatus: 'approved' };
  const mk = (n, extra = {}) => ({ id: `po_${n}_${run}`, partnerId: partner.shopId, partnerName: 'Payout Shop', amount: 500 + n, upiId: 'shop@upi', status: 'PENDING', createdAt: new Date().toISOString(), ...extra });
  const reqs = [mk(1), mk(2), mk(3, { status: 'PROCESSED', paymentReference: 'OLD123' })];
  const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
  const request = async (path, { method = 'GET', headers = {}, body } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) };
  };

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [admin, partner].forEach(u => db.insert('users', u));
    reqs.forEach(p => db.insert('payoutRequests', p));
  });
  after(async () => {
    reqs.forEach(p => db.delete('payoutRequests', p.id));
    [admin, partner].forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  it('only admins can list and settle payouts', async () => {
    assert.equal((await request('/api/admin/payout-requests', { headers: auth(partner) })).status, 403);
    assert.equal((await request(`/api/admin/payout-requests/${reqs[0].id}`, { method: 'PATCH', headers: auth(partner), body: { status: 'PROCESSED', paymentReference: 'UPI123456' } })).status, 403);
    const list = await request('/api/admin/payout-requests?status=PENDING', { headers: auth(admin) });
    assert.equal(list.status, 200);
    const mine = list.data.filter(p => p.partnerId === partner.shopId);
    assert.deepEqual(mine.map(p => p.id).sort(), [reqs[0].id, reqs[1].id].sort(), 'PENDING filter');
  });

  it('marking paid requires a transfer reference; it records it and cannot be repeated', async () => {
    const noRef = await request(`/api/admin/payout-requests/${reqs[0].id}`, { method: 'PATCH', headers: auth(admin), body: { status: 'PROCESSED' } });
    assert.equal(noRef.status, 400);
    const ok = await request(`/api/admin/payout-requests/${reqs[0].id}`, { method: 'PATCH', headers: auth(admin), body: { status: 'PROCESSED', paymentReference: ' UPI4455667788 ' } });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal(ok.data.payoutRequest.status, 'PROCESSED');
    assert.equal(ok.data.payoutRequest.paymentReference, 'UPI4455667788');
    assert.equal(ok.data.payoutRequest.processedBy, admin.id);
    const again = await request(`/api/admin/payout-requests/${reqs[0].id}`, { method: 'PATCH', headers: auth(admin), body: { status: 'REJECTED', adminNotes: 'oops' } });
    assert.equal(again.status, 409);
  });

  it('rejecting requires a reason; the shop sees status, reference and reason in its history', async () => {
    assert.equal((await request(`/api/admin/payout-requests/${reqs[1].id}`, { method: 'PATCH', headers: auth(admin), body: { status: 'REJECTED' } })).status, 400);
    assert.equal((await request(`/api/admin/payout-requests/${reqs[1].id}`, { method: 'PATCH', headers: auth(admin), body: { status: 'PAID?' } })).status, 400);
    const rej = await request(`/api/admin/payout-requests/${reqs[1].id}`, { method: 'PATCH', headers: auth(admin), body: { status: 'REJECTED', adminNotes: 'Bank details do not match' } });
    assert.equal(rej.status, 200);

    const hist = await request('/api/partner/payout-requests', { headers: auth(partner) });
    const byId = Object.fromEntries(hist.data.map(p => [p.id, p]));
    assert.equal(byId[reqs[0].id].status, 'PROCESSED');
    assert.equal(byId[reqs[0].id].paymentReference, 'UPI4455667788');
    assert.equal(byId[reqs[1].id].status, 'REJECTED');
    assert.equal(byId[reqs[1].id].adminNotes, 'Bank details do not match');
  });

  it('unknown payout id returns 404', async () => {
    assert.equal((await request('/api/admin/payout-requests/nope', { method: 'PATCH', headers: auth(admin), body: { status: 'PROCESSED', paymentReference: 'REF12345' } })).status, 404);
  });
});
