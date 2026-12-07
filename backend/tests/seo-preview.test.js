import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_audit_hardening_key_32bytes_long!';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

import { db } from '../db.js';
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

  it('/api/health no longer reports uptime', async () => {
    const r = await get('/api/health');
    const j = JSON.parse(r.body);
    assert.strictEqual(j.status, 'ok');
    assert.ok(!('uptime' in j));
  });
});
