import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { addKlaviyoHead } from '../scripts/build-klaviyo.mjs';

function browser({ fetchImpl, klaviyo } = {}) {
  const listeners = {}, requests = [], warnings = [];
  const window = { ...(klaviyo ? { klaviyo } : {}) };
  const context = { window, URL, Promise, setTimeout, location: { origin: 'https://preview.example' },
    console: { warn: (...args) => warnings.push(args) },
    document: { addEventListener: (type, listener) => { listeners[type] = listener; } },
    fetch: fetchImpl || (async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ listId: 'TEST_LIST', revision: '2026-10-15' }) };
    })
  };
  vm.runInNewContext(readFileSync('js/klaviyo-tracking.js', 'utf8'), context);
  return { window, listeners, requests, warnings, api: window.docoKlaviyo,
    queue: () => window._klOnsite.map(call => JSON.parse(JSON.stringify(call.slice(0, -1)))) };
}
test('all built HTML gets one global head loader with official site ID, before async provider JS', () => {
  const html = '<html><head><title>DOCO</title></head><body>unchanged</body></html>';
  const built = addKlaviyoHead(html);
  assert.match(built, /<head>\s*<script data-doco-klaviyo src="\/js\/klaviyo-tracking.js"><\/script>\s*<script async src="https:\/\/static.klaviyo.com\/onsite\/js\/klaviyo.js\?company_id=WpNWgs"><\/script>/);
  assert.equal(addKlaviyoHead(built), built);
  assert.equal(built.replace(/<script[^>]*><\/script>\s*/g, '').replace('<head>\n', '<head>'), html);
});
test('official early object queues identify, Viewed Product and trackViewedItem before provider loads', () => {
  const b = browser();
  b.api.identify({ email: 'buyer@example.com', first_name: 'Test' });
  const item = b.api.item('multi', { name: 'Multivitamin', kind: 'formula', pouch: 'assets/pouch-multi.webp' }, 1, 29.99);
  b.api.viewed(item);
  const queued = b.queue();
  assert.equal(queued[0][0], 'identify');
  assert.equal(queued[1][1], 'Viewed Product');
  assert.deepEqual(queued[1][2], {
    ProductName: 'Multivitamin', ProductID: 'multi', SKU: 'multi', Categories: ['Wellness Strips'],
    ImageURL: 'https://preview.example/assets/pouch-multi.webp', URL: 'https://preview.example/product?sku=multi',
    Price: 29.99, ItemPrice: 29.99, Quantity: 1, RowTotal: 29.99
  });
  assert.equal(queued[2][0], 'trackViewedItem');
  assert.equal(queued[2][1].ProductID, 'multi');
  assert.equal(queued[2][1].$id, 'multi');
});
test('Added to Cart contains full cart and added quantity; Started Checkout uses actual Stripe URL and total', async () => {
  const b = browser({ klaviyo: { track: () => Promise.resolve(true) } });
  const queued = [];
  b.window.klaviyo.track = (...args) => { queued.push(args); return Promise.resolve(); };
  const items = [b.api.item('stack', { name: 'Mix & Match 4', kind: 'bundle', pouch: 'assets/pouch-stack.webp' },
    1, 79.99, { Mix: { sleep: 2, multi: 1, calm: 1, sport: 0 }, IsSubscription: false })];
  b.api.added(items[0], items);
  await b.api.started(items, 'https://checkout.stripe.com/c/pay/test', 79.99, 'cart-id');
  const added = queued[0][1], started = queued[1][1];
  assert.equal(queued[0][0], 'Added to Cart');
  assert.equal(added.$value, 79.99);
  assert.equal(added.AddedItemSKU, 'stack');
  assert.equal(added.AddedItemQuantity, 1);
  assert.deepEqual(added.Items, items);
  assert.equal(queued[1][0], 'Started Checkout');
  assert.match(started.$event_id, /^cart-id:\d+$/);
  assert.equal(started.CheckoutURL, 'https://checkout.stripe.com/c/pay/test');
  assert.equal(started.$value, 79.99);
});
test('tracking rejection or missing provider never prevents checkout', async () => {
  for (const klaviyo of [{ track: () => Promise.reject(new Error('blocked')) }, { track: () => { throw new Error('blocked'); } }]) {
    const b = browser({ klaviyo });
    await assert.doesNotReject(b.api.started([], 'https://checkout.stripe.com/c/pay/test', 0, 'id'));
    assert.ok(b.warnings.length);
  }
  await browser().api.started([], 'https://checkout.stripe.com/c/pay/test', 0, 'id');
});
function formFixture(newsletter) {
  const form = {
    querySelector: selector => selector === 'input[type="email"]' ? input : null,
    matches: selector => newsletter && selector.includes('.signup__form')
  };
  const input = { value: ' Buyer@Example.com ', form, matches: selector => selector === 'input[type="email"]' };
  return { form, input };
}
test('newsletter identifies and sends email-only SUBSCRIBED consent to client API with configured list', async () => {
  const b = browser(), { form } = formFixture(true);
  b.listeners.submit({ target: form });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(b.queue()[0][0], 'identify');
  assert.equal(b.queue()[0][1].email, 'buyer@example.com');
  assert.equal(b.requests[1].url, 'https://a.klaviyo.com/client/subscriptions?company_id=WpNWgs');
  const body = JSON.parse(b.requests[1].options.body);
  assert.deepEqual(body.data.attributes.profile.data.attributes.subscriptions, { email: { marketing: { consent: 'SUBSCRIBED' } } });
  assert.equal(body.data.relationships.list.data.id, 'TEST_LIST');
  assert.equal(b.requests[1].options.headers.revision, '2026-10-15');
  assert.doesNotMatch(JSON.stringify(b.requests), /sms|Authorization|PRIVATE_KEY/);
});
test('non-newsletter emails identify without granting marketing consent; missing list fails gracefully', async () => {
  const b = browser(), { input, form } = formFixture(false);
  b.listeners.change({ target: input });
  b.listeners.submit({ target: form });
  assert.equal(b.queue().length, 2);
  assert.equal(b.requests.length, 0);
  const missing = browser({ fetchImpl: async () => ({ ok: true, json: async () => ({ listId: null }) }) });
  missing.listeners.submit({ target: formFixture(true).form });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(missing.warnings.length, 1);
});
