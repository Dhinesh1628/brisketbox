import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_otp_login_32bytes_long_enough_ok!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');
const otp = await import('../services/otpService.js');

describe('Phone OTP login', () => {
  let server, baseUrl;
  const sms = [];
  const run = Date.now().toString(36);
  // 8 random digits, so "98" + rnd() is a 10-digit mobile number
  const rnd = () => String(Math.floor(10000000 + Math.random() * 89999999));
  const riderPhone = `98${rnd()}`.slice(0, 10);
  const pendingPhone = `97${rnd()}`.slice(0, 10);
  const shopPhone = `96${rnd()}`.slice(0, 10);
  const newCustomerPhone = `95${rnd()}`.slice(0, 10);
  const rider = { id: `otp_r_${run}`, name: 'Ravi', email: `otp.r.${run}@example.com`, role: 'rider', approvalStatus: 'approved', phone: `+91 ${riderPhone.slice(0, 5)} ${riderPhone.slice(5)}` };
  const pending = { id: `otp_rp_${run}`, name: 'Pending', email: `otp.rp.${run}@example.com`, role: 'rider', approvalStatus: 'pending_approval', phone: `+91${pendingPhone}` };
  const shop = { id: `otp_p_${run}`, shopId: `otp_shop_${run}`, name: 'Owner', email: `otp.p.${run}@example.com`, role: 'partner', approvalStatus: 'approved', phone: `+91${shopPhone}` };
  const request = async (path, { method = 'GET', body } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  const lastCode = (digits) => [...sms].reverse().find(s => s.to === `91${digits}`)?.code;

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    [rider, pending, shop].forEach(u => db.insert('users', u));
  });
  beforeEach(() => {
    sms.length = 0;
    otp.__setOtpTestHooks({ enabled: true, sender: async (to, code) => { sms.push({ to, code }); } });
  });
  after(async () => {
    otp.__setOtpTestHooks({ enabled: undefined });
    [rider, pending, shop].forEach(u => db.delete('users', u.id));
    (db.get('users') || []).filter(u => u.email === `${'91' + newCustomerPhone}@phone.invalid`).forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  it('is hidden/refused when MSG91 is not configured', async () => {
    otp.__setOtpTestHooks({ enabled: false });
    assert.deepEqual((await request('/api/auth/otp/config')).data, { enabled: false });
    assert.equal((await request('/api/auth/otp/send', { method: 'POST', body: { phone: riderPhone, role: 'rider' } })).status, 503);
  });

  it('a registered, approved rider logs in with the code (number stored with spaces still matches)', async () => {
    assert.equal((await request('/api/auth/otp/config')).data.enabled, true);
    const s = await request('/api/auth/otp/send', { method: 'POST', body: { phone: riderPhone, role: 'rider' } });
    assert.equal(s.status, 200);
    const code = lastCode(riderPhone);
    assert.match(code, /^\d{6}$/);
    const v = await request('/api/auth/otp/verify', { method: 'POST', body: { phone: `+91${riderPhone}`, code, role: 'rider' } });
    assert.equal(v.status, 200, JSON.stringify(v.data));
    assert.equal(v.data.user.id, rider.id);
    assert.ok(v.data.token);
    assert.equal(v.data.user.password, undefined);
    // Single use
    assert.equal((await request('/api/auth/otp/verify', { method: 'POST', body: { phone: riderPhone, code, role: 'rider' } })).status, 400);
  });

  it('unregistered rider/shop numbers get the same reply but no SMS (no enumeration, no SMS cost)', async () => {
    const r = await request('/api/auth/otp/send', { method: 'POST', body: { phone: '9123456789', role: 'partner' } });
    assert.equal(r.status, 200);
    assert.match(r.data.message, /If this number is registered/);
    assert.equal(sms.length, 0);
    const known = await request('/api/auth/otp/send', { method: 'POST', body: { phone: shopPhone, role: 'partner' } });
    assert.equal(known.data.message, r.data.message, 'identical reply');
    assert.equal(sms.length, 1);
  });

  it('pending riders are told they are pending, like password login', async () => {
    await request('/api/auth/otp/send', { method: 'POST', body: { phone: pendingPhone, role: 'rider' } });
    const v = await request('/api/auth/otp/verify', { method: 'POST', body: { phone: pendingPhone, code: lastCode(pendingPhone), role: 'rider' } });
    assert.equal(v.status, 403);
    assert.equal(v.data.approvalStatus, 'pending_approval');
  });

  it('a new customer number creates a customer account on first login', async () => {
    await request('/api/auth/otp/send', { method: 'POST', body: { phone: newCustomerPhone } });
    const v = await request('/api/auth/otp/verify', { method: 'POST', body: { phone: newCustomerPhone, code: lastCode(newCustomerPhone) } });
    assert.equal(v.status, 200, JSON.stringify(v.data));
    assert.equal(v.data.user.role, 'customer');
    assert.equal(v.data.user.phone, `+91${newCustomerPhone}`);
    // Second login reuses the same account
    await new Promise(r => setTimeout(r, 0));
    otp.__setOtpTestHooks({ enabled: true, sender: async (to, code) => { sms.push({ to, code }); } });
    await request('/api/auth/otp/send', { method: 'POST', body: { phone: newCustomerPhone } });
    const v2 = await request('/api/auth/otp/verify', { method: 'POST', body: { phone: newCustomerPhone, code: lastCode(newCustomerPhone) } });
    assert.equal(v2.data.user.id, v.data.user.id);
  });

  it('rejects bad numbers, wrong codes (5 max), and rapid resends', async () => {
    assert.equal((await request('/api/auth/otp/send', { method: 'POST', body: { phone: '12345' } })).status, 400);
    assert.equal((await request('/api/auth/otp/send', { method: 'POST', body: { phone: '5123456789' } })).status, 400, 'Indian mobiles start 6-9');

    await request('/api/auth/otp/send', { method: 'POST', body: { phone: riderPhone, role: 'rider' } });
    const resend = await request('/api/auth/otp/send', { method: 'POST', body: { phone: riderPhone, role: 'rider' } });
    assert.equal(resend.status, 429, 'resend within 30s blocked');

    const good = lastCode(riderPhone);
    const wrong = good === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      assert.equal((await request('/api/auth/otp/verify', { method: 'POST', body: { phone: riderPhone, code: wrong, role: 'rider' } })).status, 400);
    }
    const locked = await request('/api/auth/otp/verify', { method: 'POST', body: { phone: riderPhone, code: good, role: 'rider' } });
    assert.equal(locked.status, 429, 'correct code refused after 5 wrong attempts');
  });

  it('codes expire after 5 minutes and at most 5 sends per hour (service level)', async () => {
    const p = `93${rnd()}`.slice(0, 10);
    const t0 = Date.now();
    assert.equal((await otp.sendOtp(p, t0)).ok, true);
    const code = lastCode(p);
    assert.equal((await otp.verifyOtp(p, code, t0 + 5 * 60000 + 1)).ok, false, 'expired');
    for (let i = 1; i < 5; i++) assert.equal((await otp.sendOtp(p, t0 + i * 31000)).ok, true);
    const sixth = await otp.sendOtp(p, t0 + 5 * 31000);
    assert.equal(sixth.ok, false);
    assert.equal(sixth.status, 429);
  });
});
