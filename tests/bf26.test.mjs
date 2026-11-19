import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { bf26State, BF26_START, BF26_END, bf26Checkout, bf26Choice, bf26PackingLine, checkoutAttribution } from '../server/bf26.mjs';
import { buildCheckout } from '../server/checkout.mjs';
import { CATALOG, purchaseModes } from '../server/catalog.mjs';

const pack = (qty = 1, mode = 'once') => [{ sku: 'stack', qty, mode }];
const prices = Object.entries(CATALOG).flatMap(([sku, p]) =>
  purchaseModes(p).map(mode => ({ sku, mode, id: `${sku}-${mode}`, unit_amount: p[mode] })));
const urls = { successUrl: 'https://example.com/thanks', cancelUrl: 'https://example.com/shop', requestId: 'request' };
const promo = { now: BF26_START, production: true };

test('BF26 switches exactly at New York midnight and after Nov 30 23:59:59', () => {
  assert.equal(bf26State({ now: BF26_START - 1 }).active, false);
  assert.equal(bf26State({ now: BF26_START }).active, true);
  assert.equal(bf26State({ now: BF26_END - 1 }).active, true);
  assert.equal(bf26State({ now: BF26_END }).active, false);
  assert.equal(bf26State({ now: BF26_END }).phase, 'after');
  assert.equal(bf26State({ now: BF26_START - 1 }).phase, 'before');
});

test('preview enables sandbox only; a public query cannot bypass the live window', () => {
  for (const now of [BF26_START - 1, BF26_END]) {
    assert.equal(bf26State({ now, preview: 'bf26' }).active, true);
    assert.equal(bf26State({ now, preview: 'bf26', production: true }).active, false);
    assert.equal(bf26State({ now, preview: 'anything' }).active, false);
  }
});

test('uses unchanged existing Variety Pack price, no shipping price, required choice, maximum 3', () => {
  for (const qty of [1, 2, 3]) {
    const result = buildCheckout(pack(qty), prices, { ...urls, promoOptions: promo });
    assert.deepEqual(result.line_items, [{ price: 'stack-once', quantity: qty }]);
    assert.equal(CATALOG.stack.once, 7999);
    assert.equal(result.custom_fields.length, 1);
    assert.equal(result.custom_fields[0].optional, false);
    assert.equal(result.custom_fields[0].label.custom, 'Choose your FREE 5th box');
    assert.deepEqual(result.custom_fields[0].dropdown.options.map(o => o.label),
      ['Sleep', 'Sports Energy', 'Calm + Stress', 'Multivitamin']);
    assert.equal(result.metadata.promo, 'bf26');
    assert.equal(result.metadata.bonus, 'sample_pack');
    assert.equal(result.metadata.promo_qty, String(qty));
  }
  assert.throws(() => bf26Checkout(pack(4), promo), /limited to 3/);
});

test('no dropdown or bonus on ordinary dates, other products or monthly purchases', () => {
  for (const [items, options] of [
    [pack(), { now: BF26_START - 1 }], [pack(), { now: BF26_END }],
    [pack(1, 'sub'), promo], [[{ sku: 'duo-relax', mode: 'once', qty: 1 }], promo],
  ]) {
    const result = buildCheckout(items, prices, { ...urls, promoOptions: options });
    assert.equal(result.custom_fields, undefined);
    assert.equal(result.metadata.promo, undefined);
  }
});

test('validates the paid Stripe dropdown, and gives unambiguous per-pack packing counts', () => {
  const session = { metadata: { promo: 'bf26', promo_qty: '3' },
    custom_fields: [{ key: 'free_box', dropdown: { value: 'calm' } }] };
  assert.equal(bf26Choice(session), 'calm');
  assert.match(bf26PackingLine(session), /^BF26: \+ 1 free Calm \+ Stress \+ 1 Sample Pack/);
  assert.match(bf26PackingLine(session), /3 free Calm \+ Stress boxes \+ 3 Sample Packs total/);
  assert.throws(() => bf26Choice({ metadata: session.metadata }), /missing/);
  assert.equal(bf26PackingLine({ metadata: {} }), '');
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
