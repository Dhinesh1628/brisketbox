import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_rider_profile_32bytes_long_ok!!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');

// 1x1 PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Rider profile changes need admin approval', () => {
  let server, baseUrl;
  const run = Date.now().toString(36);
  const admin = { id: `pc_a_${run}`, name: 'Admin', email: `pc.a.${run}@example.com`, role: 'admin' };
  const rider = {
    id: `pc_r_${run}`, name: 'Ravi', email: `pc.r.${run}@example.com`, role: 'rider', approvalStatus: 'approved',
    phone: '+919811100001', vehicleType: 'Scooter', vehicleNumber: 'KA-01-EV-4521', licenseNumber: 'KA0120230012345', upiId: 'ravi@okaxis',
    licenseDocId: 'doc_dl_old', licenseDocUrl: '/old/dl', rcDocId: 'doc_rc_old', rcDocUrl: '/old/rc'
  };
  const other = { id: `pc_o_${run}`, name: 'Other', email: `pc.o.${run}@example.com`, role: 'rider', approvalStatus: 'approved', phone: '+919811100002' };
  const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
  const request = async (path, { method = 'GET', headers = {}, body } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  const stored = () => db.get('users').find(u => u.id === rider.id);

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [admin, rider, other].forEach(u => db.insert('users', { ...u }));
  });
  after(async () => {
    [admin, rider, other].forEach(u => db.delete('users', u.id));
    (db.get('userDocuments') || []).filter(d => d.userId === rider.id).forEach(d => db.delete('userDocuments', d.id));
    if (server) await new Promise(r => server.close(r));
  });

  it('riders can no longer change phone or UPI directly through the general profile endpoint', async () => {
    const r = await request('/api/auth/profile', { method: 'PATCH', headers: auth(rider), body: { upiId: 'thief@okaxis', phone: '9000000000' } });
    assert.equal(r.status, 403);
    assert.equal(stored().upiId, 'ravi@okaxis');
    assert.equal(stored().phone, '+919811100001');
  });

  it('rejects bad values and numbers that belong to another rider', async () => {
    for (const body of [{ upiId: 'not-a-upi' }, { phone: '12345' }, { vehicleType: 'Truck' }, { vehicleNumber: '!!' }, { licenseNumber: 'x' }, { rcDocImage: 'data:text/html;base64,PGgxPg==' }, {}, { upiId: 'ravi@okaxis' }]) {
      const r = await request('/api/rider/profile-change', { method: 'POST', headers: auth(rider), body });
      assert.equal(r.status, 400, `${JSON.stringify(body)} -> ${JSON.stringify(r.data)}`);
    }
    const taken = await request('/api/rider/profile-change', { method: 'POST', headers: auth(rider), body: { phone: '98111 00002' } });
    assert.equal(taken.status, 400);
    assert.match(taken.data.error, /Another rider/);
    assert.equal(stored().pendingProfileChange ?? null, null);
  });

  it('a request is stored as pending and does not change the account', async () => {
    const r = await request('/api/rider/profile-change', { method: 'POST', headers: auth(rider), body: { upiId: ' Ravi.K@ybl ', vehicleNumber: 'ka-05-ab-1234', rcDocImage: PNG } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const s = stored();
    assert.equal(s.upiId, 'ravi@okaxis');
    assert.equal(s.vehicleNumber, 'KA-01-EV-4521');
    assert.deepEqual(s.pendingProfileChange.changes, { upiId: 'ravi.k@ybl', vehicleNumber: 'KA-05-AB-1234' });
    assert.deepEqual(s.pendingProfileChange.previous, { upiId: 'ravi@okaxis', vehicleNumber: 'KA-01-EV-4521' });
    assert.ok(s.pendingProfileChange.documents.rcDoc.id.startsWith('doc_rc_'));
    // Only one request at a time
    const again = await request('/api/rider/profile-change', { method: 'POST', headers: auth(rider), body: { upiId: 'x@ybl' } });
    assert.equal(again.status, 409);
    // The rider sees it on /me
    const me = await request('/api/rider/me', { headers: auth(rider) });
    assert.equal(me.data.pendingProfileChange.id, s.pendingProfileChange.id);
  });

  it('only admins decide; rejecting needs a reason and leaves the account unchanged', async () => {
    assert.equal((await request(`/api/admin/riders/${rider.id}/profile-change`, { method: 'PATCH', headers: auth(rider), body: { decision: 'approve' } })).status, 403);
    assert.equal((await request(`/api/admin/riders/${rider.id}/profile-change`, { method: 'PATCH', headers: auth(admin), body: { decision: 'reject' } })).status, 400);
    const stale = await request(`/api/admin/riders/${rider.id}/profile-change`, { method: 'PATCH', headers: auth(admin), body: { decision: 'approve', changeId: 'chg_old' } });
    assert.equal(stale.status, 409);
    const r = await request(`/api/admin/riders/${rider.id}/profile-change`, { method: 'PATCH', headers: auth(admin), body: { decision: 'reject', note: 'RC photo is blurry' } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const s = stored();
    assert.equal(s.pendingProfileChange, null);
    assert.equal(s.upiId, 'ravi@okaxis');
    assert.equal(s.rcDocId, 'doc_rc_old');
    assert.equal(s.lastProfileChange.status, 'rejected');
    assert.equal(s.lastProfileChange.note, 'RC photo is blurry');
    assert.equal((await request(`/api/admin/riders/${rider.id}/profile-change`, { method: 'PATCH', headers: auth(admin), body: { decision: 'approve' } })).status, 409);
  });

  it('approving copies the new details and the new RC photo onto the account', async () => {
    const sent = await request('/api/rider/profile-change', { method: 'POST', headers: auth(rider), body: { upiId: 'ravi.k@ybl', phone: '9811100009', vehicleType: 'Motorcycle (Petrol)', rcDocImage: PNG } });
    assert.equal(sent.status, 201, JSON.stringify(sent.data));
    const newRc = stored().pendingProfileChange.documents.rcDoc;
    const r = await request(`/api/admin/riders/${rider.id}/profile-change`, { method: 'PATCH', headers: auth(admin), body: { decision: 'approve', changeId: sent.data.pendingProfileChange.id } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const s = stored();
    assert.equal(s.upiId, 'ravi.k@ybl');
    assert.equal(s.phone, '+919811100009');
    assert.equal(s.vehicleType, 'Motorcycle (Petrol)');
    assert.equal(s.rcDocId, newRc.id);
    assert.equal(s.rcDocUrl, newRc.url);
    assert.equal(s.licenseDocId, 'doc_dl_old');
    assert.equal(s.pendingProfileChange, null);
    assert.equal(s.lastProfileChange.status, 'approved');
    assert.ok(!('password' in r.data));
  });

  it('the rider can cancel a pending request', async () => {
    assert.equal((await request('/api/rider/profile-change', { method: 'DELETE', headers: auth(rider) })).status, 404);
    assert.equal((await request('/api/rider/profile-change', { method: 'POST', headers: auth(rider), body: { licenseNumber: 'KA0120240099999' } })).status, 201);
    assert.equal((await request('/api/rider/profile-change', { method: 'DELETE', headers: auth(rider) })).status, 200);
    assert.equal(stored().pendingProfileChange, null);
    assert.equal(stored().licenseNumber, 'KA0120230012345');
  });
});
