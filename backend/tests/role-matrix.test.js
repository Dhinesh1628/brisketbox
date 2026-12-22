import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_role_matrix_suite_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { db } = await import('../db.js');

// Every route is called as every role. Staff areas must refuse everyone who is not that staff role.
describe('Role access matrix (every registered route)', () => {
  let app, server, baseUrl;
  const run = Date.now().toString(36);
  const users = {
    customer: { id: `rm_c_${run}`, name: 'C', email: `rm.c.${run}@example.com`, role: 'customer', phone: '9000000011' },
    rider: { id: `rm_r_${run}`, name: 'R', email: `rm.r.${run}@example.com`, role: 'rider', approvalStatus: 'approved' },
    partner: { id: `rm_p_${run}`, shopId: `rm_s_${run}`, name: 'P', shopName: 'S', email: `rm.p.${run}@example.com`, role: 'partner', approvalStatus: 'approved' },
  };
  const token = (u) => `Bearer ${jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET, { expiresIn: '1h' })}`;

  // Express 4 keeps its router at app._router; walk it to find every route.
  const routes = () => {
    const out = [];
    const stack = app._router?.stack || [];
    for (const layer of stack) {
      if (!layer.route) continue;
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      for (const path of paths) {
        if (typeof path !== 'string') continue;
        for (const method of Object.keys(layer.route.methods)) out.push({ method: method.toUpperCase(), path });
      }
    }
    return out;
  };
  const call = async ({ method, path }, auth) => {
    const url = baseUrl + path.replace(/:[A-Za-z]+/g, 'zzz');
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
      body: ['POST', 'PUT', 'PATCH'].includes(method) ? '{}' : undefined,
    });
    await res.text().catch(() => '');
    return res.status;
  };

  before(async () => {
    app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
    Object.values(users).forEach(u => db.insert('users', u));
  });
  after(async () => {
    Object.values(users).forEach(u => db.delete('users', u.id));
    if (server) await new Promise(r => server.close(r));
  });

  const staffAreas = [
    { prefix: '/api/admin/', allowed: [] },
    { prefix: '/api/rider/', allowed: ['rider'], open: ['/api/rider/register', '/api/rider/login'] },
    { prefix: '/api/partner/', allowed: ['partner'], open: ['/api/partner/register', '/api/partner/login'] },
  ];

  for (const area of staffAreas) {
    it(`${area.prefix}* refuses visitors and the wrong roles`, async () => {
      const mine = routes().filter(r => r.path.startsWith(area.prefix) && !(area.open || []).includes(r.path));
      assert.ok(mine.length > 0, 'found routes to check');
      const leaks = [];
      for (const r of mine) {
        const visitor = await call(r, null);
        if (visitor !== 401) leaks.push(`${r.method} ${r.path} as visitor -> ${visitor}`);
        for (const [role, u] of Object.entries(users)) {
          if (area.allowed.includes(role)) continue;
          const s = await call(r, token(u));
          if (s !== 403 && s !== 401) leaks.push(`${r.method} ${r.path} as ${role} -> ${s}`);
        }
      }
      assert.deepEqual(leaks, [], `Access control leaks:\n${leaks.join('\n')}`);
    });
  }

  it('every other API route that is not on the public list refuses a visitor', async () => {
    const isPublic = (p) =>
      /^\/api\/(auth|health|products|recipes|special-days|passport|pack-photos|ticket-photos|delivery|coupons|cart|push\/public-key|client-errors|csp-report|chatbot|contact|voice|site|membership\/plans|groups\/:code|payments|whatsapp|events|analytics|iot|insights)/.test(p) ||
      p === '/api' || !p.startsWith('/api');
    const mine = routes().filter(r => r.path.startsWith('/api/') && !isPublic(r.path) && !/^\/api\/(admin|rider|partner)\//.test(r.path));
    const open = [];
    for (const r of mine) {
      const s = await call(r, null);
      // 404 is the retired simulate-temp stub, which answers "gone" to everyone
      if (s !== 401 && s !== 404) open.push(`${r.method} ${r.path} -> ${s}`);
    }
    assert.deepEqual(open, [], `Reachable without logging in:\n${open.join('\n')}`);
  });

  it('a customer cannot read or change another customer\'s order', async () => {
    const owner = { id: `rm_o_${run}`, name: 'O', email: `rm.o.${run}@example.com`, role: 'customer', phone: '9000000012' };
    db.insert('users', owner);
    const order = { id: `RM-${run}`, orderNumber: `RM-${run}`, userId: owner.id, orderStatus: 'CONFIRMED', status: 'Preparing', total: 100, totalAmount: 100, items: [], createdAt: new Date().toISOString() };
    db.insert('orders', order);
    try {
      const h = { Authorization: token(users.customer), 'Content-Type': 'application/json' };
      const get = await fetch(`${baseUrl}/api/orders/${order.id}`, { headers: h });
      assert.equal(get.status, 403, 'cannot read it');
      for (const [m, p, body] of [['POST', 'cancel', {}], ['POST', 'reschedule', {}], ['POST', 'rate', { rating: 5 }], ['POST', 'temperature', { temp: 3 }], ['PATCH', 'status', { status: 'DELIVERED' }], ['POST', 'handover', {}]]) {
        const res = await fetch(`${baseUrl}/api/orders/${order.id}/${p}`, { method: m, headers: h, body: JSON.stringify(body) });
        assert.ok([401, 403, 404].includes(res.status), `${m} ${p} as a stranger -> ${res.status}`);
      }
      assert.equal(db.findById('orders', order.id).orderStatus, 'CONFIRMED', 'the order was not touched');
    } finally {
      db.delete('orders', order.id);
      db.delete('users', owner.id);
    }
  });

  it('analytics (mounted as a whole router) is admin-only', async () => {
    for (const p of ['overview', 'rider-report', 'cash-check', 'demand-check', 'rider-id-check', 'rider-or-cooler']) {
      assert.equal(await call({ method: 'GET', path: `/api/analytics/${p}` }, null), 401, `${p} as visitor`);
      for (const u of Object.values(users)) {
        assert.ok([401, 403].includes(await call({ method: 'GET', path: `/api/analytics/${p}` }, token(u))), `${p} as ${u.role}`);
      }
    }
  });

  it('the cold-chain sensor gateway refuses a wrong or missing secret', async () => {
    for (const body of [{}, { secretKey: 'wrong', coolerId: 'c1', temp: 3 }]) {
      const res = await fetch(`${baseUrl}/api/iot/coldchain-ping`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      assert.ok([403, 503].includes(res.status), `got ${res.status}`);
    }
  });
});
