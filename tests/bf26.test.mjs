import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { bf26State, BF26_START, BF26_END, BF26_REVEAL, bf26Choice, bf26PackingLine, checkoutAttribution } from '../server/bf26.mjs';
import { BF26_OFFERS, buildOfferCheckout, validateOfferCheckout, normalizeOffers, offerPackingDetails } from '../server/bf26-checkout.mjs';
import { buildCheckout } from '../server/checkout.mjs';
import { CATALOG, purchaseModes } from '../server/catalog.mjs';

const pack = (qty = 1, mode = 'once') => [{ sku: 'stack', qty, mode, mix: { multi: 1, sport: 1, calm: 1, sleep: 1 } }];
const prices = Object.entries(CATALOG).flatMap(([sku, p]) =>
  purchaseModes(p).map(mode => ({ sku, mode, id: `${sku}-${mode}`, unit_amount: p[mode] })));
const urls = { successUrl: 'https://example.com/thanks', cancelUrl: 'https://example.com/shop', requestId: 'request' };
const promo = { now: BF26_START, production: true };
const selection = (offer, formulas, quantity = 1) => ({ offer, formulas, quantity });

test('BF26 switches exactly at New York midnight and after Nov 30 23:59:59', () => {
  assert.equal(bf26State({ now: BF26_START - 1 }).active, false);
  assert.equal(bf26State({ now: BF26_START }).active, true);
  assert.equal(bf26State({ now: BF26_END - 1 }).active, true);
  assert.equal(bf26State({ now: BF26_END }).active, false);
  assert.equal(bf26State({ now: BF26_END }).phase, 'after');
  assert.equal(bf26State({ now: BF26_START - 1 }).phase, 'reveal');
  assert.equal(bf26State({ now: BF26_REVEAL - 1 }).phase, 'pre');
  assert.equal(bf26State({ now: BF26_REVEAL }).phase, 'reveal');
});

test('preview enables sandbox only; a public query cannot bypass the live window', () => {
  for (const now of [BF26_START - 1, BF26_END]) {
    assert.equal(bf26State({ now, preview: 'bf26' }).active, true);
    assert.equal(bf26State({ now, preview: 'bf26', production: true }).active, false);
    assert.equal(bf26State({ now, preview: 'anything' }).active, false);
    assert.equal(bf26State({ now, preview: 'bf26-pre' }).phase, 'pre');
    assert.equal(bf26State({ now, preview: 'bf26-reveal' }).phase, 'reveal');
    assert.equal(bf26State({ now, preview: 'bf26-pre', production: true }).preview, false);
  }
});

test('all three offers use fixed server-owned prices, packing manifests and correct shipping', () => {
  for (const [offer, formulas, subtotal, shipping, samples] of [
    ['mix5', { sleep: 2, sport: 1, calm: 1, multi: 1 }, 7999, 0, 1],
    ['buy2get1', { sleep: 1, sport: 2 }, 5998, 0, 0],
    ['single20', { multi: 1 }, 2399, 0, 0],
  ]) {
    const input = [{ ...selection(offer, formulas), unit_amount: 1, price: 'untrusted' }];
    const result = buildOfferCheckout(input, { ...urls, promoOptions: promo });
    assert.equal(result.mode, 'payment');
    assert.equal(result.custom_fields, undefined);
    assert.equal(result.allow_promotion_codes, undefined, 'Do not stack unapproved discounts onto sale prices');
    assert.equal(result.line_items[0].price_data.unit_amount, subtotal);
    assert.equal(result.line_items.reduce((n, line) => n + line.price_data.unit_amount * line.quantity, 0), subtotal + shipping);
    assert.equal(result.metadata.promo, 'bf26');
    assert.equal(result.metadata.sample_pack_qty, String(samples));
    assert.match(offerPackingDetails({ metadata: result.metadata }), new RegExp(BF26_OFFERS[offer].name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(offerPackingDetails({ metadata: result.metadata }).includes('FREE Sample Pack'), !!samples);
    for (const value of Object.values(result.metadata)) assert.ok(value.length <= 500);
  }
});

test('regular products and subscriptions never receive sale price_data or the removed dropdown', () => {
  for (const [items, options] of [
    [pack(), { now: BF26_START - 1 }], [pack(), { now: BF26_END }],
    [[{ sku: 'multi', mode: 'sub', qty: 2 }], promo], [[{ sku: 'mix2', mode: 'once', qty: 1, mix: { calm: 1, sleep: 1 } }], promo],
  ]) {
    const result = buildCheckout(items, prices, { ...urls, promoOptions: options });
    assert.equal(result.custom_fields, undefined);
    assert.equal(result.metadata.promo, undefined);
    assert.ok(result.line_items.every(line => line.price && !line.price_data));
  }
});

test('keeps already-paid legacy BF26 orders fulfillable, without reintroducing old checkout options', () => {
  const session = { metadata: { promo: 'bf26', promo_qty: '3' },
    custom_fields: [{ key: 'free_box', dropdown: { value: 'calm' } }] };
  assert.equal(bf26Choice(session), 'calm');
  assert.match(bf26PackingLine(session), /^BF26: \+ 1 free Calm \+ Stress \+ 1 Sample Pack/);
  assert.match(bf26PackingLine(session), /3 free Calm \+ Stress boxes \+ 3 Sample Packs total/);
  assert.throws(() => bf26Choice({ metadata: session.metadata }), /missing/);
  assert.equal(bf26PackingLine({ metadata: {} }), '');
});

test('sale creation rejects pre-sale, reveal and post-sale on server even with forged live preview', () => {
  const input = [selection('single20', { sleep: 1 })];
  for (const now of [BF26_REVEAL - 1, BF26_REVEAL, BF26_START - 1, BF26_END, BF26_END + 1]) {
    assert.throws(() => validateOfferCheckout(input, { now, production: true, preview: 'bf26' }), /closed/);
  }
  for (const preview of ['bf26-pre', 'bf26-reveal']) {
    assert.throws(() => validateOfferCheckout(input, { preview }), /closed/);
  }
  assert.equal(validateOfferCheckout(input, { now: BF26_START - 1, preview: 'bf26' }).state.active, true);
});

test('invalid formulas, incorrect sums, fractional and duplicate excess quantities are rejected', () => {
  for (const input of [
    [], null, [selection('unknown', { sleep: 5 })],
    [selection('mix5', { sleep: 4 })], [selection('mix5', { sleep: 6 })],
    [selection('mix5', { sample: 5 })], [selection('buy2get1', { sport: 3.0, calm: null })],
    [selection('single20', { sport: 0.5, calm: 0.5 })],
    [selection('single20', { sleep: 1, calm: -1, sport: 1 })],
    [selection('single20', { sleep: 1 }, 4)], [selection('single20', { sleep: 1 }, 0)],
    [selection('single20', { sleep: 1 }, 1.5)], [selection('single20', { sleep: 1 }, '1')],
    [selection('single20', { sleep: 1 }, 2), selection('single20', { calm: 1 }, 2)],
    [{ ...selection('mix5', { sleep: 5 }), mode: 'sub' }],
  ]) assert.throws(() => normalizeOffers(input));
});

test('allows three of each offer, aggregates formula counts and applies unchanged $44.99 shipping threshold', () => {
  const offers = [selection('mix5', { sleep: 5 }, 3), selection('buy2get1', { calm: 3 }, 3),
    selection('single20', { sport: 1 }, 3)];
  const p = buildOfferCheckout(offers, { ...urls, promoOptions: promo });
  assert.deepEqual(JSON.parse(p.metadata.formula_quantities), { sleep: 15, sport: 3, calm: 9, multi: 0 });
  assert.equal(p.metadata.sample_pack_qty, '3');
  assert.equal(p.line_items.some(line => line.price_data.product_data.name === 'US shipping'), false);
  for (const quantity of [2, 3]) {
    const p = buildOfferCheckout([selection('single20', { sleep: 1 }, quantity)], { ...urls, promoOptions: promo });
    assert.equal(p.line_items.length, 1, 'Two discounted singles still qualify for normal free shipping');
  }
  const configs = [selection('mix5', { sleep: 5 }), selection('mix5', { sport: 5 }), selection('mix5', { calm: 5 }),
    selection('buy2get1', { sleep: 3 }), selection('buy2get1', { sport: 3 }), selection('buy2get1', { calm: 3 }),
    selection('single20', { sleep: 1 }), selection('single20', { sport: 1 }), selection('single20', { calm: 1 })];
  const manifest = buildOfferCheckout(configs, { ...urls, promoOptions: promo }).metadata;
  for (const value of Object.values(manifest)) assert.ok(value.length <= 500, 'Worst-case manifest fits Stripe metadata');
});

test('only allowlisted bounded UTM attribution goes into Stripe metadata', () => {
  assert.deepEqual(checkoutAttribution({ utm_source: '  instagram ', promo: 'spoof', email: 'private' }), { utm_source: 'instagram' });
  assert.equal(checkoutAttribution({ utm_campaign: 'x'.repeat(300) }).utm_campaign.length, 200);
  assert.deepEqual(checkoutAttribution({ utm_id: 'bf26', utm_source_platform: 'meta' }), { utm_id: 'bf26', utm_source_platform: 'meta' });
  assert.deepEqual(checkoutAttribution('spoof'), {});
});

test('Purchase has real dollars and fires once per session, including refresh, with both storage scopes', () => {
  const source = readFileSync(new URL('../js/meta-pixel.js', import.meta.url), 'utf8');
  const local = new Map(), session = new Map(), calls = [];
  const storage = map => ({ getItem: k => map.get(k), setItem: (k, v) => map.set(k, v) });
  function load() {
    const window = { fbq: (...args) => calls.push(args), localStorage: storage(local), sessionStorage: storage(session) };
    window.window = window;
    vm.runInNewContext(source, { window, fbq: window.fbq, document: {}, localStorage: window.localStorage, sessionStorage: window.sessionStorage });
    return window;
  }
  const paid = { paid: true, sessionId: 'cs_test_bf26_dedup', amount_total: 7999, currency: 'usd', content_ids: ['stack'] };
  let window = load();
  window.docoMetaPurchase(paid); window.docoMetaPurchase(paid);
  window = load(); window.docoMetaPurchase(paid);
  const purchases = calls.filter(c => c[1] === 'Purchase');
  assert.equal(purchases.length, 1);
  assert.equal(purchases[0][2].value, 79.99);
  assert.equal(purchases[0][3].eventID, paid.sessionId);
  assert.equal(session.get('doco_meta_purchase_' + paid.sessionId), '1');
  window.docoMetaPurchase({ ...paid, sessionId: 'cs_test_another', amount_total: 1199 });
  assert.equal(calls.filter(c => c[1] === 'Purchase').length, 2);
});
