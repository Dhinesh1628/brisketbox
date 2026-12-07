import { describe, it } from 'node:test';
import assert from 'node:assert';

// The invoice builder is plain TypeScript with no browser imports, so it runs here under Node 22+.
import { buildInvoiceHtml, escapeHtml } from '../../frontend/src/utils/invoiceHtml.ts';

const order = {
  id: 'ord_1',
  orderNumber: 'BB1001',
  customerName: 'Asha',
  deliveryAddress: '12 Main Road, Bengaluru',
  items: [{ name: 'Surmai Steaks', unit: '500g', quantity: 1, price: 799 }],
  subtotal: 799,
  shippingFee: 0,
  total: 799,
  paymentStatus: 'PAID'
};
const ctx = { supportEmail: '', gstin: '', fssaiLicense: '', pin: '1234' };

describe('invoice FSSAI and GST lines', () => {
  it('prints the supplying shop and its FSSAI number when the order has them', () => {
    const html = buildInvoiceHtml({ ...order, partnerName: 'Fresh Shop', partnerFssai: '10020999000123' }, ctx);
    assert.match(html, /Supplying shop:<\/strong> Fresh Shop/);
    assert.match(html, /Shop FSSAI licence: 10020999000123/);
  });

  it('prints no FSSAI line at all when no number exists, and never invents one', () => {
    const html = buildInvoiceHtml({ ...order, partnerName: 'Fresh Shop' }, ctx);
    assert.match(html, /Supplying shop:/);
    assert.ok(!/FSSAI/i.test(html), 'no FSSAI wording without a number');
    assert.ok(!/GSTIN/i.test(html), 'no GSTIN wording without a number');
    assert.ok(!/Supplying shop/.test(buildInvoiceHtml(order, ctx)), 'no shop line before a shop is assigned');
  });

  it('prints BrisketBox\'s own GSTIN and FSSAI licence only when they are set', () => {
    const html = buildInvoiceHtml(order, { ...ctx, gstin: '29ABCDE1234F1Z5', fssaiLicense: '11223344556677' });
    assert.match(html, /GSTIN: 29ABCDE1234F1Z5/);
    assert.match(html, /FSSAI licence: 11223344556677/);
  });

  it('escapes the new fields so a shop name cannot inject markup', () => {
    const html = buildInvoiceHtml({ ...order, partnerName: '<img src=x onerror=alert(1)>', partnerFssai: '"><script>x</script>' }, ctx);
    assert.ok(!html.includes('<img src=x'));
    assert.ok(!html.includes('<script>x</script>'));
    assert.strictEqual(escapeHtml('a&b<"\'>'), 'a&amp;b&lt;&quot;&#39;&gt;');
  });

  it('keeps the existing invoice content', () => {
    const html = buildInvoiceHtml(order, { ...ctx, supportEmail: 'help@example.com' });
    assert.match(html, /Tax Invoice/);
    assert.match(html, /Handover PIN:[\s\S]*1234/);
    assert.match(html, /Support: help@example\.com/);
    assert.match(html, /Surmai Steaks/);
    assert.match(html, /₹799/);
  });
});
