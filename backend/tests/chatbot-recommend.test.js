import { describe, it } from 'node:test';
import assert from 'node:assert';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_audit_hardening_key_32bytes_long!';

import { db } from '../db.js';
import { processCustomerMessage } from '../services/aiChatbot.js';

const ask = (m) => processCustomerMessage(m, '', { itemsCount: 0, items: [], subtotal: 0, total: 0 });

describe('Chatbot: recommendations and whole-catalog search', () => {
  it('"which is the best dish" gets real suggestions, not the welcome message', async () => {
    for (const q of ['which is the best dish', 'best dish', 'what do you recommend', 'which one should I try']) {
      const r = await ask(q);
      assert.ok(!/Welcome to BrisketBox/.test(r.reply), `${q}: fell back to the welcome message`);
      assert.match(r.reply, /depends on what you are cooking/);
      assert.ok(Array.isArray(r.products));
    }
  });

  it('makes no sales or ranking claim', async () => {
    const r = await ask('which is the best dish');
    assert.doesNotMatch(r.reply, /best[- ]?sell|most popular|number one|#1|guarantee/i);
  });

  it('a named category still gets its own list', async () => {
    const r = await ask('best fish for curry');
    assert.match(r.reply, /Seafood Selection/);
  });

  it('finds catalog products beyond the first eight by name', async () => {
    // Added in memory only (no save), then removed again.
    const list = db.get('products');
    const extra = [
      { id: 'sc_test_hilsa', name: 'Hilsa', category: 'Fish & Seafood', description: 'Seasonal hilsa for shorshe ilish.', price: 900, unit: '500g' },
      { id: 'sc_test_liver', name: 'Goat Liver', category: 'Tender Mutton', description: 'Goat liver in chunks.', price: 400, unit: '500g' }
    ];
    list.push(...extra);
    try {
      const r = await ask('do you have hilsa');
      assert.match(r.reply, /Hilsa/);
      assert.ok(r.products.some(p => p.id === 'sc_test_hilsa'));
      const r2 = await ask('goat liver price');
      assert.ok(r2.products.some(p => p.id === 'sc_test_liver'));
    } finally {
      for (const e of extra) {
        const i = list.findIndex(p => p.id === e.id);
        if (i >= 0) list.splice(i, 1);
      }
    }
  });

  it('unknown text still falls back to the welcome message', async () => {
    const r = await ask('hello');
    assert.match(r.reply, /Welcome to BrisketBox/);
  });
});
