import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createToken, verifyToken, setAuthCookie } from '../services/auth.js';

const hours = (token) => { const t = verifyToken(token); return (t.exp - t.iat) / 3600; };

describe('sign-in lifetime', () => {
  it('gives riders 12 hours and everyone else 2', () => {
    assert.equal(hours(createToken({ id: 'r', role: 'rider' })), 12);
    for (const role of ['customer', 'partner', 'admin']) assert.equal(hours(createToken({ id: role, role })), 2);
  });

  it('keeps the cookie as long as the token', () => {
    let cookie = '';
    setAuthCookie({ setHeader: (_name, value) => { cookie = value; } }, createToken({ id: 'r', role: 'rider' }));
    assert.match(cookie, /Max-Age=43200(;|$)/);
  });
});
