import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMix, mixKey, mixSummary } from '../js/mix4.mjs';
import { normalizeCart, CATALOG, purchaseModes, cartTotals } from '../server/catalog.mjs';
import { buildCheckout } from '../server/checkout.mjs';
import { mix4PackingDetails, mix4Metadata, ensureMix4Label } from '../server/mix4.mjs';
import { cleanRedirect } from '../server/clean-urls.mjs';
import { sessionToOrder } from '../server/analytics-aggregate.mjs';
import { orderVars, ownerOrderVars } from '../server/studio-lib.mjs';
import { mix4Page } from '../scripts/build-mix4-pages.mjs';

const mix = { sleep: 2, sport: 2 };
const line = (selection = mix, mode = 'once', qty = 1) => ({ sku: 'stack', mode, qty, mix: selection });
const prices = Object.entries(CATALOG).flatMap(([sku, product]) =>
  purchaseModes(product).map(mode => ({ sku, mode, id: `${sku}-${mode}`, unit_amount: product[mode] })))
  .concat(['once', 'sub'].map(mode => ({ sku: '_shipping', mode, id: `shipping-${mode}`, unit_amount: 599 })));
const urls = { successUrl: 'https://example.com/thanks', cancelUrl: 'https://example.com/shop', requestId: 'test-mix4' };

test('Mix & Match 4 accepts repeats and canonicalizes equivalent mixes', () => {
  assert.deepEqual(normalizeMix({ sleep: 4 }), { sleep: 4 });
  assert.deepEqual(normalizeMix({ sport: 2, sleep: 2, multi: 0 }), mix);
  assert.equal(mixKey(mix), mixKey({ sport: 2, sleep: 2 }));
  assert.equal(mixSummary(mix), '2x Sleep, 2x Sports Energy');
});
test('Mix & Match 4 rejects missing, wrong totals, negatives, fractions and unknown formulas', () => {
  for (const value of [null, [], {}, { sleep: 3 }, { sleep: 5 }, { sleep: -1, sport: 5 },
    { sleep: 2.5, sport: 1.5 }, { sleep: '4' }, { energy: 4 }, { sleep: 4, fake: 0 },
    JSON.parse('{"__proto__":4}')]) assert.throws(() => normalizeMix(value));
  assert.throws(() => normalizeCart([{ sku: 'stack', mode: 'once', qty: 1 }]), /Choose exactly/);
});
test('same mixes merge, different mixes stay separate and cannot inject prices', () => {
  const cart = normalizeCart([line(), { ...line({ sport: 2, sleep: 2 }), price: 1 }, line({ calm: 4 })]);
  assert.equal(cart.length, 2);
  assert.equal(cart.find(item => item.mix.sleep).qty, 2);
  assert.equal(cartTotals(cart).first, 31455);
  assert.equal(cartTotals(cart).firstShipping, 0);
  assert.throws(() => normalizeCart([line(mix, 'once', 20), line()]), /Maximum/);
});
test('Mix & Match 3 validates 3-box picks, builds checkout and outputs packing metadata', () => {
  const mix3 = { sleep: 2, multi: 1 };
  assert.deepEqual(normalizeMix(mix3, 3), mix3);
  assert.throws(() => normalizeMix({ sleep: 2 }, 3), /Choose exactly 3/);
  assert.throws(() => normalizeMix({ sleep: 4 }, 3), /Invalid Mix & Match 3/);
  const cart = normalizeCart([{ sku: 'mix3', mode: 'once', qty: 1, mix: mix3 }]);
  assert.equal(cartTotals(cart).first, 8485);
  const params = buildCheckout(cart, prices, urls);
  assert.deepEqual(params.line_items, [{ price: 'mix3-once', quantity: 1 }]);
  assert.equal(params.metadata.mix3_count, '1');
  assert.match(params.custom_text.submit.message, /Mix & Match 3 — per pack: 2x Sleep, 1x Multivitamin/);
  assert.throws(() => normalizeCart([{ sku: 'mix3', mode: 'sub', qty: 1, mix: mix3 }]), /Invalid item/);
});
test('regular mix checkout retains approved prices, US free shipping and fulfillment metadata', () => {
  for (const mode of ['once']) {
    const params = buildCheckout([line(mix, mode)], prices, urls);
    assert.deepEqual(params.line_items, [{ price: `stack-${mode}`, quantity: 1 }]);
    assert.equal(params.line_items[0].price_data, undefined);
    assert.equal(cartTotals([line(mix, mode)]).firstShipping, 0);
    assert.match(params.custom_text.submit.message, /2x Sleep, 2x Sports Energy/);
    assert.deepEqual(JSON.parse(params.metadata.mix4_0), { mode, qty: 1, mix });
    assert.equal(params.metadata.promo, undefined);
    assert.equal(params.mode, 'payment');
    assert.equal(params.subscription_data, undefined);
  }
});
test('multiple pack mixes survive metadata and customer and owner email variables', () => {
  const metadata = mix4Metadata([line(mix, 'once', 2), line({ calm: 4 }, 'sub')]);
  const session = { id: 'cs_test_mix4', metadata, mode: 'subscription', amount_total: 23197,
    line_items: { data: [{ description: 'Mix & Match 4', quantity: 2, amount_total: 15998 }] } };
  const packing = mix4PackingDetails(session);
  assert.match(packing, /2 × Mix & Match 4 — per pack: 2x Sleep, 2x Sports Energy \(8 boxes total\)/);
  assert.match(packing, /1 × Mix & Match 4 \(monthly\) — per pack: 4x Calm \+ Stress/);
  const order = sessionToOrder(session);
  assert.ok(orderVars(order).items.includes(packing));
  assert.ok(ownerOrderVars(session, order).items.includes(packing));
  assert.equal(mix4PackingDetails({ metadata: { ...metadata, promo: 'bf26' } }), '');
  assert.equal(mix4PackingDetails({ metadata: {} }), '');
});
test('Mix & Match 4 subscriptions are rejected, including forged and mixed-cart requests', () => {
  assert.deepEqual(purchaseModes(CATALOG.stack), ['once']);
  assert.throws(() => normalizeCart([line(mix, 'sub')]), /Invalid item/);
  assert.throws(() => buildCheckout([line(mix, 'sub')], prices, urls), /Invalid item/);
  assert.throws(() => buildCheckout([line(mix, 'sub'), { sku: 'multi', mode: 'sub', qty: 1 }], prices, urls), /Invalid item/);
});
test('other subscriptions still work and never recur the one-time four-box pack', () => {
  const monthlyFormula = buildCheckout([line(mix, 'once'), { sku: 'multi', mode: 'sub', qty: 1 }], prices, urls);
  assert.equal(monthlyFormula.mode, 'subscription');
  assert.equal(monthlyFormula.metadata.mix4_count, '1');
  assert.equal(monthlyFormula.subscription_data.metadata.mix4_count, undefined);
});
test('old regular bundle links redirect to the picker without losing attribution and Black Friday redirects to /shop', () => {
  assert.equal(cleanRedirect('/product?sku=stack&utm_source=ad'), '/product?sku=mix-match-4&utm_source=ad');
  assert.equal(cleanRedirect('/product.html?sku=stack'), '/product?sku=mix-match-4');
  assert.equal(cleanRedirect('/variety-pack'), '/product?sku=mix-match-4');
  assert.equal(cleanRedirect('/product?sku=mix-match-4'), null);
  assert.equal(cleanRedirect('/mix-match-3'), '/product?sku=mix-match-3');
  assert.equal(cleanRedirect('/product?sku=mix3&utm_source=meta'), '/product?sku=mix-match-3&utm_source=meta');
  assert.equal(cleanRedirect('/product?sku=mix-match-3'), null);
  assert.equal(cleanRedirect('/black-friday?preview=bf26'), '/shop');
  assert.equal(cleanRedirect('/black-friday.html'), '/shop');
});
test('regular rendered HTML and schema use the new name and canonical links', () => {
  const result = mix4Page('<a href="/product?sku=stack">The Variety Pack</a><script type="application/ld+json">{"name":"DOCO The Variety Pack Strips"}</script>');
  assert.match(result, /Mix &amp; Match 4<\/a>/);
  assert.equal(JSON.parse(result.match(/<script[^>]*>(.*?)<\/script>/)[1]).name, 'DOCO Mix & Match 4 Strips');
  assert.ok(!result.includes('sku=stack'));
});
test('Stripe label update reuses only the approved regular product, never creates prices', async () => {
  const calls = [];
  const stripe = { prices: { retrieve: async id => { calls.push(id); return { product: 'prod_test_mix4_label' }; } },
    products: { retrieve: async () => ({ name: 'The Variety Pack', metadata: { doco_sku: 'stack' } }),
      update: async (id, values) => { calls.push([id, values]); } } };
  await ensureMix4Label(stripe, [line()], prices);
  assert.deepEqual(calls, ['stack-once', ['prod_test_mix4_label', { name: 'Mix & Match 4' }]]);
  calls.length = 0;
  await ensureMix4Label(stripe, [{ sku: 'sleep', mode: 'once', qty: 1 }], prices);
  assert.equal(calls.length, 0);
});
