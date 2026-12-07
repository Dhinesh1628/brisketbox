import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_audit_hardening_key_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

import { db } from '../db.js';
import { createToken } from '../services/auth.js';

describe('audit fixes: status pages, sensor route, API 404', () => {
  let server;
  let baseUrl;
  const run = Date.now().toString(36);
  const admin = { id: `admin_af_${run}`, name: 'Admin', email: `admin.af.${run}@example.com`, role: 'admin', approvalStatus: 'approved' };
  const customer = { id: `cust_af_${run}`, name: 'Cust', email: `cust.af.${run}@example.com`, role: 'customer' };

  before(async () => {
    db.insert('users', admin);
    db.insert('users', customer);
    const app = (await import('../server.js')).default;
    await new Promise(resolve => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; resolve(); }); });
  });
  after(() => new Promise(resolve => server.close(resolve)));

  const call = (method, path, { user, body } = {}) => new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = { ...(payload ? { 'Content-Type': 'application/json' } : {}), ...(user ? { Authorization: `Bearer ${createToken(user)}` } : {}) };
    const req = http.request(baseUrl + path, { method, headers }, res => {
      let text = '';
      res.on('data', d => (text += d));
      res.on('end', () => { let data = text; try { data = JSON.parse(text); } catch { /* not json */ } resolve({ status: res.statusCode, data, text }); });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });

  it('/api/db/status and /api/stats need an admin', async () => {
    for (const path of ['/api/db/status', '/api/stats']) {
      assert.strictEqual((await call('GET', path)).status, 401, `${path} signed out`);
      assert.strictEqual((await call('GET', path, { user: customer })).status, 403, `${path} as customer`);
      const asAdmin = await call('GET', path, { user: admin });
      assert.strictEqual(asAdmin.status, 200, `${path} as admin`);
    }
  });

  it('the signed-out response never names the database host', async () => {
    const r = await call('GET', '/api/db/status');
    assert.ok(!/mongodb|shard|\.net/i.test(r.text));
  });

  describe('/api/iot/coldchain-ping', () => {
    const good = { coolerId: 'BOX-1', temp: 2.5, secretKey: 'fake_test_gateway_key' };
    const withKey = async (fn) => {
      const old = process.env.IOT_SECRET_KEY;
      process.env.IOT_SECRET_KEY = 'fake_test_gateway_key';
      try { await fn(); } finally { if (old === undefined) delete process.env.IOT_SECRET_KEY; else process.env.IOT_SECRET_KEY = old; }
    };

    it('stays closed when no gateway key is configured (no built-in default key)', async () => {
      const old = process.env.IOT_SECRET_KEY;
      delete process.env.IOT_SECRET_KEY;
      try {
        assert.strictEqual((await call('POST', '/api/iot/coldchain-ping', { body: { ...good, secretKey: 'fake_test_old_default_key' } })).status, 503);
        assert.strictEqual((await call('POST', '/api/iot/coldchain-ping', { body: { coolerId: 'BOX-1', temp: 2 } })).status, 503);
      } finally { if (old !== undefined) process.env.IOT_SECRET_KEY = old; }
    });

    it('rejects a missing or wrong key', () => withKey(async () => {
      assert.strictEqual((await call('POST', '/api/iot/coldchain-ping', { body: { coolerId: 'BOX-1', temp: 2 } })).status, 403);
      assert.strictEqual((await call('POST', '/api/iot/coldchain-ping', { body: { ...good, secretKey: 'wrong' } })).status, 403);
    }));

    it('never invents a reading: no temperature or no box id is a 400', () => withKey(async () => {
      assert.strictEqual((await call('POST', '/api/iot/coldchain-ping', { body: { coolerId: 'BOX-1', secretKey: good.secretKey } })).status, 400);
      assert.strictEqual((await call('POST', '/api/iot/coldchain-ping', { body: { ...good, temp: '' } })).status, 400);
      assert.strictEqual((await call('POST', '/api/iot/coldchain-ping', { body: { ...good, temp: 'abc' } })).status, 400);
      assert.strictEqual((await call('POST', '/api/iot/coldchain-ping', { body: { temp: 2, secretKey: good.secretKey } })).status, 400);
    }));

    it('accepts a real reading from the gateway, including 0', () => withKey(async () => {
      const ok = await call('POST', '/api/iot/coldchain-ping', { body: good });
      assert.strictEqual(ok.status, 200);
      assert.strictEqual(ok.data.recordedTemp, 2.5);
      assert.strictEqual(ok.data.status, 'COLD_CHAIN_NORMAL');
      const zero = await call('POST', '/api/iot/coldchain-ping', { body: { ...good, temp: 0 } });
      assert.strictEqual(zero.data.recordedTemp, 0);
      const warm = await call('POST', '/api/iot/coldchain-ping', { body: { ...good, temp: 9 } });
      assert.strictEqual(warm.data.status, 'TEMPERATURE_BREACH_ALERT');
    }));
  });

  it('an unknown /api address is a JSON 404, not an HTML error page', async () => {
    const r = await call('GET', '/api/definitely-not-an-endpoint');
    assert.strictEqual(r.status, 404);
    assert.deepStrictEqual(r.data, { error: 'Not found' });
    const p = await call('POST', '/api/nope/nope', { body: { a: 1 } });
    assert.strictEqual(p.status, 404);
    assert.ok(!/Cannot (GET|POST)/.test(p.text));
  });

  describe('/api/csp-report', () => {
    const post = (type, payload) => new Promise((resolve, reject) => {
      const req = http.request(baseUrl + '/api/csp-report', { method: 'POST', headers: { 'Content-Type': type } }, res => {
        let text = '';
        res.on('data', d => (text += d));
        res.on('end', () => resolve({ status: res.statusCode, text }));
      });
      req.on('error', reject);
      req.write(payload);
      req.end();
    });
    const captureWarnings = async (fn) => {
      const seen = [];
      const original = console.warn;
      console.warn = (...args) => { seen.push(args.join(' ')); };
      try { await fn(); } finally { console.warn = original; }
      return seen;
    };

    it('accepts a browser report, logs only the directive, blocked host and page, and no query string', async () => {
      const body = JSON.stringify({ 'csp-report': { 'violated-directive': 'script-src-elem', 'blocked-uri': 'https://evil.example/x.js?token=SECRET', 'document-uri': 'https://shop.test/product/1?session=SECRET' } });
      const logs = await captureWarnings(async () => {
        const r = await post('application/csp-report', body);
        assert.strictEqual(r.status, 204);
      });
      const line = logs.find(l => l.includes('[csp-report]'));
      assert.ok(line, 'a log line was written');
      assert.ok(line.includes('script-src-elem') && line.includes('https://evil.example/x.js'));
      assert.ok(!line.includes('SECRET'), 'query strings are never logged');
    });

    it('also takes the newer reporting format, and garbage does not crash it', async () => {
      const modern = JSON.stringify([{ type: 'csp-violation', body: { effectiveDirective: 'img-src', blockedURL: 'https://x.test/a.png', documentURL: 'https://shop.test/' } }]);
      const logs = await captureWarnings(async () => {
        assert.strictEqual((await post('application/reports+json', modern)).status, 204);
        assert.strictEqual((await post('application/csp-report', '{"csp-report":"nonsense"}')).status, 204);
      });
      assert.ok(logs.some(l => l.includes('img-src')));
      const bad = await post('application/csp-report', '{not json');
      assert.ok(bad.status >= 400 && bad.status < 500, 'malformed JSON is a client error, not a crash');
      assert.strictEqual((await call('GET', '/api/health')).status, 200, 'the server is still fine');
    });
  });

  it('real /api routes still work (health, products)', async () => {
    assert.strictEqual((await call('GET', '/api/health')).status, 200);
    assert.strictEqual((await call('GET', '/api/products')).status, 200);
  });
});
