import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The website on brisketbox.cv reaches this API through a Cloudflare proxy that passes the browser's Origin on.
// When the domain was missing from the allowlist, every sign-in and order was refused with a 403.
describe('CORS allowlist', () => {
  const src = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const block = src.slice(src.indexOf('const defaultOrigins = ['), src.indexOf('app.use(cors({'));
  const listFor = (env) => new Function('process', `${block}; return allowedOrigins;`)({ env });

  for (const env of [{}, { ALLOWED_ORIGINS: 'https://brisketbox.vercel.app' }]) {
    const label = env.ALLOWED_ORIGINS ? 'with ALLOWED_ORIGINS set' : 'with the defaults';
    it(`allows the live website ${label}`, () => {
      assert.ok(listFor(env).includes('https://brisketbox.cv'));
      assert.ok(listFor(env).includes('https://www.brisketbox.cv'));
    });
    it(`does not allow lookalike domains ${label}`, () => {
      for (const origin of ['https://brisketbox.cv.evil.com', 'https://evilbrisketbox.cv', 'http://brisketbox.cv']) {
        assert.ok(!listFor(env).includes(origin), origin);
      }
    });
  }
});
