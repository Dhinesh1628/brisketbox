import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_audit_hardening_key_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

import { db } from '../db.js';
import { createToken } from '../services/auth.js';
import { buildSitemapXml } from '../services/sitemap.js';
import { renderPreviewHtml, __setIndexLoaderForTests } from '../services/linkPreview.js';

const INDEX = `<!doctype html><html><head>
<title>BrisketBox | Freshness, Sealed with Flavour</title>
<meta name="description" content="Home description" />
<meta property="og:title" content="Home title" />
<meta property="og:image" content="https://x.test/og-image.png" />
<link rel="canonical" href="https://x.test/" />
</head><body><div id="root"></div></body></html>`;

describe('sitemap.xml', () => {
  it('lists every product once, plus the shop and policy pages', () => {
    const xml = buildSitemapXml({
      siteUrl: 'https://shop.test/',
      products: [{ id: 'prod_1' }, { id: 'sc_fish_hilsa' }, { id: 'sc_fish_hilsa' }, { id: 'a&b' }]
    });
    assert.match(xml, /<loc>https:\/\/shop\.test\/<\/loc>/);
    for (const p of ['/privacy', '/terms', '/refund-policy', '/delivery', '/about', '/contact', '/faq']) {
      assert.ok(xml.includes(`<loc>https://shop.test${p}</loc>`), p);
    }
    assert.strictEqual((xml.match(/\/product\/sc_fish_hilsa</g) || []).length, 1);
    assert.ok(xml.includes('/product/a%26b<'), 'ids are URL-encoded');
    assert.ok(!xml.includes('//tracking'), 'no login-only pages');
  });

  it('gives each product its picture and name for image search', () => {
    const xml = buildSitemapXml({
      siteUrl: 'https://shop.test',
      products: [{ id: 'prod_1', name: 'Surmai <Steaks>', image: '/images/products/prod_1.webp' }, { id: 'p2', name: 'No picture' }]
    });
    assert.match(xml, /xmlns:image=/);
    assert.ok(xml.includes('<image:loc>https://shop.test/images/products/prod_1.webp</image:loc>'));
    assert.ok(xml.includes('<image:title>Surmai &lt;Steaks&gt;</image:title>'), 'names are escaped');
    assert.strictEqual((xml.match(/<image:image>/g) || []).length, 1, 'only products that have a picture');
  });
});

describe('link preview html', () => {
  it('replaces title, description, picture and canonical', () => {
    const out = renderPreviewHtml(INDEX, { title: 'Hilsa | BrisketBox', description: 'Seasonal "hilsa" & more', image: 'https://x.test/h.webp', url: 'https://x.test/product/sc_fish_hilsa' });
    assert.match(out, /<title>Hilsa \| BrisketBox<\/title>/);
    assert.match(out, /name="description" content="Seasonal &quot;hilsa&quot; &amp; more"/);
    assert.match(out, /property="og:title" content="Hilsa \| BrisketBox"/);
    assert.match(out, /property="og:image" content="https:\/\/x\.test\/h\.webp"/);
    assert.match(out, /rel="canonical" href="https:\/\/x\.test\/product\/sc_fish_hilsa"/);
    assert.ok(!out.includes('Home title'));
    assert.match(out, /<div id="root">/, 'the app still loads');
  });

  it('adds tags the page did not have', () => {
    const out = renderPreviewHtml('<html><head><title>t</title></head><body></body></html>', { title: 'A', description: 'B', image: 'C', url: 'D' });
    assert.match(out, /property="og:description" content="B"/);
    assert.match(out, /name="twitter:image" content="C"/);
    assert.match(out, /rel="canonical" href="D"/);
  });
});

describe('server routes for bots, sitemap and health', () => {
  let server;
  let baseUrl;
  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(resolve => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; resolve(); }); });
  });
  after(() => new Promise(resolve => server.close(resolve)));
  afterEach(() => __setIndexLoaderForTests(null));

  const get = (path) => new Promise((resolve, reject) => {
    http.get(baseUrl + path, res => {
      let body = '';
      res.on('data', d => (body += d));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject);
  });

  it('/product/:id returns the page with that product\'s own title', async () => {
    __setIndexLoaderForTests(async () => INDEX);
    const p = db.get('products')[0];
    const r = await get(`/product/${p.id}`);
    assert.strictEqual(r.status, 200);
    assert.ok(r.body.includes(`<title>${p.name} | BrisketBox</title>`));
    assert.match(r.body, /<div id="root">/);
  });

  it('an unknown product still returns the normal page (the app shows its own not-found)', async () => {
    __setIndexLoaderForTests(async () => INDEX);
    const r = await get('/product/does_not_exist');
    assert.strictEqual(r.status, 200);
    assert.ok(r.body.includes('Home title'));
  });

  it('policy addresses get their own title', async () => {
    __setIndexLoaderForTests(async () => INDEX);
    const r = await get('/privacy');
    assert.ok(r.body.includes('<title>Privacy Policy | BrisketBox</title>'));
  });

  it('says so when the page cannot be loaded, instead of a blank page', async () => {
    __setIndexLoaderForTests(async () => { throw new Error('down'); });
    const r = await get('/product/anything');
    assert.strictEqual(r.status, 503);
  });

  it('/sitemap.xml lists every product in the catalog', async () => {
    const r = await get('/sitemap.xml');
    assert.strictEqual(r.status, 200);
    assert.match(r.headers['content-type'], /xml/);
    const products = db.get('products');
    for (const p of products) assert.ok(r.body.includes(`/product/${encodeURIComponent(p.id)}<`), p.id);
  });

  it('an unknown page address gets a real 404 status, with the app page so the shop can show its own message', async () => {
    __setIndexLoaderForTests(async () => INDEX);
    const r = await get('/definitely-not-a-page');
    assert.strictEqual(r.status, 404);
    assert.match(r.body, /<div id="root">/);
  });

  it('a trailing slash goes to the clean address, keeps the query, and cannot redirect to another site', async () => {
    const a = await get('/catalog/?q=fish');
    assert.strictEqual(a.status, 308);
    assert.strictEqual(a.headers.location, '/catalog?q=fish');
    const b = await get('//example.com/');
    assert.strictEqual(b.status, 308);
    assert.strictEqual(b.headers.location, '/example.com', 'never a protocol-relative address');
    const c = await get('///');
    assert.ok(!String(c.headers.location || '').startsWith('//'));
  });

  it('a 404 still answers (plain text) when the page cannot be loaded', async () => {
    __setIndexLoaderForTests(async () => { throw new Error('down'); });
    const r = await get('/also/not/a/page');
    assert.strictEqual(r.status, 404);
    assert.match(r.body, /not found/i);
  });

  it('an unknown /api address is still handled by the API, not the page 404', async () => {
    __setIndexLoaderForTests(async () => INDEX);
    const r = await get('/api/definitely-not-an-endpoint');
    assert.ok(!r.body.includes('<div id="root">'));
  });

  it('/api/health no longer reports uptime', async () => {
    const r = await get('/api/health');
    const j = JSON.parse(r.body);
    assert.strictEqual(j.status, 'ok');
    assert.ok(!('uptime' in j));
  });
});

describe("seller FSSAI number on a customer's orders", () => {
  let server;
  let baseUrl;
  const run = Date.now().toString(36);
  const customer = { id: `cust_fssai_${run}`, name: 'Fssai Customer', email: `fssai.${run}@example.com`, role: 'customer' };
  const otherCustomer = { id: `cust_fssai2_${run}`, name: 'Other', email: `fssai2.${run}@example.com`, role: 'customer' };
  const withNumber = { id: `partner_fssai_${run}`, name: 'Shop A', shopId: `shop_fssai_${run}`, shopName: 'Shop A', email: `pa.${run}@example.com`, role: 'partner', approvalStatus: 'approved', fssaiNumber: '10020999000123' };
  const noNumber = { id: `partner_nofssai_${run}`, name: 'Shop B', shopId: `shop_nofssai_${run}`, shopName: 'Shop B', email: `pb.${run}@example.com`, role: 'partner', approvalStatus: 'approved', fssaiNumber: '' };
  const mkOrder = (id, partner, userId) => ({ id, orderNumber: id, userId, partnerId: partner.shopId, partnerName: partner.shopName, items: [], orderStatus: 'CONFIRMED', lifecycleStatus: 'CONFIRMED', total: 100, createdAt: new Date().toISOString() });

  before(async () => {
    for (const u of [customer, otherCustomer, withNumber, noNumber]) db.insert('users', u);
    db.insert('orders', mkOrder(`ord_fa_${run}`, withNumber, customer.id));
    db.insert('orders', mkOrder(`ord_fb_${run}`, noNumber, customer.id));
    const app = (await import('../server.js')).default;
    await new Promise(resolve => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; resolve(); }); });
  });
  after(() => new Promise(resolve => server.close(resolve)));

  const getJson = (path, user) => new Promise((resolve, reject) => {
    http.get(baseUrl + path, { headers: { Authorization: `Bearer ${createToken(user)}` } }, res => {
      let body = '';
      res.on('data', d => (body += d));
      res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(body) }));
    }).on('error', reject);
  });

  it("adds the shop's FSSAI number to the customer's order list, and nothing when the shop has none", async () => {
    const r = await getJson('/api/orders', customer);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.find(o => o.id === `ord_fa_${run}`).partnerFssai, '10020999000123');
    assert.ok(!('partnerFssai' in r.data.find(o => o.id === `ord_fb_${run}`)), 'no number is invented');
  });

  it('adds it to a single order too', async () => {
    const r = await getJson(`/api/orders/ord_fa_${run}`, customer);
    assert.strictEqual(r.data.partnerFssai, '10020999000123');
  });

  it('does not leak other partner details, and another customer cannot read the order', async () => {
    const r = await getJson('/api/orders', customer);
    const o = r.data.find(x => x.id === `ord_fa_${run}`);
    assert.ok(!JSON.stringify(o).includes('fssaiDoc'));
    const other = await getJson(`/api/orders/ord_fa_${run}`, otherCustomer);
    assert.strictEqual(other.status, 403);
  });
});
