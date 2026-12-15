import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_voice_search_32bytes_long_enough!';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

const { __setSpeechFetchForTests } = await import('../services/speechToText.js');

describe('voice search', () => {
  let server, baseUrl;
  const send = async (audio) => {
    const res = await fetch(`${baseUrl}/api/voice/transcribe`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio }) });
    return { status: res.status, data: await res.json() };
  };
  const clip = 'data:audio/m4a;base64,AAAAIGZ0eXBNNEEg';

  before(async () => {
    const app = (await import('../server.js')).default;
    await new Promise(r => { server = app.listen(0, () => { baseUrl = `http://127.0.0.1:${server.address().port}`; r(); }); });
  });
  after(async () => {
    __setSpeechFetchForTests(null);
    if (server) await new Promise(r => server.close(r));
  });

  it('says so when no speech key is set', async () => {
    assert.equal((await send(clip)).status, 503);
  });

  it('forwards the recording and returns the words', async () => {
    let sent;
    __setSpeechFetchForTests(async (url, options) => {
      sent = { url, form: options.body };
      return { ok: true, json: async () => ({ text: ' Seer fish. ' }) };
    });
    const res = await send(clip);
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.text, 'Seer fish');
    assert.match(sent.url, /audio\/transcriptions$/);
    assert.equal(sent.form.get('model'), 'whisper-large-v3-turbo');
    assert.equal(sent.form.get('file').name, 'search.m4a');
  });

  it('refuses anything that is not a short audio clip', async () => {
    assert.equal((await send('data:text/html;base64,PGI+')).status, 400);
    assert.equal((await send(`data:audio/m4a;base64,${'A'.repeat(1_500_001)}`)).status, 413);
  });

  it('reports a failure from the speech service without details', async () => {
    __setSpeechFetchForTests(async () => ({ ok: false, status: 429 }));
    const res = await send(clip);
    assert.equal(res.status, 502);
    assert.ok(!JSON.stringify(res.data).includes('429'));
  });
});
