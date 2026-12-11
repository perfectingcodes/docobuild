import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { stripe, pool } from '../server/stripe.mjs';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const item = (sku, qty = 1, mode = 'once') => ({ sku, qty, mode });
try {
  const state = await (await fetch(`${base}/api/commerce`)).json();
  assert.equal(state.enabled, true, 'Stripe checkout must be connected');
  assert.equal(state.testMode, true, 'Shipping checks must only run in sandbox');
  for (const [label, items, total, shipping] of [
    ['one single box', [item('multi')], 3495, 0],
    ['Mix & Match 2', [{ sku: 'mix2', qty: 1, mode: 'once', mix: { multi: 1, sport: 1 } }], 5990, 0],
    ['Mix & Match 3', [{ sku: 'mix3', qty: 1, mode: 'once', mix: { multi: 1, sport: 1, calm: 1 } }], 8485, 0],
    ['Mix & Match 4', [{ sku: 'stack', qty: 1, mode: 'once', mix: { multi: 1, sport: 1, calm: 1, sleep: 1 } }], 10485, 0],
    ['two single boxes', [item('multi', 2)], 6990, 0],
    ['Sample Pack alone', [item('sample')], 1199, 0],
    ['Sample Pack + one single', [item('sample'), item('multi')], 4694, 0],
    ['Sample Pack + Mix & Match 2', [item('sample'), { sku: 'mix2', qty: 1, mode: 'once', mix: { multi: 1, sport: 1 } }], 7189, 0],
    ['monthly single', [item('multi', 1, 'sub')], 2971, 0],
    ['monthly Mix & Match 2', [{ sku: 'mix2', qty: 1, mode: 'sub', mix: { multi: 1, sport: 1 } }], 5092, 0],
    ['monthly Mix & Match 3', [{ sku: 'mix3', qty: 1, mode: 'sub', mix: { multi: 1, sport: 1, calm: 1 } }], 7212, 0],
    ['monthly Mix & Match 4', [{ sku: 'stack', qty: 1, mode: 'sub', mix: { multi: 1, sport: 1, calm: 1, sleep: 1 } }], 8912, 0],
  ]) {
    const response = await fetch(`${base}/api/create-checkout-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base, 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({ items }),
    });
    assert.equal(response.status, 200, `${label} checkout creation`);
    const checkout = await response.json();
    const id = checkout.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
    assert.ok(id, 'Must be a sandbox session');
    try {
      const session = await stripe.checkout.sessions.retrieve(id);
      assert.equal(session.livemode, false);
      assert.equal(session.amount_total, total, `${label} total`);
      assert.equal(checkout.total, total / 100);
      const lines = await stripe.checkout.sessions.listLineItems(id, { expand: ['data.price.product'] });
      const shippingTotal = lines.data
        .filter(line => line.price.product.metadata?.doco_sku === '_shipping')
        .reduce((sum, line) => sum + line.amount_total, 0);
      assert.equal(shippingTotal, shipping, `${label} shipping`);
      console.log(`PASS Stripe sandbox: ${label}: shipping $${(shipping / 100).toFixed(2)}, total $${(total / 100).toFixed(2)}`);
    } finally {
      await stripe.checkout.sessions.expire(id);
    }
  }
} finally {
  await pool.end();
}
