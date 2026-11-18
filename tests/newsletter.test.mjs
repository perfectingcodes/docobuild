import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { registerNewsletter } from '../server/newsletter.mjs';

async function fixture(t, query) {
  const app = express();
  app.use(express.json());
  registerNewsletter(app, { pool: { query } });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return async body => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/newsletter`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
}

test('footer signup stores normalized email without a code; duplicates succeed', async t => {
  const calls = [];
  const post = await fixture(t, async (sql, params) => { calls.push({ sql, params }); return { rowCount: calls.length === 1 ? 1 : 0 }; });
  for (let i = 0; i < 2; i++) {
    const result = await post({ email: '  Signup@Example.com ' });
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
    assert.match(result.body.message, /Thank you/);
    assert.equal(result.body.code, undefined);
  }
  assert.match(calls[0].sql, /ON CONFLICT\(email\) DO NOTHING/);
  assert.deepEqual(calls[0].params.slice(1), ['signup@example.com', 'footer', null]);
});

test('footer signup rejects invalid values without writing', async t => {
  const post = await fixture(t, async () => { assert.fail('Invalid signup must not be stored'); });
  for (const email of ['', 'not-an-email', ['signup@example.com'], `${'a'.repeat(120)}@example.com`, null]) {
    assert.equal((await post({ email })).status, 400);
  }
});

test('footer signup reports database failure instead of a false thank-you', async t => {
  const post = await fixture(t, async () => { throw new Error('Synthetic database failure'); });
  const result = await post({ email: 'signup@example.com' });
  assert.equal(result.status, 503);
  assert.equal(result.body.ok, undefined);
});
