import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAbandonedCheckoutEvent, buildOrderEvents, createKlaviyoOrderHook, KLAVIYO_REVISION } from '../server/klaviyo.mjs';

const line = {
  id: 'li_fixture', description: 'DOCO Multivitamin', quantity: 2, amount_subtotal: 5998, amount_total: 5398,
  price: { unit_amount: 2999, product: { id: 'prod_fixture',
    metadata: { doco_sku: 'multi' }, images: ['https://example.com/multivitamin.webp'], url: 'https://example.com/multivitamin' } }
};
function expired(patch = {}) {
  return {
    id: 'cs_test_recovery_fixture', status: 'expired', payment_status: 'unpaid', mode: 'payment', livemode: false,
    expires_at: 1795867200, currency: 'usd', amount_total: 5997,
    metadata: { doco_checkout: 'true' }, consent: { promotions: 'opt_in' },
    customer_details: { email: 'buyer@example.com', name: 'Test Buyer' },
    after_expiration: { recovery: { enabled: false } },
    line_items: { data: [structuredClone(line)] }, ...patch
  };
}
test('expired opted-in session builds the requested recovery payload with line URLs and session deduplication ID', () => {
  const session = expired();
  const result = buildAbandonedCheckoutEvent(session);
  assert.equal(result.data.type, 'event');
  const attributes = result.data.attributes;
  assert.equal(attributes.metric.data.attributes.name, 'Checkout Abandoned');
  assert.equal(attributes.unique_id, session.id);
  assert.equal(attributes.value, 59.97);
  assert.equal(attributes.value_currency, 'USD');
  assert.equal(attributes.time, new Date(session.expires_at * 1000).toISOString());
  assert.deepEqual(attributes.profile.data.attributes, { email: 'buyer@example.com', first_name: 'Test', last_name: 'Buyer' });
  assert.deepEqual(attributes.properties, {
    RecoveryURL: `https://docostrips.com/recover/${session.id}`,
    ItemNames: ['DOCO Multivitamin'], Currency: 'USD', IsSubscription: false,
    Items: [{ ProductName: 'DOCO Multivitamin', SKU: 'multi', Quantity: 2,
      ItemPrice: 29.99, RowTotal: 53.98, ImageURL: 'https://example.com/multivitamin.webp',
      URL: 'https://example.com/multivitamin' }]
  });
  assert.deepEqual(buildAbandonedCheckoutEvent(session), result);
  assert.doesNotMatch(JSON.stringify(result), /subscriptions|SUBSCRIBED|relationships|"list"/);
});
test('opt-out, missing, null, unknown or differently cased consent produces no abandoned event', () => {
  for (const consent of [undefined, null, {}, { promotions: null }, { promotions: 'opt_out' }, { promotions: 'OPT_IN' }, { promotions: 'yes' }]) {
    assert.equal(buildAbandonedCheckoutEvent(expired({ consent })), null);
  }
});
test('no checkout email, valid session ID, expired status or unpaid status means no abandoned event', () => {
  for (const patch of [
    { customer_details: null, customer_email: null },
    { customer_details: {}, customer: { email: 'customer-only@example.com' } },
    { id: 'invalid' }, { id: '../bad-session' },
    { status: 'open' }, { status: 'complete' }, { payment_status: 'paid' }
  ]) assert.equal(buildAbandonedCheckoutEvent(expired(patch)), null);
});
test('first-party recovery events work with no Stripe recovery URL and never reuse one', () => {
  for (const after_expiration of [null, { recovery: { enabled: false } },
    { recovery: { enabled: true, url: 'https://checkout.stripe.com/old-price-recovery' } }]) {
    const session = expired({ after_expiration });
    const event = buildAbandonedCheckoutEvent(session);
    assert.equal(event.data.attributes.properties.RecoveryURL, `https://docostrips.com/recover/${session.id}`);
    assert.doesNotMatch(JSON.stringify(event), /old-price-recovery/);
  }
});
test('customer_email fallback works without names and subscription status is retained', () => {
  const event = buildAbandonedCheckoutEvent(expired({ customer_details: null, customer_email: 'fallback@example.com',
    mode: 'subscription', amount_total: null, currency: 'eur' })).data.attributes;
  assert.deepEqual(event.profile.data.attributes, { email: 'fallback@example.com' });
  assert.equal(event.properties.IsSubscription, true);
  assert.equal(event.properties.Currency, 'EUR');
  assert.equal(event.value, 0);
});
test('shipping is excluded, free samples included, and bundle URLs fall back to the correct product', () => {
  const bundle = { ...line, price: { product: { metadata: { doco_sku: 'stack' } } } };
  const campaign = { ...line, price: { product: { metadata: { offer: 'mix5' } } } };
  const sample = { ...line, description: 'Sample Pack', quantity: 1, amount_subtotal: 0, amount_total: 0,
    price: { product: { metadata: { doco_sku: 'sample' } } } };
  const shipping = { ...line, description: 'US shipping', price: { product: { metadata: { doco_sku: '_shipping' } } } };
  const items = buildAbandonedCheckoutEvent(expired(), [bundle, campaign, sample, shipping]).data.attributes.properties.Items;
  assert.equal(items.length, 3);
  assert.equal(items[0].URL, 'https://docostrips.com/product?sku=mix-match-4');
  assert.equal(items[1].SKU, 'bf26-mix5');
  assert.equal(items[1].URL, 'https://docostrips.com/black-friday');
  assert.equal(items[2].RowTotal, 0);
});
test('Placed Order records normalized opt-in, opt-out or null without changing other order fields', () => {
  for (const [raw, expected] of [['opt_in', 'opt_in'], ['opt_out', 'opt_out'], [null, null], [undefined, null], ['invalid', null]]) {
    const session = expired({ status: 'complete', payment_status: 'paid', consent: { promotions: raw } });
    assert.equal(buildOrderEvents(session)[0].data.attributes.properties.PromoConsent, expected);
  }
});
function fixture({ session = expired(), env = { KLAVIYO_PRIVATE_KEY: 'fixture-only-not-a-real-key' }, fetchImpl } = {}) {
  const calls = [], logs = [], stripeCalls = [];
  const stripe = { checkout: { sessions: {
    retrieve: async () => { throw new Error('Expiry must use the consent snapshot, not customer data'); },
    listLineItems: (id, options) => { stripeCalls.push({ id, options }); return {
      autoPagingToArray: async () => session.line_items.data
    }; }
  } } };
  const hook = createKlaviyoOrderHook({ stripe, env, logger: { error: (...args) => logs.push(args) },
    fetchImpl: fetchImpl || (async (url, options) => { calls.push({ url, options }); return { ok: true }; }) });
  return { hook, calls, logs, stripeCalls, event: { type: 'checkout.session.expired', data: { object: session } } };
}
test('expiry hook uses existing Events API transport and only emits Checkout Abandoned, never subscription requests', async () => {
  const f = fixture();
  assert.equal(await f.hook(f.event), 'sent');
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://a.klaviyo.com/api/events');
  assert.equal(f.calls[0].options.headers.revision, KLAVIYO_REVISION);
  const sent = JSON.parse(f.calls[0].options.body).data.attributes;
  assert.equal(sent.metric.data.attributes.name, 'Checkout Abandoned');
  assert.equal(sent.unique_id, f.event.data.object.id);
  assert.deepEqual(f.stripeCalls[0].options.expand, ['data.price.product']);
});
test('missing key, no consent, no checkout email, foreign orders and wrong environments skip before any API call', async () => {
  const configurations = [
    { env: {} }, { session: expired({ consent: null }) }, { session: expired({ consent: { promotions: 'opt_out' } }) },
    { session: expired({ customer_details: null }) }, { session: expired({ metadata: {} }) },
    { session: expired({ livemode: true }) }
  ];
  for (const options of configurations) {
    const f = fixture(options);
    assert.equal(await f.hook(f.event), 'skipped');
    assert.equal(f.stripeCalls.length, 0);
    assert.equal(f.calls.length, 0);
  }
});
test('recovery provider failures are caught without leaking keys, email addresses or recovery URLs', async () => {
  for (const fetchImpl of [async () => ({ ok: false, status: 503 }), async () => { throw new Error('private body'); }]) {
    const f = fixture({ fetchImpl });
    assert.equal(await f.hook(f.event), 'failed');
    assert.equal(f.logs.length, 1);
    assert.doesNotMatch(JSON.stringify(f.logs), /buyer@|fixture-only|stripe.com|private body/);
  }
});
