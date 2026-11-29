import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_password_reset_32bytes_long!!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');
const reset = await import('../services/passwordResetService.js');
const otp = await import('../services/otpService.js');

describe('Forgot password', () => {
  let server, baseUrl;
  const mails = [];
  const run = Date.now().toString(36);
  const rnd = () => String(Math.floor(10000000 + Math.random() * 89999999));
  const riderPhone = `98${rnd()}`.slice(0, 10);
  const customer = { id: `pr_c_${run}`, name: 'Asha', email: `pr.c.${run}@example.com`, role: 'customer', password: bcrypt.hashSync('oldpass1', 10) };
  const rider = { id: `pr_r_${run}`, name: 'Ravi', email: `pr.r.${run}@example.com`, role: 'rider', approvalStatus: 'approved', phone: `+91 ${riderPhone}`, password: bcrypt.hashSync('oldpass2', 10) };
  const shop = { id: `pr_p_${run}`, shopId: `pr_shop_${run}`, name: 'Owner', email: `pr.p.${run}@example.com`, role: 'partner', approvalStatus: 'approved', password: bcrypt.hashSync('oldpass3', 10) };
  const admin = { id: `pr_a_${run}`, name: 'Admin', email: `pr.a.${run}@example.com`, role: 'admin' };
  const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
  const request = async (path, { method = 'GET', body, headers = {} } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  const captureEmail = async (to, code) => { mails.push({ to, code }); };
  const lastMail = (to) => [...mails].reverse().find(m => m.to === to)?.code;

  before(async () => {
    reset.__setResetTestHooks({ emailEnabled: true, email: captureEmail });
    otp.__setOtpTestHooks({ enabled: false });
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [customer, rider, shop, admin].forEach(u => db.insert('users', u));
  });
  after(async () => {
    [customer, rider, shop, admin].forEach(u => db.delete('users', u.id));
    reset.__setResetTestHooks({});
    otp.__setOtpTestHooks({});
    if (server) await new Promise(r => server.close(r));
  });

  it('reports which channels are available', async () => {
    const r = await request('/api/auth/password/config');
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { available: true, sms: false, email: true });
  });

  it('emails a code, accepts it once, and the new password works for login', async () => {
    const send = await request('/api/auth/password/forgot', { method: 'POST', body: { identifier: customer.email.toUpperCase(), role: 'customer' } });
    assert.equal(send.status, 200, JSON.stringify(send.data));
    const code = lastMail(customer.email);
    assert.match(code, /^\d{6}$/);

    const done = await request('/api/auth/password/reset', { method: 'POST', body: { identifier: customer.email, role: 'customer', code, newPassword: 'newpass123' } });
    assert.equal(done.status, 200, JSON.stringify(done.data));

    const login = await request('/api/auth/login', { method: 'POST', body: { email: customer.email, password: 'newpass123' } });
    assert.equal(login.status, 200);
    const old = await request('/api/auth/login', { method: 'POST', body: { email: customer.email, password: 'oldpass1' } });
    assert.equal(old.status, 401);

    const reuse = await request('/api/auth/password/reset', { method: 'POST', body: { identifier: customer.email, role: 'customer', code, newPassword: 'another1' } });
    assert.equal(reuse.status, 400, 'a code works only once');
  });

  it('finds riders by mobile number and rejects a wrong code', async () => {
    const send = await request('/api/auth/password/forgot', { method: 'POST', body: { identifier: riderPhone, role: 'rider' } });
    assert.equal(send.status, 200);
    const code = lastMail(rider.email);
    assert.ok(code, 'code emailed to the rider');
    const wrong = String((Number(code) + 1) % 1000000).padStart(6, '0');
    const bad = await request('/api/auth/password/reset', { method: 'POST', body: { identifier: riderPhone, role: 'rider', code: wrong, newPassword: 'riderpass9' } });
    assert.equal(bad.status, 400);
    const good = await request('/api/auth/password/reset', { method: 'POST', body: { identifier: riderPhone, role: 'rider', code, newPassword: 'riderpass9' } });
    assert.equal(good.status, 200);
    const login = await request('/api/rider/login', { method: 'POST', body: { email: rider.email, password: 'riderpass9' } });
    assert.equal(login.status, 200, JSON.stringify(login.data));
  });

  it('gives the same answer for unknown accounts and wrong roles (no account disclosure)', async () => {
    const before = mails.length;
    const unknown = await request('/api/auth/password/forgot', { method: 'POST', body: { identifier: `nobody.${run}@example.com`, role: 'customer' } });
    const wrongRole = await request('/api/auth/password/forgot', { method: 'POST', body: { identifier: shop.email, role: 'rider' } });
    assert.equal(unknown.status, 200);
    assert.equal(wrongRole.status, 200);
    assert.equal(unknown.data.message, wrongRole.data.message);
    assert.equal(mails.length, before, 'no email sent');
    const resetUnknown = await request('/api/auth/password/reset', { method: 'POST', body: { identifier: `nobody.${run}@example.com`, role: 'customer', code: '123456', newPassword: 'whatever1' } });
    assert.equal(resetUnknown.status, 400);
  });

  it('limits resends and rejects short passwords', async () => {
    const first = await request('/api/auth/password/forgot', { method: 'POST', body: { identifier: shop.email, role: 'partner' } });
    assert.equal(first.status, 200);
    const again = await request('/api/auth/password/forgot', { method: 'POST', body: { identifier: shop.email, role: 'partner' } });
    assert.equal(again.status, 429);
    const short = await request('/api/auth/password/reset', { method: 'POST', body: { identifier: shop.email, role: 'partner', code: lastMail(shop.email), newPassword: '123' } });
    assert.equal(short.status, 400);
  });

  it('expires codes after 10 minutes and locks after 5 wrong attempts', async () => {
    const uid = `pr_x_${run}`;
    const user = { id: uid, email: `x.${run}@example.com` };
    const t0 = Date.now();
    assert.equal((await reset.requestPasswordReset(user, t0)).ok, true);
    const late = await reset.verifyPasswordResetCode(uid, lastMail(user.email), t0 + 11 * 60 * 1000);
    assert.equal(late.ok, false);

    const t1 = t0 + 2 * 60 * 60 * 1000;
    await reset.requestPasswordReset(user, t1);
    const code2 = lastMail(user.email);
    const wrong = code2 === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await reset.verifyPasswordResetCode(uid, wrong, t1 + 1000);
    const locked = await reset.verifyPasswordResetCode(uid, code2, t1 + 2000);
    assert.equal(locked.ok, false);
    assert.equal(locked.status, 429);
  });

  it('says reset is unavailable when neither SMS nor email is configured', async () => {
    reset.__setResetTestHooks({ emailEnabled: false, email: captureEmail });
    const r = await request('/api/auth/password/forgot', { method: 'POST', body: { identifier: customer.email, role: 'customer' } });
    assert.equal(r.status, 503);
    reset.__setResetTestHooks({ emailEnabled: true, email: captureEmail });
  });

  it('lets an admin issue a temporary password, but not for another admin', async () => {
    const r = await request(`/api/admin/users/${shop.id}/reset-password`, { method: 'POST', headers: auth(admin) });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.match(r.data.temporaryPassword, /^[A-Za-z0-9]{10}$/);
    const login = await request('/api/partner/login', { method: 'POST', body: { email: shop.email, password: r.data.temporaryPassword } });
    assert.equal(login.status, 200, JSON.stringify(login.data));
    const notAdmin = await request(`/api/admin/users/${admin.id}/reset-password`, { method: 'POST', headers: auth(admin) });
    assert.equal(notAdmin.status, 403);
    const asShop = await request(`/api/admin/users/${rider.id}/reset-password`, { method: 'POST', headers: auth(shop) });
    assert.equal(asShop.status, 403);
  });
});
