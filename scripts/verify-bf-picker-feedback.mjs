import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { stripe } from '../server/stripe.mjs';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const dir = 'generated-artifacts/bf-picker-feedback';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const report = { checks: [], events: [], screenshots: [] };
let sessionId;
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
  const page = await context.newPage();
  await page.goto(base + '/black-friday?preview=bf26');
  await expect(page.locator('[data-add-offer="mix5"]')).toHaveText('Pick 5 more');
  await page.evaluate(() => {
    window.testMetaEvents = [];
    const original = window.docoMeta;
    window.docoMeta = (...args) => { window.testMetaEvents.push(args); return original(...args); };
  });
  for (const [key, count, price] of [['mix5', 5, '$79.99'], ['buy2get1', 3, '$59.98'], ['single20', 1, '$23.99']]) {
    const picker = page.locator(`[data-picker="${key}"]`);
    const button = page.locator(`[data-add-offer="${key}"]`);
    const wrap = button.locator('..');
    for (let i = 0; i < count; i++) {
      await expect(button).toBeDisabled();
      await expect(button).toHaveText(`Pick ${count - i} more`);
      await expect(picker.locator('.bf-pick-count')).toHaveText(`${i} of ${count} selected`);
      await wrap.tap({ position: { x: 15, y: 15 } });
      await expect(wrap.locator('.bf-pick-help')).toHaveText(`Choose exactly ${count} ${count === 1 ? 'box' : 'boxes'} to continue`);
      await picker.locator('[data-formula="sleep"] [data-step="1"]').tap();
    }
    await expect(button).toBeEnabled();
    await expect(button).toHaveText(`Add ${count} ${count === 1 ? 'box' : 'boxes'} to bag – ${price}`);
    for (const plus of await picker.locator('[data-step="1"]').all()) await expect(plus).toBeDisabled();
    const dimensions = await picker.locator('button').evaluateAll(nodes => nodes.map(node => {
      const rect = node.getBoundingClientRect(); return [rect.width, rect.height];
    }));
    assert.ok(dimensions.every(([w, h]) => w >= 44 && h >= 44));
    const card = button.locator('xpath=ancestor::article');
    const imageBottom = await card.locator('.bf-offer__image').evaluate(node => node.getBoundingClientRect().bottom);
    const pickerTop = await picker.evaluate(node => node.getBoundingClientRect().top);
    assert.ok(imageBottom <= pickerTop);
    if (key === 'mix5') {
      await picker.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${dir}/picker-390.jpg` });
      report.screenshots.push(`${dir}/picker-390.jpg`);
    }
    await button.tap();
    await expect(page.locator('#bfAddToast')).toContainText(price);
    await expect.poll(() => page.locator('#bfCheckout').evaluate(node => {
      const r = node.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight;
    })).toBe(true);
    await expect(page.locator('#cartCount')).toHaveClass(/bf-badge-pop/);
    if (key === 'mix5') {
      await expect(page.locator('.bf-bag__bonus')).toHaveText('FREE Sample Pack – $0.00');
      await page.screenshot({ path: `${dir}/bag-390.jpg` });
      report.screenshots.push(`${dir}/bag-390.jpg`);
      const commerce = await (await page.request.get(base + '/api/commerce')).json();
      assert.equal(commerce.testMode, true);
      const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/create-checkout-session') && r.request().method() === 'POST');
      await page.locator('#bfCheckout').tap();
      const response = await responsePromise;
      assert.equal(response.status(), 200);
      const result = await response.json();
      sessionId = result.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
      assert.ok(sessionId);
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const lines = await stripe.checkout.sessions.listLineItems(sessionId);
      assert.equal(session.amount_total, 7999);
      assert.equal(session.livemode, false);
      report.stripe = { id: sessionId, total: session.amount_total / 100, metadata: session.metadata,
        payload: response.request().postDataJSON(), lines: lines.data.map(l => ({ description: l.description, total: l.amount_total })) };
      assert.deepEqual(report.stripe.payload.offers, [{ offer: 'mix5', quantity: 1, formulas: { sleep: 5, sport: 0, calm: 0, multi: 0 } }]);
      await page.waitForURL('https://checkout.stripe.com/**');
      report.events.push(...await page.evaluate(() => window.testMetaEvents || []));
      // Return to a fresh bag for the remaining two independent UI checks.
      await page.goto(base + '/black-friday?preview=bf26');
      await expect(page.locator('[data-add-offer="mix5"]')).toHaveText('Pick 5 more');
    }
    report.checks.push(`${key}: remaining labels, disabled-tap help, count, limit, 44px targets, stacked photo, priced add, toast and visible Checkout`);
  }
  for (const [preview, text] of [['bf26-reveal', 'Unlocks Wed 12:00 AM ET'], ['bf26-pre', null]]) {
    await page.goto(base + '/black-friday?preview=' + preview);
    if (text) await expect(page.locator('[data-add-offer="mix5"]')).toHaveText(text);
    else await expect(page.locator('#bfOffers')).toBeHidden();
  }
  report.checks.push('Reveal remains locked and pre-reveal offers remain hidden');
  await page.goto(base + '/black-friday?preview=bf26');
  await expect(page.locator('[data-add-offer="mix5"]')).toHaveText('Pick 5 more');
  await page.evaluate(() => {
    window.testMetaEvents = [];
    const original = window.docoMeta;
    window.docoMeta = (...args) => { window.testMetaEvents.push(args); return original(...args); };
  });
  await page.locator('[data-picker="single20"] [data-formula="sleep"] [data-step="1"]').tap();
  await page.locator('[data-add-offer="single20"]').tap();
  report.pixelAddEvents = await page.evaluate(() => window.testMetaEvents);
  report.fbqDefined = await page.evaluate(() => typeof window.fbq === 'function');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-picker="mix5"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${dir}/picker-1440.jpg` });
  report.screenshots.push(`${dir}/picker-1440.jpg`);
} catch (error) {
  report.error = error.stack;
  throw error;
} finally {
  if (sessionId) await stripe.checkout.sessions.expire(sessionId);
  await writeFile(`${dir}/results.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify(report, null, 2));
