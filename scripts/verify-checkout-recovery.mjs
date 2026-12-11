// Creates and immediately expires unpaid sandbox sessions only. No customer
// email or promotional opt-in is supplied, so no Klaviyo event can be emitted.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { stripe, pool } from '../server/stripe.mjs';

const base = process.env.TEST_BASE_URL || `https://${process.env.REPLIT_DEV_DOMAIN}`;
const commerce = await (await fetch(base + '/api/commerce')).json();
assert.ok(commerce.enabled && commerce.testMode, 'Requires an enabled preview sandbox');
assert.notEqual(process.env.NODE_ENV, 'production', 'Never run against live Stripe');
const pending = new Set();
const cases = [
  ['one-time', { items: [{ sku: 'multi', mode: 'once', qty: 1 }] }],
  ['Mix & Match 2', { items: [{ sku: 'mix2', mode: 'once', qty: 1, mix: { sleep: 1, calm: 1 } }] }],
  ['Mix & Match 3', { items: [{ sku: 'mix3', mode: 'once', qty: 1, mix: { sleep: 1, sport: 1, calm: 1 } }] }],
  ['Mix & Match 4', { items: [{ sku: 'stack', mode: 'sub', qty: 1, mix: { sleep: 2, sport: 1, calm: 1 } }] }],
  ['Sample Pack', { items: [{ sku: 'sample', mode: 'once', qty: 1 }] }],
  ['subscription', { items: [{ sku: 'multi', mode: 'sub', qty: 1 }] }],
  ['mixed subscription', { items: [{ sku: 'multi', mode: 'sub', qty: 1 }, { sku: 'sport', mode: 'once', qty: 1 }] }],
];
try {
  for (const [name, body] of cases) {
    const response = await fetch(base + '/api/create-checkout-session', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, 200, `${name}: ${result.error || 'session creation failed'}`);
    const id = result.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
    assert.ok(id, 'Must receive a test-mode session');
    pending.add(id);
    const session = await stripe.checkout.sessions.retrieve(id);
    assert.equal(session.livemode, false);
    assert.equal(session.consent_collection.promotions, 'auto');
    assert.equal(session.after_expiration.recovery.enabled, false);
    assert.ok(session.expires_at - session.created >= 7140 && session.expires_at - session.created <= 7200,
      'Session must expire approximately two hours after creation');
    assert.notEqual(session.consent?.promotions, 'opt_in');
    const expired = await stripe.checkout.sessions.expire(id);
    pending.delete(id);
    assert.equal(expired.status, 'expired');
    assert.ok(!expired.after_expiration.recovery.url, 'Stripe must not issue an old-price recovery URL');
    console.log(`PASS ${name}: Stripe accepted consent, disabled recovery and two-hour expiry; unpaid session expired safely`);
  }
} finally {
  for (const id of pending) {
    try { await stripe.checkout.sessions.expire(id); } catch (error) { console.error('Sandbox cleanup failed:', error.code || error.name); }
  }
  await pool.end();
}
