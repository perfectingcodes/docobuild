import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Stripe from 'stripe';
import { createStripeWebhookHandler } from '../server/stripe-webhook.mjs';

const stripe = new Stripe('test-not-a-real-api-key');
async function fixture(t, { explicit = true, hooks = {}, type = 'checkout.session.completed' } = {}) {
  const calls = [];
  const managed = 'whsec_managed_fixture';
  const secret = 'whsec_explicit_fixture';
  const sync = {
    processEvent: async event => calls.push(['sync', event.id]),
    processWebhook: async (body, signature) => {
      const event = stripe.webhooks.constructEvent(body, signature, managed);
      calls.push(['managed', event.id]);
    }
  };
  const app = express();
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }),
    createStripeWebhookHandler({
      stripe, getSync: () => sync, env: explicit ? { STRIPE_WEBHOOK_SECRET: secret } : {},
      fulfill: hooks.fulfill || (async event => calls.push(['fulfill', event.id])),
      trackOrder: hooks.trackOrder || (async event => calls.push(['klaviyo', event.id])),
      trackMetaPurchase: hooks.trackMetaPurchase || (async event => calls.push(['meta', event.id]))
    }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const body = JSON.stringify({ id: 'evt_fixture', type, data: { object: {} } });
  return { calls, post: async (signingSecret = secret, signed = true) => fetch(`http://127.0.0.1:${server.address().port}/api/stripe/webhook`, {
    method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(signed ? { 'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload: body, secret: signingSecret }) } : {}) }, body
  }) };
}
test('explicit STRIPE_WEBHOOK_SECRET verifies raw bytes and runs existing sync, fulfillment and marketing', async t => {
  const f = await fixture(t);
  assert.equal((await f.post()).status, 200);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.calls, [['sync', 'evt_fixture'], ['fulfill', 'evt_fixture'], ['klaviyo', 'evt_fixture'], ['meta', 'evt_fixture']]);
});
test('managed destination remains valid with or without an explicit dashboard secret', async t => {
  for (const explicit of [true, false]) {
    const f = await fixture(t, { explicit });
    assert.equal((await f.post('whsec_managed_fixture')).status, 200);
    assert.deepEqual(f.calls[0], ['managed', 'evt_fixture']);
  }
});
test('invalid or missing signatures never sync, fulfill or send marketing events', async t => {
  const f = await fixture(t);
  assert.equal((await f.post('whsec_wrong')).status, 400);
  assert.equal((await f.post('', false)).status, 400);
  assert.deepEqual(f.calls, []);
});
test('signature-verified expiry events reach the marketing hook through the same webhook', async t => {
  let received;
  const f = await fixture(t, { type: 'checkout.session.expired', hooks: { trackOrder: async event => { received = event; } } });
  assert.equal((await f.post()).status, 200);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(received.type, 'checkout.session.expired');
});
test('pending marketing and failed fulfillment cannot hold or fail webhook acknowledgement', async t => {
  const f = await fixture(t, { hooks: {
    fulfill: async () => { throw new Error('Synthetic email failure'); },
    trackOrder: async () => new Promise(() => {})
  } });
  const result = await Promise.race([f.post(), new Promise((_, reject) => setTimeout(() => reject(new Error('Webhook blocked')), 1000))]);
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { received: true });
});
