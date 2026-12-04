import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_email_verify_32bytes_long_ok!!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');
const reset = await import('../services/passwordResetService.js');
const emailCheck = await import('../services/emailCheck.js');

describe('Registration email checks', () => {
  let server, baseUrl;
  const mails = [];
  const run = Date.now().toString(36);
  const created = [];
  const request = async (path, body) => {
    const res = await fetch(`${baseUrl}${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.status === 201 && data?.user?.id) created.push(data.user.id);
    if (res.status === 201 && data?.rider?.id) created.push(data.rider.id);
    return { status: res.status, data };
  };
  const lastMail = (to) => [...mails].reverse().find(m => m.to === to)?.code;
  // Fake DNS: realmail.in has mail servers, nomail.in does not exist.
  const resolver = async (domain) => {
    if (domain === 'nomail.in') throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
    if (domain === 'nullmx.in') return [{ exchange: '', priority: 0 }];
    return [{ exchange: `mx.${domain}`, priority: 10 }];
  };

  before(async () => {
    emailCheck.__setEmailCheckTestHooks({ resolver, skipMx: false });
    reset.__setResetTestHooks({ emailEnabled: true, email: async (to, code) => { mails.push({ to, code }); } });
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
  });
  after(async () => {
    created.forEach(id => db.delete('users', id));
    (db.get('users') || []).filter(u => String(u.email || '').includes(run)).forEach(u => db.delete('users', u.id));
    emailCheck.__setEmailCheckTestHooks({ skipMx: true });
    reset.__setResetTestHooks({});
    if (server) await new Promise(r => server.close(r));
  });

  it('rejects disposable inboxes and domains that cannot receive mail', async () => {
    for (const email of [`a${run}@mailinator.com`, `a${run}@yopmail.com`, `a${run}@nomail.in`, `a${run}@nullmx.in`, 'not-an-email']) {
      const r = await request('/api/auth/email/send-code', { email });
      assert.equal(r.status, 400, `${email}: ${JSON.stringify(r.data)}`);
    }
    assert.equal(mails.length, 0);
  });

  it('customer sign-up needs the emailed code, and the code works once', async () => {
    const email = `cust.${run}@realmail.in`;
    const noCode = await request('/api/auth/register', { name: 'Asha', email, password: 'secret12' });
    assert.equal(noCode.status, 400);
    assert.equal(noCode.data.needsEmailCode, true);

    const send = await request('/api/auth/email/send-code', { email });
    assert.equal(send.status, 200, JSON.stringify(send.data));
    const code = lastMail(email);
    assert.match(code, /^\d{6}$/);

    const wrong = await request('/api/auth/register', { name: 'Asha', email, password: 'secret12', emailCode: code === '000000' ? '111111' : '000000' });
    assert.equal(wrong.status, 400);

    const ok = await request('/api/auth/register', { name: 'Asha', email, password: 'secret12', emailCode: code });
    assert.equal(ok.status, 201, JSON.stringify(ok.data));

    const again = await request('/api/auth/email/send-code', { email });
    assert.equal(again.status, 409, 'already registered');
  });

  it('rider and partner sign-ups are checked the same way', async () => {
    const riderEmail = `rider.${run}@realmail.in`;
    const fake = await request('/api/rider/register', { name: 'Ravi', email: `r.${run}@mailinator.com`, password: 'secret12', phone: '9876500001' });
    assert.equal(fake.status, 400);
    await request('/api/auth/email/send-code', { email: riderEmail });
    const rider = await request('/api/rider/register', { name: 'Ravi', email: riderEmail, password: 'secret12', phone: '9876500002', emailCode: lastMail(riderEmail) });
    assert.equal(rider.status, 201, JSON.stringify(rider.data));

    const shopEmail = `shop.${run}@realmail.in`;
    const noCode = await request('/api/partner/register', { shopName: 'Fresh Cuts', ownerName: 'Imran', email: shopEmail, password: 'secret12', phone: '9876500003' });
    assert.equal(noCode.status, 400);
    await request('/api/auth/email/send-code', { email: shopEmail });
    const shop = await request('/api/partner/register', { shopName: 'Fresh Cuts', ownerName: 'Imran', email: shopEmail, password: 'secret12', phone: '9876500003', emailCode: lastMail(shopEmail) });
    assert.equal(shop.status, 201, JSON.stringify(shop.data));
    const shopUser = (db.get('users') || []).find(u => u.email === shopEmail);
    if (shopUser) created.push(shopUser.id);

    // Accounts proven by code are marked verified.
    const byEmail = (e) => (db.get('users') || []).find(u => u.email === e);
    assert.equal(byEmail(riderEmail)?.emailVerified, true);
    assert.equal(byEmail(shopEmail)?.emailVerified, true);
    assert.equal(byEmail(`cust.${run}@realmail.in`)?.emailVerified, true);
  });

  it('live-site strict mode: with no email sending, every email sign-up is refused (never let in unverified)', async () => {
    reset.__setResetTestHooks({ emailEnabled: false, verificationRequired: true, email: async (to, code) => { mails.push({ to, code }); } });
    try {
      const cfg = await request('/api/auth/email/config');
      assert.equal(cfg.data.verificationRequired, true);
      assert.equal(cfg.data.emailSending, false);

      const send = await request('/api/auth/email/send-code', { email: `strict.${run}@realmail.in` });
      assert.equal(send.status, 503);

      const before = (db.get('users') || []).length;
      const cust = await request('/api/auth/register', { name: 'Strict', email: `strict.${run}@realmail.in`, password: 'secret12', emailCode: '123456' });
      const rider = await request('/api/rider/register', { name: 'Strict', email: `strictr.${run}@realmail.in`, password: 'secret12', phone: '9876500011' });
      const shop = await request('/api/partner/register', { shopName: 'Strict', ownerName: 'Strict', email: `stricts.${run}@realmail.in`, password: 'secret12', phone: '9876500012' });
      for (const r of [cust, rider, shop]) assert.equal(r.status, 503, JSON.stringify(r.data));
      assert.equal((db.get('users') || []).length, before, 'no account was created');

      // Fake addresses are still rejected first with a clear 400.
      const fake = await request('/api/auth/register', { name: 'Fake', email: `x.${run}@mailinator.com`, password: 'secret12' });
      assert.equal(fake.status, 400);
    } finally {
      reset.__setResetTestHooks({ emailEnabled: true, email: async (to, code) => { mails.push({ to, code }); } });
    }
  });

  it('strict mode with email sending works end to end and marks the account verified', async () => {
    reset.__setResetTestHooks({ emailEnabled: true, verificationRequired: true, email: async (to, code) => { mails.push({ to, code }); } });
    try {
      const email = `strictok.${run}@realmail.in`;
      const noCode = await request('/api/auth/register', { name: 'Meera', email, password: 'secret12' });
      assert.equal(noCode.status, 400);
      await request('/api/auth/email/send-code', { email });
      const ok = await request('/api/auth/register', { name: 'Meera', email, password: 'secret12', emailCode: lastMail(email) });
      assert.equal(ok.status, 201, JSON.stringify(ok.data));
      assert.equal(ok.data.user.emailVerified, true);
    } finally {
      reset.__setResetTestHooks({ emailEnabled: true, email: async (to, code) => { mails.push({ to, code }); } });
    }
  });

  it('admin "Send test email": admin only, reports what Gmail said with a hint, never the password', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const admin = { id: `ev_admin_${run}`, name: 'Admin', email: `ev.admin.${run}@realmail.in`, role: 'admin' };
    const cust = { id: `ev_cust_${run}`, name: 'Cust', email: `ev.cust.${run}@realmail.in`, role: 'customer' };
    db.insert('users', admin); db.insert('users', cust); created.push(admin.id, cust.id);
    const call = async (u, body) => {
      const res = await fetch(`${baseUrl}/api/admin/email/test`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}` }, body: JSON.stringify(body) });
      return { status: res.status, data: await res.json(), raw: res };
    };
    assert.equal((await call(cust, { to: 'x@realmail.in' })).status, 403);
    assert.equal((await call(admin, { to: 'not-an-email' })).status, 400);

    const sent = [];
    reset.__setResetTestHooks({ emailEnabled: true, email: async (to, code, kind) => { sent.push({ to, kind }); } });
    const ok = await call(admin, { to: `t.${run}@realmail.in` });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal(ok.data.ok, true);
    assert.deepEqual(sent, [{ to: `t.${run}@realmail.in`, kind: 'test' }]);

    reset.__setResetTestHooks({ emailEnabled: true, email: async () => { throw Object.assign(new Error('Invalid login: 535-5.7.8 Username and Password not accepted'), { code: 'EAUTH', responseCode: 535 }); } });
    const bad = await call(admin, { to: `t.${run}@realmail.in` });
    assert.equal(bad.status, 502);
    assert.match(bad.data.error, /535/);
    assert.match(bad.data.hint, /app password/i);
    assert.equal(typeof bad.data.setup.passwordLength, 'number');
    assert.equal('pass' in bad.data.setup, false, 'the password itself is never returned');
    reset.__setResetTestHooks({ emailEnabled: true, email: async (to, code) => { mails.push({ to, code }); } });
  });

  it('without email sending configured, real addresses still register (no code step) but fake ones are blocked', async () => {
    reset.__setResetTestHooks({ emailEnabled: false, email: async (to, code) => { mails.push({ to, code }); } });
    try {
      const cfg = await request('/api/auth/email/config');
      assert.equal(cfg.data.verificationRequired, false);
      const ok = await request('/api/auth/register', { name: 'Kiran', email: `kiran.${run}@realmail.in`, password: 'secret12' });
      assert.equal(ok.status, 201, JSON.stringify(ok.data));
      assert.equal(ok.data.user.emailVerified, false, 'not proven by code, so not marked verified');
      const bad = await request('/api/auth/register', { name: 'Fake', email: `fake.${run}@nomail.in`, password: 'secret12' });
      assert.equal(bad.status, 400);
    } finally {
      reset.__setResetTestHooks({ emailEnabled: true, email: async (to, code) => { mails.push({ to, code }); } });
    }
  });
});
