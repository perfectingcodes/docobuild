import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { stripe } from '../server/stripe.mjs';

// Creates paid sandbox orders only. Never run against production.
assert.equal(process.env.RUN_SANDBOX_PAYMENTS, 'yes', 'Explicit sandbox payment opt-in required');
assert.notEqual(process.env.NODE_ENV, 'production');
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const readiness = await (await fetch(base + '/api/commerce')).json();
assert.equal(readiness.testMode, true);
assert.equal(readiness.enabled, true);
const dir = 'generated-artifacts/bf-pixel-funnel';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const results = [];
const created = [];
const cases = [
  { offer: 'mix5', formulas: { sleep: 2, sport: 1, calm: 1, multi: 1 }, ids: ['sleep', 'sport', 'calm', 'multi', 'sample'], value: 79.99, total: 7999 },
  { offer: 'buy2get1', formulas: { sport: 1, calm: 2 }, ids: ['sport', 'calm'], value: 59.98, total: 5998 },
  { offer: 'single20', formulas: { multi: 1 }, ids: ['multi'], value: 23.99, total: 2998 }
];
let page;
async function find(selector) {
  let found;
  await expect.poll(async () => {
    for (const frame of page.frames()) {
      const target = frame.locator(selector).first();
      if (await target.count() && await target.isVisible()) { found = target; return true; }
    }
    return false;
  }, { timeout: 40000, message: 'Stripe field: ' + selector }).toBe(true);
  return found;
}
try {
  for (const test of cases) {
    const events = [], errors = [];
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    // Capture calls at the fbq boundary. Do not send sandbox analytics to the live Meta dataset.
    await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
    await context.exposeFunction('capturePixel', event => events.push(event));
    await context.addInitScript(() => {
      window.fbq = (...args) => window.capturePixel(args);
      localStorage.setItem('doco_popup', '1');
    });
    page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/black-friday?preview=bf26&utm_source=pixel-funnel-test');
    const button = page.locator(`[data-add-offer="${test.offer}"]`);
    await expect(button).toBeDisabled();
    const pixelEvents = name => events.filter(event => event[0] === 'track' && event[1] === name);
    await button.locator('..').tap({ position: { x: 12, y: 12 } });
    assert.equal(pixelEvents('AddToCart').length, 0);
    for (const [formula, quantity] of Object.entries(test.formulas)) {
      for (let i = 0; i < quantity; i++) {
        await page.locator(`[data-picker="${test.offer}"] [data-formula="${formula}"] [data-step="1"]`).tap();
      }
    }
    await button.tap();
    await expect.poll(() => pixelEvents('AddToCart').length).toBe(1);
    const add = pixelEvents('AddToCart')[0][2];
    assert.equal(add.value, test.value);
    assert.equal(add.currency, 'USD');
    assert.deepEqual(add.content_ids, test.ids);
    assert.equal(pixelEvents('InitiateCheckout').length, 0);
    let recordCheckout;
    const responsePromise = new Promise(resolve => { recordCheckout = resolve; });
    await page.route('**/api/create-checkout-session', async route => {
      // Read the genuine response before navigation can discard its body.
      const response = await route.fetch();
      const data = await response.json();
      recordCheckout({ status: response.status(), data });
      await route.fulfill({ response });
    });
    await page.locator('#bfCheckout').tap();
    const response = await responsePromise;
    assert.equal(response.status, 200);
    const checkout = response.data;
    const id = checkout.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
    assert.ok(id, 'Refuse non-sandbox session');
    created.push(id);
    await expect.poll(() => pixelEvents('InitiateCheckout').length).toBe(1);
    const initiate = pixelEvents('InitiateCheckout')[0][2];
    assert.equal(initiate.value, test.total / 100);
    assert.equal(initiate.currency, 'USD');
    assert.deepEqual([...initiate.content_ids].sort(), [...test.ids].sort());
    const session = await stripe.checkout.sessions.retrieve(id);
    assert.equal(session.livemode, false);
    assert.equal(session.amount_total, test.total);
    assert.equal(session.metadata.offer, test.offer);
    assert.equal(new URL(session.success_url).origin, base);
    assert.equal(pixelEvents('Purchase').length, 0);
    await page.waitForURL('https://checkout.stripe.com/**', { timeout: 30000 });
    await (await find('#linkAuthentication-emailInput, #email, input[name="email"]')).fill('joyce@docostrips.com');
    await (await find('#shippingAddress-nameInput, #shippingName')).fill('DOCO Pixel Sandbox Test');
    for (const frame of page.frames()) {
      const manual = frame.getByText('Enter address manually', { exact: true });
      if (await manual.count() && await manual.isVisible()) await manual.click();
    }
    await (await find('#shippingAddress-addressLine1Input, #shippingAddressLine1')).fill('123 Test Street');
    await (await find('#shippingAddress-localityInput, #shippingLocality')).fill('New York');
    await (await find('#shippingAddress-administrativeAreaInput, #shippingAdministrativeArea')).selectOption('NY');
    await (await find('#shippingAddress-postalCodeInput, #shippingPostalCode')).fill('10001');
    await (await find('#shippingAddress-phoneInput, #phoneNumber')).fill('2015550123');
    for (const frame of page.frames()) {
      const card = frame.getByText('Card', { exact: true }).first();
      if (await card.count() && await card.isVisible()) { await card.click(); break; }
    }
    await (await find('input[name="number"], #cardNumber, input[autocomplete="cc-number"]')).fill('4242424242424242');
    await (await find('input[name="expiry"], #cardExpiry, input[autocomplete="cc-exp"]')).fill(`12${String(new Date().getFullYear() + 3).slice(-2)}`);
    await (await find('input[name="cvc"], #cardCvc, input[autocomplete="cc-csc"]')).fill('123');
    for (const frame of page.frames()) {
      for (const selector of ['#payment-linkOptInInput', '#enableStripePass', '[name="linkOptIn"]']) {
        const optIn = frame.locator(selector);
        if (await optIn.count() && await optIn.isVisible()) await optIn.uncheck();
      }
      const shipping = frame.locator('#billingAddress-syncAddressInput');
      if (await shipping.count() && await shipping.isVisible()) await shipping.check();
    }
    assert.equal((await stripe.checkout.sessions.retrieve(id)).livemode, false);
    await (await find('button[type="submit"]:has-text("Pay")')).click();
    await page.waitForURL(url => url.origin === base && ['/thanks', '/thanks.html'].includes(url.pathname), { timeout: 90000 });
    await expect(page.locator('.thanks .eyebrow')).toHaveText('Test payment confirmed', { timeout: 30000 });
    const paid = await stripe.checkout.sessions.retrieve(id);
    assert.equal(paid.payment_status, 'paid');
    const statusResponse = await page.request.get(base + '/api/checkout-status?' + new URL(page.url()).searchParams.toString());
    assert.equal(statusResponse.status(), 200);
    const status = await statusResponse.json();
    assert.equal(status.paid, true);
    assert.equal(status.amount_total, test.total);
    await expect.poll(() => pixelEvents('Purchase').length).toBe(1);
    const purchase = pixelEvents('Purchase')[0];
    assert.equal(purchase[2].value, paid.amount_total / 100);
    assert.equal(purchase[2].currency, 'USD');
    assert.deepEqual([...purchase[2].content_ids].sort(), [...test.ids].sort());
    assert.equal(purchase[3].eventID, id);
    assert.equal(await page.evaluate(id => sessionStorage.getItem('doco_meta_purchase_' + id), id), '1');
    for (let refresh = 0; refresh < 2; refresh++) {
      await page.reload();
      await expect(page.locator('.thanks .eyebrow')).toHaveText('Test payment confirmed', { timeout: 30000 });
      assert.equal(pixelEvents('Purchase').length, 1);
    }
    assert.equal(pixelEvents('AddToCart').length, 1);
    assert.equal(pixelEvents('InitiateCheckout').length, 1);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: `${dir}/${test.offer}-confirmed-390.jpg` });
    results.push({ offer: test.offer, sessionId: id, paymentStatus: paid.payment_status,
      amountPaid: paid.amount_total / 100, add: pixelEvents('AddToCart')[0],
      initiate: pixelEvents('InitiateCheckout')[0], purchase,
      purchaseCountAfterTwoRefreshes: pixelEvents('Purchase').length,
      statusVerifiedByRealAPI: true, metaDelivery: 'fbq calls captured; not sent to Meta' });
    await writeFile(`${dir}/results.json`, JSON.stringify(results, null, 2));
    console.log('PASS ' + test.offer + ': paid sandbox; AddToCart, InitiateCheckout and one Purchase including two refreshes');
    await context.close();
  }
} catch (error) {
  if (page) {
    await page.screenshot({ path: `${dir}/blocker.jpg` }).catch(() => {});
    const controls = [];
    for (const frame of page.frames()) controls.push(await frame.locator('input,select,button').evaluateAll(nodes =>
      nodes.map(node => ({ tag: node.tagName, id: node.id, type: node.type, invalid: node.getAttribute('aria-invalid'),
        label: node.getAttribute('aria-label'), text: node.tagName === 'BUTTON' ? node.textContent.slice(0, 90) : '' }))).catch(() => []));
    await writeFile(`${dir}/blocker.json`, JSON.stringify({ error: error.stack, controls }, null, 2));
  }
  throw error;
} finally {
  for (const id of created) {
    const session = await stripe.checkout.sessions.retrieve(id);
    if (!session.livemode && session.status === 'open') await stripe.checkout.sessions.expire(id);
  }
  await writeFile(`${dir}/results.json`, JSON.stringify(results, null, 2));
  await browser.close();
}
