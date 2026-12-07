import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_audit_hardening_key_32bytes_long!';

import { processCustomerMessage } from '../services/aiChatbot.js';
import { __setClientForTests, __resetLimitsForTests, aiEnabled, breaksClaimsRules, looksLikeQuestion } from '../services/aiAssistant.js';

const ask = (m, ip = '1.2.3.4') => processCustomerMessage(m, '', { itemsCount: 0, items: [], subtotal: 0, total: 0 }, { ip });

function fakeClient(reply, calls = []) {
  return {
    beta: {
      messages: {
        create: async (req) => {
          calls.push(req);
          if (reply instanceof Error) throw reply;
          return { stop_reason: 'end_turn', content: [{ type: 'text', text: reply }] };
        }
      }
    }
  };
}

describe('Chatbot AI assistant', () => {
  beforeEach(() => __resetLimitsForTests());
  afterEach(() => __setClientForTests(null));

  it('is off in tests unless a client is injected (no real calls, no key needed)', () => {
    assert.strictEqual(aiEnabled(), false);
    __setClientForTests(fakeClient('x'));
    assert.strictEqual(aiEnabled(), true);
  });

  it('answers a free-form question with the AI reply', async () => {
    const calls = [];
    __setClientForTests(fakeClient('Mutton Curry Cut works well for biryani.', calls));
    const r = await ask('Is mutton heavy to digest for elders at home?');
    assert.strictEqual(r.reply, 'Mutton Curry Cut works well for biryani.');
    assert.strictEqual(calls.length, 1);
    assert.match(calls[0].system, /BrisketBox assistant/);
    assert.match(calls[0].system, /Never promise or estimate delivery times/);
  });

  it('sends only the question, never a phone number or the cart', async () => {
    const calls = [];
    __setClientForTests(fakeClient('Sure.', calls));
    await processCustomerMessage('Which fish is good for small kids?', '+919999912345', { items: [{ name: 'Secret Item' }] }, { ip: '9.9.9.9' });
    const sent = JSON.stringify(calls[0]);
    assert.ok(!sent.includes('919999912345'));
    assert.ok(!sent.includes('Secret Item'));
  });

  it('keeps actions on the rule-based path (cart, coupons)', async () => {
    const calls = [];
    __setClientForTests(fakeClient('AI should not answer this', calls));
    const r = await ask('view my cart');
    assert.ok(r.actionCard || r.action);
    assert.strictEqual(calls.length, 0);
    const r2 = await ask('apply coupon please');
    assert.notStrictEqual(r2.reply, 'AI should not answer this');
    assert.strictEqual(calls.length, 0);
  });

  it('short chips and greetings do not call the AI', async () => {
    const calls = [];
    __setClientForTests(fakeClient('nope', calls));
    for (const q of ['hello', "Today's fish", 'Mutton cuts', 'Show today\'s deals']) await ask(q);
    assert.strictEqual(calls.length, 0);
  });

  it('falls back to the rule-based answer when the AI fails', async () => {
    __setClientForTests(fakeClient(new Error('boom')));
    const r = await ask('How do I know when the fish is cooked properly?');
    assert.ok(r.reply && r.reply.length > 10);
  });

  it('drops an AI reply that makes a claim the shop has not confirmed', async () => {
    for (const bad of ['Our fish is FSSAI certified.', 'Delivery in 30 minutes, guaranteed.', 'Store it at 4°C.', 'We offer a freshness guarantee.']) {
      __setClientForTests(fakeClient(bad));
      const r = await ask('Tell me about how you keep your fish and meat safe for me?');
      assert.notStrictEqual(r.reply, bad);
    }
    assert.ok(breaksClaimsRules('Delivered within 20 minutes'));
    assert.ok(!breaksClaimsRules('Cook the chicken until no pink remains.'));
  });

  it('rate limits one visitor and then uses the rule-based answer', async () => {
    const calls = [];
    __setClientForTests(fakeClient('AI answer', calls));
    for (let i = 0; i < 9; i++) await ask('Is fish a good choice for elders at home?', '7.7.7.7');
    assert.strictEqual(calls.length, 6);
  });

  it('question detection', () => {
    assert.ok(looksLikeQuestion('which is better for curry, thigh or breast'));
    assert.ok(looksLikeQuestion('is it spicy?'));
    assert.ok(!looksLikeQuestion('hi'));
    assert.ok(!looksLikeQuestion("Today's fish"));
  });
});
