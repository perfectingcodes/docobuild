import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { registerNewsletter } from '../server/newsletter.mjs';

async function fixture(t, query, notify = async () => 'sent') {
  const app = express();
  app.use(express.json());
  registerNewsletter(app, { pool: { query }, notify });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return async (body, path = '/api/newsletter') => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
}

test('footer signup stores normalized email and leaves the welcome to Klaviyo', async t => {
  const calls = [], emails = [];
  const post = await fixture(t, async (sql, params) => { calls.push({ sql, params }); return { rowCount: calls.length === 1 ? 1 : 0 }; },
    async (...args) => { emails.push(args); return 'sent'; });
  for (let i = 0; i < 2; i++) {
    const result = await post({ email: '  Signup@Example.com ' });
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
    assert.match(result.body.message, /Thank you/);
    assert.equal(result.body.code, undefined);
  }
  assert.match(calls[0].sql, /ON CONFLICT\(email\) DO NOTHING/);
  assert.deepEqual(calls[0].params.slice(1), ['signup@example.com', 'footer', 'LETSGO10']);
  assert.deepEqual(emails, []); // footer welcome is sent by the Klaviyo flow
});

test('concurrent footer and popup signups never double-send, and popup keeps its code response', async t => {
  const saved = new Set(), emails = [];
  const post = await fixture(t, async (_sql, params) => {
    const first = !saved.has(params[1]); saved.add(params[1]); return { rowCount: first ? 1 : 0 };
  }, async (...args) => { emails.push(args); return 'sent'; });
  const results = await Promise.all([
    post({ email: 'Signup@Example.com' }), post({ email: 'signup@example.com' }, '/api/subscribe'),
  ]);
  assert.ok(emails.length <= 1);
  assert.equal(results[1].body.code, 'LETSGO10');
});

test('email failure leaves the signup saved and does not retry on duplicate signup', async t => {
  let saved = false, attempts = 0;
  const post = await fixture(t, async () => { const first = !saved; saved = true; return { rowCount: first ? 1 : 0 }; },
    async () => { attempts++; throw new Error('Synthetic mail failure'); });
  assert.equal((await post({ email: 'signup@example.com' }, '/api/subscribe')).status, 200);
  assert.equal(saved, true);
  assert.equal((await post({ email: 'signup@example.com' }, '/api/subscribe')).status, 200);
  assert.equal(attempts, 1);
});

test('footer signup rejects invalid values without writing', async t => {
  const post = await fixture(t, async () => { assert.fail('Invalid signup must not be stored'); });
  for (const email of ['', 'not-an-email', ['signup@example.com'], `${'a'.repeat(120)}@example.com`, null]) {
    assert.equal((await post({ email })).status, 400);
  }
});

test('footer signup reports database failure instead of a false thank-you', async t => {
  const post = await fixture(t, async () => { throw new Error('Synthetic database failure'); });
  const result = await post({ email: 'signup@example.com' }, '/api/subscribe');
  assert.equal(result.status, 503);
  assert.equal(result.body.ok, undefined);
});
