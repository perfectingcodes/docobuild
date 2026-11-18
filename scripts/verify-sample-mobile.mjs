import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { pool, stripe } from '../server/stripe.mjs';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const email = `footer-test-${randomUUID()}@example.invalid`;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || '/repl/tools/bin/chromium', headless: true, args: ['--no-sandbox'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    localStorage.setItem('doco_popup', 'test');
    window.metaCalls = [];
    Object.defineProperty(window, 'fbq', { configurable: true, get() { return this.__pixel; }, set(fn) {
      fn.callMethod = function () {
        const args = Array.from(arguments);
        window.metaCalls.push(args);
        window.captureMeta(args);
      }; this.__pixel = fn;
    } });
  });
  // Do not send synthetic advertising conversions to Meta.
  await context.route('https://connect.facebook.net/**', r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await context.route('https://www.facebook.com/**', r => r.abort());
  const observed = [];
  await context.exposeFunction('captureMeta', args => observed.push(args));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}/product?sku=sample`);
  await expect(page.locator('.launch-notice')).toHaveText('Free US shipping on Sample Packs · $5.99 on other orders under $44.99');
  await expect(page.locator('.sample-price')).toHaveText('$11.99 · free shipping');
  await expect(page.locator('.sample-inventory')).toHaveText('1 strip of each: Multivitamin, Sports Energy, Calm + Stress, Sleep');
  for (const selector of ['.pdp__info h1', '.sample-price', '.sample-inventory', '.pdp__buy [data-add]']) {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height < 660, `${selector} above fold even on short phones`);
  }
  await expect(page.locator('.sample-trust li')).toHaveText([
    'Ships in 1 business day from Fort Myers, FL',
    'Questions? Call or text 401-217-9740',
    'Not for you? Email us within 30 days for a refund.',
  ]);
  assert.equal(await page.locator('.sample-facts').getAttribute('open'), null);
  await expect(page.locator('.sample-facts .facts')).toHaveCount(4);
  await expect(page.locator('.sample-facts .facts').first()).not.toBeVisible();
  await page.locator('.sample-facts summary').click();
  await expect(page.locator('.sample-facts .facts').first()).toBeVisible();
  await expect(page.locator('.footer__legal')).toContainText('Food and Drug Administration');
  const body = await page.locator('body').innerText();
  assert.ok(!/4 STRIPS PER BOX|Bundles are shopping options, not directions to use products together/i.test(body));
  await expect(page.locator('.pdp__sticky--sample')).toHaveClass(/is-on/);
  await page.locator('.pdp__sticky--sample [data-add]').tap();
  await expect(page.locator('#cartCount')).toHaveText('1');
  assert.ok(await page.evaluate(() => metaCalls.some(c => c[1] === 'ViewContent' && c[2].content_ids[0] === 'sample' && c[2].value === 11.99)));
  assert.ok(await page.evaluate(() => metaCalls.some(c => c[1] === 'AddToCart' && c[2].content_ids[0] === 'sample' && c[2].value === 11.99)));
  await page.locator('#cartBtn').tap();
  let checkout;
  await page.route('**/api/create-checkout-session', async route => {
    const response = await route.fetch();
    checkout = await response.json();
    await route.fulfill({ response });
  });
  await page.locator('#checkoutBtn').tap();
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//);
  assert.ok(observed.some(c => c[1] === 'InitiateCheckout' && c[2].value === 11.99 && c[2].num_items === 1));
  const id = checkout.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
  assert.ok(id, 'UI checkout must be a sandbox session');
  const session = await stripe.checkout.sessions.retrieve(id);
  assert.equal(session.amount_total, 1199);
  await stripe.checkout.sessions.expire(id);
  console.log('PASS 390px fold, exact copy, facts accordion, sticky add, Meta product/cart events and UI sandbox checkout');

  for (const route of ['/', '/shop', '/product?sku=multi', '/creators', '/thanks']) {
    await page.goto(base + route);
    await expect(page.getByLabel('Get 10% off your first box')).toHaveCount(1);
    assert.ok(!/launching soon|launch updates/i.test(await page.locator('body').innerText()));
    if (route.includes('multi')) {
      await expect(page.locator('#pdp')).not.toHaveClass(/pdp--sample/);
      await expect(page.locator('.pdp__info [data-mode="sub"]')).toHaveCount(1);
      await expect(page.locator('.pdp__info')).toContainText('$29.99');
    }
  }
  await page.getByLabel('Get 10% off your first box').fill(email);
  await page.locator('.signup__form button').click();
  await expect(page.locator('.signup__status')).toContainText('Thank you');
  const rows = (await pool.query('SELECT source,code FROM public.email_signups WHERE email=$1', [email])).rows;
  assert.deepEqual(rows, [{ source: 'footer', code: null }]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  // Exercise the unchanged success-page purchase handler against a synthetic
  // paid status response; never charge a card or send an actual Meta event.
  await page.route('**/api/checkout-status?**', r => r.fulfill({ json: {
    paid: true, sessionId: 'cs_test_mobile_regression', amount_total: 1199,
    currency: 'usd', content_ids: ['sample'], reference: 'testonly',
  } }));
  await page.goto(`${base}/thanks?session_id=cs_test_mobile_regression&proof=testonly`);
  await page.waitForFunction(() => metaCalls.some(c => c[1] === 'Purchase'));
  const purchase = await page.evaluate(() => metaCalls.find(c => c[1] === 'Purchase'));
  assert.equal(purchase[2].value, 11.99);
  assert.equal(purchase[3].eventID, 'cs_test_mobile_regression');
  await page.reload();
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => metaCalls.filter(c => c[1] === 'Purchase').length), 0);
  assert.deepEqual(errors, []);
  console.log('PASS sitewide signup labels, real database capture without code, non-sample product controls, Purchase handler and refresh deduplication');
} finally {
  await pool.query('DELETE FROM public.email_signups WHERE email=$1 AND source=$2', [email, 'footer']);
  await browser.close();
  await pool.end();
}
