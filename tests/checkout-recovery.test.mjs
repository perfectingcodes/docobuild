import test from 'node:test';
import assert from 'node:assert/strict';
import { withCheckoutRecovery } from '../server/checkout-recovery.mjs';
import { buildCheckout } from '../server/checkout.mjs';
import { buildOfferCheckout } from '../server/bf26-checkout.mjs';
import { CATALOG, purchaseModes } from '../server/catalog.mjs';
import { readFileSync } from 'node:fs';

const prices = Object.entries(CATALOG).flatMap(([sku, p]) =>
  purchaseModes(p).map(mode => ({ sku, mode, id: `${sku}-${mode}`, unit_amount: p[mode] })))
  .concat(['once', 'sub'].map(mode => ({ sku: '_shipping', mode, id: `shipping-${mode}`, unit_amount: 599 })));
const now = Date.parse('2026-11-28T12:00:00.789Z');
const options = { successUrl: 'https://example.com/thanks', cancelUrl: 'https://example.com/shop',
  requestId: 'request-fixture', promoOptions: { now }, attribution: { utm_source: 'recovery-test' } };

function check(params) {
  const before = structuredClone(params);
  const result = withCheckoutRecovery(params, now);
  assert.deepEqual(result.consent_collection, { promotions: 'auto' });
  assert.deepEqual(result.after_expiration, { recovery: { enabled: false } });
  assert.equal(result.expires_at, Math.floor(now / 1000) + 7200);
  const { consent_collection, after_expiration, expires_at, ...rest } = result;
  assert.deepEqual(rest, before);
  assert.deepEqual(params, before, 'original checkout parameters must not mutate');
  assert.deepEqual(withCheckoutRecovery(params, now), result, 'request retries must retain identical Stripe parameters');
}
test('all approved regular purchase modes, including bundles, sample and subscriptions, receive recovery without changing existing parameters', () => {
  for (const [sku, product] of Object.entries(CATALOG)) for (const mode of purchaseModes(product)) {
    check(buildCheckout([{ sku, mode, qty: 1,
      ...(sku === 'mix2' ? { mix: { multi: 1, sport: 1 } } : {}),
      ...(sku === 'mix3' ? { mix: { multi: 1, sport: 1, calm: 1 } } : {}),
      ...(sku === 'stack' ? { mix: { multi: 1, sport: 1, calm: 1, sleep: 1 } } : {}) }], prices, options));
  }
  const mixed = buildCheckout([{ sku: 'multi', mode: 'sub', qty: 1 }, { sku: 'sport', mode: 'once', qty: 1 }], prices, options);
  assert.equal(mixed.discounts, undefined);
  assert.equal(mixed.allow_promotion_codes, true);
  check(mixed);
});
test('all three Black Friday checkouts retain exact prices, packing metadata and top-level promotion rules', () => {
  for (const [offer, boxes] of [['mix5', 5], ['buy2get1', 3], ['single20', 1]]) {
    const params = buildOfferCheckout([{ offer, quantity: 1, formulas: { sleep: boxes } }], options);
    check(params);
    assert.equal(withCheckoutRecovery(params, now).allow_promotion_codes, undefined);
  }
});
test('recovery preserves nested consent but removes Stripe recovery promotion settings', () => {
  const params = { mode: 'subscription', consent_collection: { terms_of_service: 'required' },
    after_expiration: { recovery: { enabled: true, allow_promotion_codes: true } } };
  const result = withCheckoutRecovery(params, now);
  assert.equal(result.consent_collection.terms_of_service, 'required');
  assert.deepEqual(result.after_expiration.recovery, { enabled: false });
  assert.equal(params.after_expiration.recovery.enabled, true);
});
test('normal and recovered session creation paths apply recovery; normal retries use persistent request time', () => {
  const source = readFileSync('server/app.mjs', 'utf8');
  assert.equal((source.match(/checkout\.sessions\.create\(/g) || []).length, 2);
  assert.match(source, /const params = withCheckoutRecovery\(isOffer \? buildOfferCheckout/);
  assert.match(source, /new Date\(previous\.created_at\)\.getTime\(\)/);
  assert.match(source, /checkout\.sessions\.create\(params,/);
  assert.match(source, /app\.get\('\/recover\/:sessionId'/);
  assert.match(source, /createCheckoutRecoveryHandler\(\{/);
});
