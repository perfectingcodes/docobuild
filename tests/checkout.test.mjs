import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCart, cartTotals, shippingForSubtotal, CATALOG, purchaseModes } from '../server/catalog.mjs';
import { buildCheckout } from '../server/checkout.mjs';

const prices = Object.entries(CATALOG).flatMap(([sku, p]) =>
  purchaseModes(p).map(mode => ({ sku, mode, id: `${sku}-${mode}`, unit_amount: p[mode] })))
  .concat(['once', 'sub'].map(mode => ({ sku: '_shipping', mode, id: `shipping-${mode}`, unit_amount: 599 })));
const urls = { successUrl: 'https://example.com/thanks', cancelUrl: 'https://example.com/shop', requestId: 'test' };
test('rejects empty, malformed, inherited SKU, invalid modes, fractional and oversized quantities', () => {
  for (const bad of [null, [], [{ sku: 'constructor', mode: 'once', qty: 1 }],
    [{ sku: 'multi', mode: 'free', qty: 1 }], [{ sku: 'multi', mode: 'once', qty: 0 }],
    [{ sku: 'multi', mode: 'once', qty: 1.5 }], [{ sku: 'multi', mode: 'once', qty: 21 }]]) {
    assert.throws(() => normalizeCart(bad));
  }
});
test('combines duplicate lines and ignores browser pricing', () => {
  assert.deepEqual(normalizeCart([
    { sku: 'multi', mode: 'once', qty: 1, price_id: 'fake', unit_amount: 1 },
    { sku: 'multi', mode: 'once', qty: 2 },
  ]), [{ sku: 'multi', mode: 'once', qty: 3 }]);
});
test('shipping is free on every order regardless of subtotal or mode', () => {
  assert.equal(shippingForSubtotal(0), 0);
  assert.equal(shippingForSubtotal(1199), 0);
  assert.equal(shippingForSubtotal(3495), 0);
  assert.equal(shippingForSubtotal(4499), 0);
  assert.equal(cartTotals([{ sku: 'multi', mode: 'once', qty: 1 }]).firstShipping, 0);
  const mix2 = { sku: 'mix2', mode: 'once', qty: 1, mix: { multi: 1, sport: 1 } };
  assert.equal(cartTotals([mix2]).firstShipping, 0);
  assert.equal(buildCheckout([mix2], prices, urls).line_items.length, 1);
  assert.equal(cartTotals([{ ...mix2, mode: 'sub' }]).monthlyShipping, 0);
  assert.equal(cartTotals([{ sku: 'multi', mode: 'once', qty: 2 }]).firstShipping, 0);
});
test('one-time checkout collects US address, uses approved Stripe Price IDs and adds no shipping fee', () => {
  const p = buildCheckout([{ sku: 'multi', mode: 'once', qty: 1 }], prices, urls);
  assert.equal(p.mode, 'payment');
  assert.deepEqual(p.line_items, [{ price: 'multi-once', quantity: 1 }]);
  assert.deepEqual(p.shipping_address_collection.allowed_countries, ['US']);
  assert.equal(p.discounts, undefined);
  assert.equal(p.allow_promotion_codes, true);
});
test('every product supports its approved purchase modes', () => {
  for (const sku of Object.keys(CATALOG)) for (const mode of purchaseModes(CATALOG[sku])) {
    const p = buildCheckout([{
      sku, mode, qty: 1,
      ...(sku === 'mix2' ? { mix: { multi: 1, sport: 1 } } : {}),
      ...(sku === 'mix3' ? { mix: { multi: 1, sport: 1, calm: 1 } } : {}),
      ...(sku === 'stack' ? { mix: { multi: 1, sport: 1, calm: 1, sleep: 1 } } : {}),
    }], prices, urls);
    assert.equal(p.line_items[0].price, `${sku}-${mode}`);
    assert.equal(p.line_items.length, 1);
    assert.equal(p.mode, mode === 'sub' ? 'subscription' : 'payment');
  }
});
test('Sample Pack is $11.99, one-time only, with free shipping', () => {
  const cart = [{ sku: 'sample', mode: 'once', qty: 1 }];
  assert.deepEqual(purchaseModes(CATALOG.sample), ['once']);
  assert.equal(CATALOG.sample.once, 1199);
  assert.deepEqual(cartTotals(cart), { first: 1199, monthly: 0, firstShipping: 0, monthlyShipping: 0 });
  assert.throws(() => normalizeCart([{ sku: 'sample', mode: 'sub', qty: 1 }]), /Invalid item/);
  const checkout = buildCheckout(cart, prices, urls);
  assert.equal(checkout.mode, 'payment');
  assert.deepEqual(checkout.line_items, [{ price: 'sample-once', quantity: 1 }]);
});
test('Sample Packs and mixed carts have free shipping on initial and monthly shipments', () => {
  const sample = { sku: 'sample', mode: 'once', qty: 4 };
  assert.equal(cartTotals([sample]).firstShipping, 0);
  for (const other of [
    { sku: 'multi', mode: 'once', qty: 1 },
    { sku: 'mix2', mode: 'once', qty: 1, mix: { multi: 1, sport: 1 } },
    { sku: 'multi', mode: 'once', qty: 2 },
    { sku: 'multi', mode: 'sub', qty: 1 },
    { sku: 'multi', mode: 'sub', qty: 2 },
  ]) {
    const before = cartTotals([other]), after = cartTotals([sample, other]);
    assert.equal(after.firstShipping, 0);
    assert.equal(after.monthlyShipping, 0);
    assert.equal(after.first, before.first + 4796);
    const checkout = buildCheckout([sample, other], prices, urls);
    assert.equal(checkout.discounts, undefined);
    assert.equal(checkout.allow_promotion_codes, true);
  }
});
test('subscriptions have no recurring shipping line item', () => {
  const p = buildCheckout([{ sku: 'multi', mode: 'sub', qty: 1 }], prices, urls);
  assert.equal(p.mode, 'subscription');
  assert.deepEqual(p.line_items, [{ price: 'multi-sub', quantity: 1 }]);
  assert.equal(p.discounts, undefined);
  assert.equal(p.allow_promotion_codes, true);
});
test('mixed cart has free shipping and keeps promotion codes enabled without shipping coupon', () => {
  const p = buildCheckout([{ sku: 'multi', mode: 'sub', qty: 1 }, { sku: 'sport', mode: 'once', qty: 1 }], prices, urls);
  assert.equal(p.mode, 'subscription');
  assert.deepEqual(p.line_items, [{ price: 'multi-sub', quantity: 1 }, { price: 'sport-once', quantity: 1 }]);
  assert.equal(p.discounts, undefined);
  assert.equal(p.allow_promotion_codes, true);
});
test('qualifying subscription shipments have no shipping charge', () => {
  const p = buildCheckout([{ sku: 'multi', mode: 'sub', qty: 2 }], prices, urls);
  assert.equal(p.line_items.length, 1);
  assert.equal(p.discounts, undefined);
});
test('missing price prevents checkout, never falls back to browser amounts', () => {
  assert.throws(() => buildCheckout([{ sku: 'multi', mode: 'once', qty: 1 }], [], urls), /not configured/);
});
