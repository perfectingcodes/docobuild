import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOrderEvents, createKlaviyoOrderHook, KLAVIYO_REVISION, stripeProfile } from '../server/klaviyo.mjs';
import { mix4Metadata } from '../server/mix4.mjs';
import { buildOfferCheckout } from '../server/bf26-checkout.mjs';

function line(sku, quantity = 1, amount = 2999, extra = {}) {
  return { id: `li_${sku}`, description: sku === '_shipping' ? 'US shipping' : `DOCO ${sku}`, quantity,
    amount_subtotal: amount * quantity, amount_total: amount * quantity,
    price: { unit_amount: amount, product: { id: `prod_${sku}`, metadata: { doco_sku: sku }, images: [] } }, ...extra };
}
function session(extra = {}) {
  return { id: 'cs_test_klaviyo_order', created: 1795810000, currency: 'usd',
    mode: 'payment', payment_status: 'paid', status: 'complete', livemode: false,
    metadata: { doco_checkout: 'true' }, amount_total: 5998,
    customer_details: { email: 'buyer@example.com', name: 'Test Middle Buyer', phone: '+1 (202) 555-0101' },
    line_items: { data: [line('multi', 2)] }, ...extra };
}
test('Placed Order uses authoritative Stripe total, profile, currency, discounts and session deduplication ID', () => {
  const order = session({ amount_total: 5997, discounts: [{ promotion_code: { code: 'LETSGO10' } }],
    line_items: { data: [line('multi', 2, 2999, { amount_total: 5398 }), line('_shipping', 1, 599)] } });
  const payloads = buildOrderEvents(order);
  assert.equal(payloads.length, 2);
  const event = payloads[0].data.attributes;
  assert.equal(event.metric.data.attributes.name, 'Placed Order');
  assert.equal(event.unique_id, order.id);
  assert.equal(event.value, 59.97);
  assert.equal(event.value_currency, 'USD');
  assert.deepEqual(event.profile.data.attributes, {
    email: 'buyer@example.com', first_name: 'Test', last_name: 'Middle Buyer', phone_number: '+12025550101'
  });
  assert.deepEqual(event.properties, {
    OrderId: order.id, ItemNames: ['DOCO multi'], DiscountCode: 'LETSGO10', IsSubscription: false, PromoConsent: null,
    Items: [{ ProductName: 'DOCO multi', SKU: 'multi', Quantity: 2, ItemPrice: 29.99,
      RowTotal: 53.98, ImageURL: 'https://docostrips.com/assets/pouch-multi.webp' }]
  });
  assert.equal(payloads[1].data.attributes.metric.data.attributes.name, 'Ordered Product');
  assert.equal(payloads[1].data.attributes.unique_id, order.id + ':multi');
  assert.equal(payloads[1].data.attributes.value, 53.98);
  assert.deepEqual(buildOrderEvents(order), payloads);
});
test('subscription events are flagged and repeated SKU lines do not collide', () => {
  const payloads = buildOrderEvents(session({ mode: 'subscription',
    line_items: { data: [line('multi'), line('multi', 1, 2549)] } }));
  assert.ok(payloads.every(p => p.data.attributes.properties.IsSubscription));
  assert.equal(new Set(payloads.map(p => p.data.attributes.unique_id)).size, 3);
  assert.deepEqual(payloads, buildOrderEvents(session({ mode: 'subscription',
    line_items: { data: [line('multi'), line('multi', 1, 2549)] } })));
});
test('Mix & Match details survive marketing order payloads without enabling subscriptions', () => {
  const metadata = mix4Metadata([{ sku: 'stack', mode: 'once', qty: 1, mix: { multi: 1, sport: 0, calm: 1, sleep: 2 } }]);
  const event = buildOrderEvents(session({ amount_total: 7999, metadata,
    line_items: { data: [line('stack', 1, 7999)] } }))[0].data.attributes;
  assert.equal(event.properties.IsSubscription, false);
  assert.match(event.properties.PackingDetails, /2x Sleep/);
  assert.equal(event.value, 79.99);
});
test('Black Friday bundle and free sample events retain formula packing details and zero value', () => {
  const params = buildOfferCheckout([{ offer: 'mix5', quantity: 1,
    formulas: { multi: 1, sport: 1, calm: 1, sleep: 2 } }],
  { promoOptions: { now: new Date('2026-11-27T12:00:00Z') } });
  const payloads = buildOrderEvents(session({ metadata: params.metadata, amount_total: 7999,
    line_items: { data: [
      line('offer', 1, 7999, { price: { product: { metadata: { offer: 'mix5' } } } }),
      line('sample', 1, 0)
    ] } }));
  assert.equal(payloads.length, 3);
  assert.equal(payloads[1].data.attributes.properties.SKU, 'bf26-mix5');
  assert.equal(payloads[2].data.attributes.value, 0);
  assert.match(payloads[0].data.attributes.properties.PackingDetails, /2 × Sleep/);
});
test('unpaid or missing-email sessions never become orders; customer fallback and absent names are supported', () => {
  assert.deepEqual(buildOrderEvents(session({ payment_status: 'unpaid' })), []);
  assert.deepEqual(buildOrderEvents(session({ customer_details: {} })), []);
  assert.deepEqual(stripeProfile({ customer_email: 'buyer@example.com' }), { email: 'buyer@example.com' });
  assert.deepEqual(stripeProfile({ customer: { email: 'buyer@example.com', name: 'Buyer', phone: 'invalid' } }),
    { email: 'buyer@example.com', first_name: 'Buyer' });
});
function hookFixture({ env = { KLAVIYO_PRIVATE_KEY: 'test-only-key' }, fetchImpl } = {}) {
  const requests = [], logs = [], retrievals = [];
  const order = session();
  const stripe = { checkout: { sessions: {
    retrieve: async (...args) => { retrievals.push(args); return order; },
    listLineItems: () => ({ autoPagingToArray: async () => order.line_items.data })
  } } };
  const hook = createKlaviyoOrderHook({ stripe, env, logger: { error: (...args) => logs.push(args) },
    fetchImpl: fetchImpl || (async (url, options) => { requests.push({ url, options }); return { ok: true }; }) });
  return { hook, requests, logs, retrievals, event: { type: 'checkout.session.completed', data: { object: order } } };
}
test('server Events API sends correct auth/revision and expanded product data', async () => {
  const f = hookFixture();
  assert.equal(await f.hook(f.event), 'sent');
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[0].url, 'https://a.klaviyo.com/api/events');
  assert.equal(f.requests[0].options.headers.Authorization, 'Klaviyo-API-Key test-only-key');
  assert.equal(f.requests[0].options.headers.revision, KLAVIYO_REVISION);
  assert.equal(JSON.parse(f.requests[0].options.body).data.attributes.unique_id, f.event.data.object.id);
  f.event.type = 'checkout.session.async_payment_succeeded';
  assert.equal(await f.hook(f.event), 'sent');
});
test('missing key skips before Stripe access; unrelated, unpaid, foreign and wrong-environment events skip', async () => {
  const noKey = hookFixture({ env: {} });
  assert.equal(await noKey.hook(noKey.event), 'skipped');
  assert.equal(noKey.retrievals.length, 0);
  for (const patch of [{ payment_status: 'unpaid' }, { livemode: true }, { metadata: {} }]) {
    const f = hookFixture();
    Object.assign(f.event.data.object, patch);
    assert.equal(await f.hook(f.event), 'skipped');
    assert.equal(f.requests.length, 0);
  }
  const f = hookFixture(); f.event.type = 'invoice.paid';
  assert.equal(await f.hook(f.event), 'skipped');
});
test('HTTP and network failures are caught per event without logging customer data or credentials', async () => {
  for (const fetchImpl of [async () => ({ ok: false, status: 429 }), async () => { throw new Error('sensitive provider body'); }]) {
    const f = hookFixture({ fetchImpl });
    assert.equal(await f.hook(f.event), 'failed');
    assert.equal(f.logs.length, 2);
    assert.doesNotMatch(JSON.stringify(f.logs), /buyer@example|test-only-key|sensitive provider body/);
  }
});
