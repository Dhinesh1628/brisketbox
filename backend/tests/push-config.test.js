import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { generateVAPIDKeys } from 'web-push';

// Each case loads pushService in a fresh process because it reads env vars at import time.
const serviceUrl = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../services/pushService.js')).href;

function configWith(env) {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e',
    `const m = await import(${JSON.stringify(serviceUrl)}); console.log(JSON.stringify({ check: m.getPushConfigCheck(), enabled: m.isPushEnabled(), key: m.getPushPublicKey() }));`
  ], { env: { ...process.env, NODE_ENV: 'test', VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '', VAPID_SUBJECT: '', ...env }, encoding: 'utf8' });
  return JSON.parse(out.trim().split('\n').pop());
}

describe('VAPID configuration self-check (diagnoses Apple 403 BadJwtToken)', () => {
  const a = generateVAPIDKeys();
  const b = generateVAPIDKeys();

  it('a key pair from the same generation run matches', () => {
    const r = configWith({ VAPID_PUBLIC_KEY: a.publicKey, VAPID_PRIVATE_KEY: a.privateKey, VAPID_SUBJECT: 'https://brisketbox.vercel.app' });
    assert.deepEqual(r.check, { keyPairMatches: true, subjectOk: true });
    assert.equal(r.enabled, true);
  });

  it('keys from two different runs are reported as a mismatch', () => {
    const r = configWith({ VAPID_PUBLIC_KEY: a.publicKey, VAPID_PRIVATE_KEY: b.privateKey, VAPID_SUBJECT: 'mailto:owner@example.com' });
    assert.equal(r.check.keyPairMatches, false);
    assert.equal(r.check.subjectOk, true);
  });

  it('stray spaces, line breaks and quotes pasted into the dashboard are stripped', () => {
    const r = configWith({ VAPID_PUBLIC_KEY: ` "${a.publicKey}"\n`, VAPID_PRIVATE_KEY: `'${a.privateKey}' `, VAPID_SUBJECT: ' "https://brisketbox.vercel.app" ' });
    assert.deepEqual(r.check, { keyPairMatches: true, subjectOk: true });
    assert.equal(r.key, a.publicKey, 'browsers receive the clean public key');
  });

  it('an invalid subject is flagged', () => {
    const r = configWith({ VAPID_PUBLIC_KEY: a.publicKey, VAPID_PRIVATE_KEY: a.privateKey, VAPID_SUBJECT: 'brisketbox support' });
    assert.equal(r.check.subjectOk, false);
  });
});
