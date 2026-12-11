import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, purchaseModes } from '../server/catalog.mjs';
import { buildCheckout } from '../server/checkout.mjs';
import { buildOfferCheckout, BF26_OFFERS } from '../server/bf26-checkout.mjs';
import { buildRecoveredCheckout, createCheckoutRecoveryHandler, RECOVERY_SHOP_URL,
  recoveryLink } from '../server/checkout-recovery.mjs';

const now = Date.parse('2026-12-01T06:00:00Z'); // One hour after the sale has ended.
const prices = Object.entries(CATALOG).flatMap(([sku, product]) =>
  purchaseModes(product).map(mode => ({ sku, mode, id: `current_${sku}_${mode}`, unit_amount: product[mode] })))
  .concat(['once', 'sub'].map(mode => ({ sku: '_shipping', mode, id: `current_shipping_${mode}`, unit_amount: 599 })));
function line(sku = 'multi', qty = 2, mode = 'once') {
  return { quantity: qty, amount_total: 1, price: { id: 'old_price_never_reused', unit_amount: 1,
    type: mode === 'sub' ? 'recurring' : 'one_time',
    recurring: mode === 'sub' ? { interval: 'month' } : null,
    product: { metadata: { doco_sku: sku } } } };
}
function expired(patch = {}) {
  return {
    id: 'cs_test_expired123456789', status: 'expired', payment_status: 'unpaid',
    mode: 'payment', livemode: false, expires_at: now / 1000 - 3600,
    metadata: { doco_checkout: 'true', checkout_request_id: 'old_request', utm_source: 'newsletter' },
    consent: { promotions: 'opt_in' }, customer_details: { email: 'buyer@example.com' },
    discounts: [{ coupon: 'old_sale_coupon' }], amount_total: 1,
    after_expiration: { recovery: { enabled: true, url: 'https://checkout.stripe.com/old-price-link' } },
    ...patch,
  };
}
const options = { now, production: false, requestId: 'fresh_request',
  successUrl: 'https://docostrips.com/thanks.html?session_id={CHECKOUT_SESSION_ID}&proof=fixture' };

function fixture({ session = expired(), lines = [line()], retrieveError, listError, priceError, createError,
  time = now, production = false, createdURL = 'https://checkout.stripe.com/c/pay/cs_test_fresh123456' } = {}) {
  const calls = { retrieve: [], lines: [], prices: 0, create: [], logs: [] };
  const handler = createCheckoutRecoveryHandler({
    stripe: { checkout: { sessions: {
      retrieve: async id => { calls.retrieve.push(id); if (retrieveError) throw retrieveError; return session; },
      listLineItems: (id, params) => {
        calls.lines.push({ id, params });
        return { autoPagingToArray: async () => { if (listError) throw listError; return lines; } };
      },
    } } },
    listPrices: async () => { calls.prices++; if (priceError) throw priceError; return prices; },
    createSession: async (params, requestId) => {
      calls.create.push({ params, requestId }); if (createError) throw createError; return { url: createdURL };
    },
    confirmationProof: () => 'f'.repeat(64), now: () => time, production,
    logger: { error: (...args) => calls.logs.push(args) },
  });
  async function run(id = session?.id || 'cs_test_expired123456789') {
    const res = { headers: {}, set(key, value) { this.headers[key] = value; return this; },
      redirect(status, url) { this.status = status; this.url = url; return this; } };
    await handler({ params: { sessionId: id } }, res);
    assert.equal(res.status, 302);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.equal(res.headers['Referrer-Policy'], 'no-referrer');
    return res;
  }
  return { calls, run };
}

test('within 72 hours: route redirects to a NEW checkout with current prices, quantities, prefilled email and proof', async () => {
  const session = expired(), original = structuredClone(session);
  const f = fixture({ session });
  const res = await f.run();
  assert.match(res.url, /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_fresh/);
  assert.equal(f.calls.create.length, 1);
  const { params, requestId } = f.calls.create[0];
  assert.match(requestId, /^[a-f0-9-]{36}$/);
  assert.equal(params.metadata.checkout_request_id, requestId);
  assert.equal(params.metadata.utm_source, 'newsletter');
  assert.deepEqual(params.line_items, [{ price: 'current_multi_once', quantity: 2 }]);
  assert.equal(params.customer_email, 'buyer@example.com');
  assert.deepEqual(params.consent_collection, { promotions: 'auto' });
  assert.deepEqual(params.after_expiration, { recovery: { enabled: false } });
  assert.equal(params.expires_at, now / 1000 + 7200);
  assert.match(params.success_url, /session_id=\{CHECKOUT_SESSION_ID\}&proof=f{64}$/);
  assert.equal(params.cancel_url, RECOVERY_SHOP_URL);
  assert.doesNotMatch(JSON.stringify(params), /old_price|old_sale_coupon|old_request|old-price-link/);
  assert.deepEqual(f.calls.lines[0].params.expand, ['data.price.product']);
  assert.deepEqual(session, original, 'original checkout must never be modified');
});

test('at or after 72 hours: redirects to shop without listing items or creating checkout', async () => {
  for (const age of [72 * 3600, 72 * 3600 + 1, 90 * 3600]) {
    const f = fixture({ session: expired({ expires_at: now / 1000 - age }) });
    assert.equal((await f.run()).url, RECOVERY_SHOP_URL);
    assert.equal(f.calls.create.length, 0);
    assert.equal(f.calls.lines.length, 0);
    assert.equal(f.calls.prices, 0);
  }
  const f = fixture({ session: expired({ expires_at: now / 1000 - 72 * 3600 + 1 }) });
  assert.notEqual((await f.run()).url, RECOVERY_SHOP_URL);
});

test('manually expired session with future scheduled expiry recovers immediately at current prices', async () => {
  const session = expired({ expires_at: now / 1000 + 7200 });
  const original = structuredClone(session);
  const f = fixture({ session });
  assert.notEqual((await f.run()).url, RECOVERY_SHOP_URL);
  assert.equal(f.calls.create.length, 1);
  const { params } = f.calls.create[0];
  assert.deepEqual(params.line_items, [{ price: 'current_multi_once', quantity: 2 }]);
  assert.equal(params.expires_at, now / 1000 + 7200);
  assert.equal(params.consent_collection.promotions, 'auto');
  assert.equal(params.after_expiration.recovery.enabled, false);
  assert.deepEqual(session, original);
});

test('already paid, open, completed, setup, missing expiration, foreign and wrong-mode sessions redirect to shop', async () => {
  for (const patch of [
    { payment_status: 'paid' }, { payment_status: 'no_payment_required' }, { status: 'complete' },
    { status: 'open', expires_at: now / 1000 + 7200 },
    { payment_status: 'paid', expires_at: now / 1000 + 7200 },
    { mode: 'setup' }, { expires_at: undefined },
    { metadata: {} }, { livemode: true },
  ]) {
    const f = fixture({ session: expired(patch) });
    assert.equal((await f.run()).url, RECOVERY_SHOP_URL);
    assert.equal(f.calls.create.length, 0);
    assert.equal(f.calls.lines.length, 0);
  }
  const f = fixture({ session: expired(), production: true });
  assert.equal((await f.run()).url, RECOVERY_SHOP_URL);
});

test('invalid IDs redirect without Stripe calls; missing Stripe sessions also redirect', async () => {
  for (const id of ['invalid-id', '../private', 'cs_test_x', 'https://evil.example', 'cs_test_bad?email=private', 'x'.repeat(1000)]) {
    const f = fixture();
    assert.equal((await f.run(id)).url, RECOVERY_SHOP_URL);
    assert.equal(f.calls.retrieve.length, 0);
    assert.equal(f.calls.create.length, 0);
    assert.throws(() => recoveryLink(id));
  }
  const f = fixture({ retrieveError: Object.assign(new Error('not found'), { name: 'StripeInvalidRequestError' }) });
  assert.equal((await f.run()).url, RECOVERY_SHOP_URL);
  assert.equal(f.calls.create.length, 0);
});

test('all provider, catalog and create failures fall back to shop and never log personal data', async () => {
  for (const failing of ['retrieveError', 'listError', 'priceError', 'createError']) {
    const f = fixture({ [failing]: new Error('buyer@example.com cs_test_private private-key old-price-link') });
    assert.equal((await f.run()).url, RECOVERY_SHOP_URL);
    assert.doesNotMatch(JSON.stringify(f.calls.logs), /buyer@|private-key|cs_test_private|old-price-link/);
  }
  const f = fixture({ lines: [line('discontinued')] });
  assert.equal((await f.run()).url, RECOVERY_SHOP_URL);
  assert.equal(f.calls.create.length, 0);
});

test('redirects are restricted to actual HTTPS Stripe Checkout, not customer-controlled URLs', async () => {
  for (const createdURL of [null, '', 'http://checkout.stripe.com/c/pay/x', 'https://evil.example/',
    'https://checkout.stripe.com.evil.example/']) {
    const f = fixture({ createdURL });
    assert.equal((await f.run()).url, RECOVERY_SHOP_URL);
  }
});

test('recovery preserves mixed subscription mode with free shipping and no shipping coupon', () => {
  const session = expired({ mode: 'subscription', customer_details: null, customer_email: 'fallback@example.com' });
  const result = buildRecoveredCheckout(session, [line('multi', 1, 'sub'), line('sport', 1)], prices, options);
  assert.equal(result.mode, 'subscription');
  assert.equal(result.customer_email, 'fallback@example.com');
  assert.deepEqual(result.line_items, [
    { price: 'current_multi_sub', quantity: 1 }, { price: 'current_sport_once', quantity: 1 },
  ]);
  assert.equal(result.discounts, undefined);
  assert.equal(result.allow_promotion_codes, true);
  assert.equal(result.metadata.doco_checkout, 'true');
  assert.throws(() => buildRecoveredCheckout(session, [line()], prices, options), /subscription mode/);
});

test('recovery strips legacy shipping lines and keeps every order shipping free', () => {
  const result = buildRecoveredCheckout(expired(), [line('multi', 1), line('_shipping', 12)], prices, options);
  assert.deepEqual(result.line_items, [
    { price: 'current_multi_once', quantity: 1 },
  ]);
  const sample = buildRecoveredCheckout(expired(), [line('sample', 1), line('_shipping')], prices, options);
  assert.deepEqual(sample.line_items, [{ price: 'current_sample_once', quantity: 1 }]);
});

test('current bundle prices and exact Mix & Match selections survive recovery', () => {
  const mix = { multi: 0, sport: 1, calm: 1, sleep: 2 };
  const old = buildCheckout([{ sku: 'stack', mode: 'once', qty: 2, mix }], prices, options);
  const result = buildRecoveredCheckout(expired({ metadata: old.metadata }), [line('stack', 2)], prices, options);
  assert.deepEqual(result.line_items, [{ price: 'current_stack_once', quantity: 2 }]);
  assert.deepEqual(JSON.parse(result.metadata.mix4_0), JSON.parse(old.metadata.mix4_0));
  assert.equal(result.metadata.checkout_request_id, 'fresh_request');
  assert.throws(() => buildRecoveredCheckout(expired({ metadata: old.metadata }), [line('stack', 1)], prices, options), /do not match/);
  assert.throws(() => buildRecoveredCheckout(expired(), [line('stack')], prices, options), /Missing Mix/);
  const mix2Old = buildCheckout([{ sku: 'mix2', mode: 'sub', qty: 1, mix: { multi: 1, sport: 1 } }], prices, options);
  const mix2Res = buildRecoveredCheckout(expired({ mode: 'subscription', metadata: mix2Old.metadata }), [line('mix2', 1, 'sub')], prices, options);
  assert.deepEqual(mix2Res.line_items, [{ price: 'current_mix2_sub', quantity: 1 }]);
  assert.deepEqual(JSON.parse(mix2Res.metadata.mix2_0), JSON.parse(mix2Old.metadata.mix2_0));
});

function campaignSession(time = now) {
  const metadata = buildOfferCheckout([{ offer: 'mix5', quantity: 1, formulas: { sleep: 3, multi: 2 } }], {
    ...options, promoOptions: { now: Date.parse('2026-11-28T12:00:00Z') },
  }).metadata;
  return expired({ metadata, expires_at: time / 1000 - 3600 });
}
test('after Black Friday ends, recover physical SKU quantities at regular prices; no old sale or free gift price survives', () => {
  const result = buildRecoveredCheckout(campaignSession(), [line('unused-old-offer')], prices, options);
  assert.deepEqual(result.line_items, [
    { price: 'current_multi_once', quantity: 2 },
    { price: 'current_sample_once', quantity: 1 },
    { price: 'current_sleep_once', quantity: 3 },
  ]);
  assert.equal(result.metadata.promo, undefined);
  assert.equal(result.metadata.offer_mix5, undefined);
  assert.equal(result.line_items.reduce((sum, item) =>
    sum + prices.find(p => p.id === item.price).unit_amount * item.quantity, 0), CATALOG.sleep.once * 5 + CATALOG.sample.once);
  assert.equal(result.discounts, undefined);
});

test('during an active sale, same offer selections use CURRENT offer definitions with no preview bypass', () => {
  const time = Date.parse('2026-11-29T12:00:00Z');
  const result = buildRecoveredCheckout(campaignSession(time), [], prices, { ...options, now: time });
  assert.equal(result.line_items[0].price_data.unit_amount, BF26_OFFERS.mix5.cents);
  assert.equal(result.line_items[0].price, undefined);
  assert.equal(result.metadata.promo, 'bf26');
  assert.deepEqual(JSON.parse(result.metadata.offer_mix5)[0].formulas, { sleep: 3, sport: 0, calm: 0, multi: 2 });
  assert.deepEqual(result.after_expiration.recovery, { enabled: false });
  const bad = campaignSession();
  bad.metadata.preview = 'bf26';
  assert.equal(buildRecoveredCheckout(bad, [], prices, options).metadata.promo, undefined);
});

test('old promotions and removed products cannot revive unsupported checkout terms', async () => {
  const legacy = fixture({ session: expired({ metadata: { doco_checkout: 'true', promo: 'bf26' } }) });
  assert.equal((await legacy.run()).url, RECOVERY_SHOP_URL);
  assert.equal(legacy.calls.create.length, 0);
  const removedDuo = fixture({ session: expired({ mode: 'subscription', metadata: {
    doco_checkout: 'true',
  } }), lines: [line('duo-domore', 1, 'sub')] });
  assert.equal((await removedDuo.run()).url, RECOVERY_SHOP_URL);
  assert.equal(removedDuo.calls.create.length, 0);
});
