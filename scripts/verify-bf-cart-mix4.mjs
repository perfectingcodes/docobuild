import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { stripe } from '../server/stripe.mjs';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const dir = 'generated-artifacts/bf-cart-mix4';
await mkdir(dir, { recursive: true });
const readiness = await (await fetch(base + '/api/commerce')).json();
assert.equal(readiness.testMode, true, 'Sandbox only');
assert.equal(readiness.enabled, true);
const report = process.argv.includes('--resume') ? JSON.parse(await readFile(`${dir}/results.json`, 'utf8')) : { checkouts: [], checks: [], screenshots: [] };
delete report.error;
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const created = [];
const errors = [];
async function newPage(width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 },
    isMobile: width === 390, hasTouch: width === 390, reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  return page;
}
async function shot(page, name) {
  const path = `${dir}/${name}.jpg`;
  await page.screenshot({ path });
  report.screenshots.push(path);
}
async function shippingEvidence(id) {
  const lines = await stripe.checkout.sessions.listLineItems(id);
  return { shipping: lines.data.filter(line => line.description === 'US shipping').reduce((sum, line) => sum + line.amount_total, 0) / 100,
    lineItems: lines.data.map(line => ({ description: line.description, quantity: line.quantity, total: line.amount_total / 100 })) };
}
async function offer(page, key, boxes) {
  const picker = page.locator(`[data-picker="${key}"]`);
  for (let i = 0; i < boxes; i++) await picker.locator('[data-formula="sleep"] [data-step="1"]').click();
  await page.locator(`[data-add-offer="${key}"]`).click();
}
async function checkout(page, selector, expected, kind) {
  const requestPromise = page.waitForRequest(r => r.url().endsWith('/api/create-checkout-session') && r.method() === 'POST');
  const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/create-checkout-session') && r.request().method() === 'POST');
  await page.locator(selector).click();
  const [request, response] = await Promise.all([requestPromise, responsePromise]);
  assert.equal(response.status(), 200);
  const result = await response.json();
  const id = result.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
  assert.ok(id, 'Must return a real sandbox Stripe Checkout URL');
  created.push(id);
  const session = await stripe.checkout.sessions.retrieve(id);
  assert.equal(session.livemode, false);
  assert.equal(session.mode, 'payment');
  assert.equal(session.subscription, null);
  assert.equal(session.amount_total, expected);
  await page.waitForURL('https://checkout.stripe.com/**', { timeout: 30000 });
  await page.locator('body').waitFor();
  const evidence = { kind, id, mode: session.mode, total: session.amount_total / 100,
    ...await shippingEvidence(id),
    metadata: session.metadata, submitText: session.custom_text?.submit?.message,
    payload: request.postDataJSON(), reachedHostedStripe: true };
  report.checkouts.push(evidence);
  return evidence;
}
try {
  // Actual UI adds and real Stripe Checkout sessions for each individual sale offer.
  for (const [key, boxes, total] of [['mix5', 5, 7999], ['buy2get1', 3, 5998], ['single20', 1, 2998]]) {
    const previous = report.checkouts.find(item => item.kind === key);
    if (previous) {
      Object.assign(previous, await shippingEvidence(previous.id));
      assert.equal(previous.total, total / 100);
      assert.equal(previous.shipping, key === 'single20' ? 5.99 : 0);
      continue;
    }
    const page = await newPage();
    await page.goto(base + '/black-friday?preview=bf26');
    await expect(page.locator('[data-add-offer="mix5"]')).toHaveText('Add offer to bag');
    await expect(page.locator('#cartBtn')).toBeVisible();
    await offer(page, key, boxes);
    await expect(page.locator('#cartCount')).toHaveText('1');
    await page.locator('#cartBtn').click();
    await expect(page.locator('#bfBag')).toBeFocused();
    await expect(page.locator('#bfBag')).toHaveClass(/is-highlighted/);
    await expect(page.locator('#bag')).not.toHaveClass(/open/);
    const evidence = await checkout(page, '#bfCheckout', total, key);
    assert.deepEqual(evidence.payload.offers, [{ offer: key, quantity: 1, formulas: { sleep: boxes, sport: 0, calm: 0, multi: 0 } }]);
    assert.equal(evidence.payload.items, undefined);
    assert.equal(evidence.shipping, key === 'single20' ? 5.99 : 0);
    await page.context().close();
  }
  // Both bags, accurate badge updates, quantity changes, removing deals, mobile touch.
  for (const width of [1440, 390]) {
    const page = await newPage(width);
    await page.goto(base + '/product?sku=multi');
    await expect(page.locator('#pdp [data-mode="sub"]')).toBeVisible();
    await page.locator('#pdp [data-mode="sub"]').click();
    await expect(page.locator('#pdp [data-price]')).toContainText('25.49');
    await page.locator('#pdp [data-mode="once"]').click();
    await page.locator('#pdp [data-add="multi"]').click();
    await page.goto(base + '/black-friday?preview=bf26');
    await expect(page.locator('#cartBtn')).toBeVisible();
    await offer(page, 'mix5', 5);
    await offer(page, 'buy2get1', 3);
    await offer(page, 'single20', 1);
    await expect(page.locator('#cartCount')).toHaveText('3');
    await expect(page.locator('#bfRegularBagNotice')).toContainText('1 regular item');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await shot(page, `bf-header-${width}`);
    await page.locator('#cartBtn').click();
    await expect(page.locator('#bfBag')).toBeFocused();
    await expect.poll(() => page.locator('#bfBag').evaluate(el =>
      Math.abs(el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop)))).toBeLessThan(10);
    await shot(page, `bf-selected-deals-${width}`);
    await page.locator('[data-regular-bag-open]').click();
    await expect(page.locator('#bag')).toHaveClass(/open/);
    await expect(page.locator('#bagItems')).toContainText('Multivitamin');
    await expect(page.locator('#bag')).not.toHaveCSS('color', 'rgb(246, 244, 240)');
    await expect(page.locator('#bfSeparateBagNotice')).toContainText('3 Black Friday deals');
    await shot(page, `regular-bag-${width}`);
    await page.locator('[data-bf-bag-open]').click();
    await expect(page.locator('#bag')).not.toHaveClass(/open/);
    await page.locator('.bf-bag__row').first().getByRole('button', { name: /^Add / }).click();
    await expect(page.locator('#cartCount')).toHaveText('4');
    await page.locator('.bf-bag__row').first().getByRole('button', { name: /^Reduce / }).click();
    await expect(page.locator('#cartCount')).toHaveText('3');
    while (await page.locator('.bf-bag__remove').count()) await page.locator('.bf-bag__remove').first().click();
    await expect(page.locator('#cartCount')).toHaveText('1'); // The regular item remains.
    await page.locator('#cartBtn').click();
    await expect(page.locator('#bag')).toHaveClass(/open/);
    await expect(page.locator('#bfSeparateBagNotice')).toBeHidden();
    report.checks.push(`Both bags, quantity changes/removal and other-product subscriptions passed at ${width}px`);
    await page.context().close();
  }
  // One-time product even with legacy sub query; selected mix reaches actual Stripe.
  for (const width of [1440, 390]) {
    const page = await newPage(width);
    await page.goto(base + '/product?sku=mix-match-4&mode=sub');
    await page.locator('[data-mix-total]').waitFor();
    assert.equal(await page.locator('#pdp [data-mode="sub"]').count(), 0);
    assert.equal(await page.locator('#pdp .pdp__renewal').count(), 0);
    await expect(page.locator('#pdp')).toHaveAttribute('data-mode', 'once');
    await page.getByRole('button', { name: 'Add Sleep', exact: true }).click({ clickCount: 2 });
    await page.getByRole('button', { name: 'Add Sports Energy', exact: true }).click({ clickCount: 2 });
    await page.locator('[data-mix-total]').scrollIntoViewIfNeeded();
    await shot(page, `mix4-one-time-${width}`);
    await page.locator('#pdp [data-add="stack"]').click();
    await page.locator('#cartBtn').click();
    await expect(page.locator('#bagItems')).toContainText('One-time · $79.99');
    await expect(page.locator('#bagItems')).toContainText('2x Sleep, 2x Sports Energy');
    if (width === 1440) {
      const evidence = await checkout(page, '#checkoutBtn', 7999, 'mix4-once');
      assert.deepEqual(JSON.parse(evidence.metadata.mix4_0), { mode: 'once', qty: 1, mix: { sleep: 2, sport: 2 } });
      assert.match(evidence.submitText, /2x Sleep, 2x Sports Energy/);
    }
    report.checks.push(`Mix & Match 4 one-time UI, legacy query and cart mix passed at ${width}px`);
    await page.context().close();
  }
  const page = await newPage();
  // A stale saved subscription is removed without losing regular subscriptions or valid one-time packs.
  await page.goto(base + '/shop');
  await expect(page.locator('.pcard__sub').filter({ hasText: 'One-time purchase' }).first()).toBeVisible();
  const stackCard = page.locator('.pcard').filter({ has: page.locator('h3 a', { hasText: 'Mix & Match 4' }) });
  await expect(stackCard.locator('.pcard__sub')).toHaveText('One-time purchase');
  await expect(stackCard.locator('.pcard__add')).toHaveText('Choose boxes');
  await page.evaluate(() => localStorage.setItem('doco_cart', JSON.stringify([
    { sku: 'stack', mode: 'sub', qty: 1, mix: { sleep: 4 } },
    { sku: 'multi', mode: 'sub', qty: 1 },
    { sku: 'stack', mode: 'once', qty: 1, mix: { calm: 4 } }
  ])));
  await page.reload();
  await expect(page.locator('#cartCount')).toHaveText('2');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('doco_cart')));
  assert.equal(stored.length, 2);
  assert.ok(stored.every(item => item.sku !== 'stack' || item.mode === 'once'));
  assert.ok(stored.some(item => item.sku === 'multi' && item.mode === 'sub'));
  report.checks.push('Shop quick-add links require mix selection; stale saved bundle subscriptions removed while other items/subscriptions remain');
  const rejected = await page.request.post(base + '/api/create-checkout-session', {
    headers: { Origin: base }, data: { items: [{ sku: 'stack', mode: 'sub', qty: 1, mix: { sleep: 4 } }] }
  });
  assert.equal(rejected.status(), 400);
  report.checks.push('Forged Mix & Match 4 subscription rejected with HTTP 400 before Stripe creation');
  await page.locator('[data-quiz-open]:visible').first().click();
  for (let step = 0; step < 2; step++) {
    const options = page.locator('#qStep [data-opt]');
    for (let i = 0, n = await options.count(); i < n; i++) await options.nth(i).click();
    await page.locator('#qNext').click();
  }
  await page.locator('#qStep [data-opt="2"]').click();
  await expect(page.locator('#qCount')).toHaveText('4 / 5');
  await page.locator('#qStep [data-opt="3"]').click();
  await expect(page.locator('#qCount')).toHaveText('5 / 5');
  await page.locator('#qStep [data-opt="2"]').click();
  await expect(page.locator('#qStep .result')).toHaveAttribute('data-sku', 'stack');
  assert.equal(await page.locator('#qStep [data-mode="sub"]').count(), 0);
  await expect(page.locator('#qStep')).not.toContainText('71.99');
  report.checks.push('Actual Mix & Match 4 quiz result has no subscription option');
  assert.deepEqual(errors, []);
  report.checks.push('No browser JavaScript errors');
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.error = error.stack;
  report.browserErrors = errors;
  for (const context of browser.contexts()) for (const page of context.pages()) {
    await page.screenshot({ path: `${dir}/failure.jpg` }).catch(() => {});
  }
  throw error;
} finally {
  for (const id of created) {
    const session = await stripe.checkout.sessions.retrieve(id);
    if (session.status === 'open') await stripe.checkout.sessions.expire(id);
  }
  report.cleanup = 'Only script-created unpaid sandbox sessions expired; no payments submitted';
  await writeFile(`${dir}/results.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
