// Preview-only browser contract checks. External Klaviyo, newsletter writes and
// the payment handoff are intercepted: no profiles, emails or orders are created.
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const base = process.env.TEST_BASE_URL || `https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser = await chromium.launch({ headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || '/repl/tools/bin/chromium',
  args: ['--no-sandbox'] });
const directory = 'generated-artifacts/klaviyo';
await mkdir(directory, { recursive: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
  const subscriptions = [], handoffs = [], errors = [];
  await context.route('https://*.klaviyo.com/**', async route => {
    if (route.request().url().includes('/client/subscriptions')) {
      subscriptions.push(route.request().postDataJSON());
      await route.fulfill({ status: 202, headers: {
        'access-control-allow-origin': '*', 'access-control-allow-headers': '*'
      } });
    } else await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
  });
  await context.route('**/api/klaviyo/config', route => route.fulfill({
    json: { listId: 'TEST_LIST', revision: '2026-10-15' }
  }));
  await context.route('**/api/newsletter', route => route.fulfill({
    json: { ok: true, message: 'Thank you! You’re on the list.' }
  }));
  await context.route('**/api/create-checkout-session', route => {
    const payload = route.request().postDataJSON(); handoffs.push(payload);
    return route.fulfill({ json: { url: 'https://checkout.stripe.com/c/pay/klaviyo-preview-contract',
      total: payload.offers || payload.items.some(i => i.sku === 'stack') ? 79.99 : 35.98 } });
  });
  await context.route('https://checkout.stripe.com/**', route => route.fulfill({
    contentType: 'text/html', body: '<h1>Intercepted preview checkout</h1>'
  }));
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  async function queue() {
    return page.evaluate(() => window._klOnsite.map(c => JSON.parse(JSON.stringify(c.slice(0, -1)))));
  }
  async function waitEvent(name) {
    await expect.poll(async () => (await queue()).filter(c => c[0] === 'track' && c[1] === name).length).toBeGreaterThan(0);
    return (await queue()).find(c => c[0] === 'track' && c[1] === name)[2];
  }
  // Save the pre-navigation queue, without modifying application navigation.
  await page.addInitScript(() => {
    addEventListener('beforeunload', () => {
      sessionStorage.setItem('klaviyo_test_queue', JSON.stringify(
        (window._klOnsite || []).map(c => c.slice(0, -1))));
    });
  });
  await page.goto(base + '/product?sku=multi', { waitUntil: 'domcontentloaded' });
  const viewed = await waitEvent('Viewed Product');
  assert.equal(viewed.SKU, 'multi');
  assert.ok((await queue()).some(c => c[0] === 'trackViewedItem'));
  const form = page.locator('.signup__form').first();
  await form.locator('input[type=email]').fill('preview@example.com');
  await form.locator('button[type=submit]').click();
  await expect(form.locator('.signup__status')).toHaveText('Thank you! You’re on the list.');
  await expect.poll(() => subscriptions.length).toBe(1);
  assert.deepEqual(subscriptions[0].data.attributes.profile.data.attributes.subscriptions,
    { email: { marketing: { consent: 'SUBSCRIBED' } } });
  await page.locator('#pdp [data-add="multi"]').first().click();
  const added = await waitEvent('Added to Cart');
  assert.equal(added.AddedItemSKU, 'multi'); assert.equal(added.$value, 29.99);
  await page.locator('#cartBtn').click();
  await page.screenshot({ path: `${directory}/desktop-bag.jpg` });
  // Capture queued event before page navigation into another origin.
  const checkoutQueue = [];
  await page.exposeFunction('recordKlaviyoCheckout', properties => checkoutQueue.push(properties));
  await page.evaluate(() => {
    const original = window.docoKlaviyo.started;
    window.docoKlaviyo.started = function (...args) {
      const promise = original.apply(this, args);
      const call = window._klOnsite.find(c => c[0] === 'track' && c[1] === 'Started Checkout');
      window.recordKlaviyoCheckout(call[2]);
      return promise;
    };
  });
  await page.locator('#checkoutBtn').click();
  await page.waitForURL('https://checkout.stripe.com/**');
  assert.equal(checkoutQueue[0].$value, 35.98);
  assert.match(checkoutQueue[0].CheckoutURL, /^https:\/\/checkout\.stripe\.com/);
  assert.equal(handoffs[0].items[0].sku, 'multi');
  assert.equal(handoffs[0].items[0].mode, 'once');
  console.log('PASS product view/recently viewed, identify, newsletter consent/success, regular Add and checkout handoff');

  await page.goto(base + '/product?sku=mix-match-4', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-mix-total]')).toBeVisible();
  for (let n = 0; n < 4; n++) await page.locator('[data-mix-sku="sleep"][data-mix-step="1"]').click();
  await page.locator('#pdp [data-add="stack"]').first().click();
  const mixAdded = await waitEvent('Added to Cart');
  assert.equal(mixAdded.AddedItemSKU, 'stack');
  assert.equal(mixAdded.Items.find(i => i.SKU === 'stack').Mix.sleep, 4);
  assert.equal(mixAdded.Items.find(i => i.SKU === 'stack').IsSubscription, false);
  console.log('PASS Mix & Match tracking includes the four-box mix and one-time status');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/black-friday?preview=bf26', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-picker="mix5"]')).toBeVisible();
  for (let n = 0; n < 5; n++) await page.locator('[data-picker="mix5"] [data-formula="sleep"] [data-step="1"]').click();
  await page.locator('[data-add-offer="mix5"]').click();
  const bfAdded = await waitEvent('Added to Cart');
  assert.equal(bfAdded.$value, 79.99);
  assert.equal(bfAdded.Items[0].Formulas.sleep, 5);
  await page.screenshot({ path: `${directory}/mobile-black-friday-bag.jpg` });
  let bfStarted;
  await page.exposeFunction('recordBfCheckout', props => { bfStarted = props; });
  await page.evaluate(() => {
    const original = window.docoKlaviyo.started;
    window.docoKlaviyo.started = function (...args) {
      const promise = original.apply(this, args);
      window.recordBfCheckout(window._klOnsite.find(c => c[0] === 'track' && c[1] === 'Started Checkout')[2]);
      return promise;
    };
  });
  await page.locator('#bfCheckout').click();
  await page.waitForURL('https://checkout.stripe.com/**');
  assert.equal(bfStarted.$value, 79.99);
  assert.equal(bfStarted.Items[0].Formulas.sleep, 5);
  assert.deepEqual(handoffs[1].offers[0].formulas, { sleep: 5, sport: 0, calm: 0, multi: 0 });
  assert.deepEqual(errors, []);
  console.log('PASS mobile Black Friday Add/Checkout with five-box mix; no JavaScript errors; no real provider writes');
} finally { await browser.close(); }
