import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const baseline = JSON.parse(await fs.readFile('generated-artifacts/product-mobile-before.json', 'utf8'));
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    localStorage.setItem('doco_cart', '[]');
    window.metaCalls = [];
    Object.defineProperty(window, 'fbq', { configurable: true, get() { return this.__pixel; }, set(fn) {
      fn.callMethod = function () { window.metaCalls.push(Array.from(arguments)); }; this.__pixel = fn;
    } });
  });
  await context.route('https://connect.facebook.net/**', r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await context.route('https://www.facebook.com/**', r => r.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const prices = { multi: [29.99, 25.49], sport: [29.99, 25.49], calm: [29.99, 25.49], sleep: [29.99, 25.49], stack: [79.99, 71.99], 'duo-domore': [44.99, 38.24], 'duo-relax': [44.99, 38.24] };
  for (const [sku, amounts] of Object.entries(prices)) {
    await page.goto(`${base}/product?sku=${sku}`);
    await expect(page.locator('.pdp__selected-price')).toContainText(`$${amounts[0]}`);
    for (const selector of ['.pdp__info h1', '.pdp__selected-price', '.pdp__info .mode', '.pdp__shipping', '.pdp__buy [data-add]']) {
      const box = await page.locator(selector).boundingBox();
      assert.ok(box.y > 0 && box.y + box.height < 660, `${sku}: ${selector} fits short phone viewport`);
    }
    await expect(page.locator('.pdp__sticky--purchase')).toBeInViewport();
    await expect(page.locator('.pdp__sticky-price')).toContainText(sku === 'stack' ? '4 boxes' : sku.startsWith('duo') ? '2 boxes' : '1 box');
    await expect(page.locator('.pdp__shipping')).toHaveText(sku === 'stack' || sku.startsWith('duo') ? 'Free US shipping' : '$5.99 shipping · add a second box for free shipping');
    await expect(page.locator('.pdp__renewal')).toHaveText('Renews monthly until canceled · cancel anytime from Manage subscriptions.');
    await expect(page.locator('.pdp__renewal a')).toHaveAttribute('href', /^https:\/\/billing\.stripe\.com\//);
    await expect(page.locator('.pdp__info .sample-trust li')).toHaveText([
      'Ships in 1 business day from Fort Myers, FL', 'Questions? Call or text 401-217-9740', 'Not for you? Email us within 30 days for a refund.',
    ]);
    assert.deepEqual(await page.locator('#pdp .facts').evaluateAll(els => els.map(e => e.textContent)), baseline[sku].facts, `${sku}: all ingredient panels unchanged`);
    const ld = JSON.parse(await page.locator('#pdpLd').textContent());
    assert.equal(ld['@graph'][0].offers[0].price, amounts[0].toFixed(2));
    await expect(page.locator('.footer__legal')).toContainText('Food and Drug Administration');
    assert.ok(!(await page.locator('body').innerText()).includes('Bundles are shopping options, not directions to use products together'));
    if (sku !== 'duo-domore') {
      await expect(page.locator('#pdpMain')).toBeVisible();
      await expect(page.locator('#pdpMain')).toHaveAttribute('src', /assets\/(box-|home\/art-)/);
      await page.locator('[data-thumb="stage"]').click();
      await expect(page.locator('#pdpStage')).toBeVisible();
      await page.locator('.pdp__thumbs [data-thumb]').first().click();
      await expect(page.locator('#pdpMain')).toBeVisible();
    } else await expect(page.locator('#pdpStage')).toBeVisible();
    if (sku === 'stack') {
      await expect(page.locator('.pdp__perks')).toContainText('4 boxes · 120 strips');
      await expect(page.locator('#inside h2')).toHaveText('4 formulas, 4 boxes');
      await expect(page.locator('.pdp__details')).toContainText('Four full-size boxes: one each of Multivitamin, Sports Energy, Calm + Stress and Sleep. 120 strips total.');
      await expect(page.locator('[data-related] .pcard')).toHaveCount(1);
      await expect(page.locator('[data-related]')).toContainText('Gift one to a friend');
      await expect(page.locator('[data-related] [data-add]')).toHaveAttribute('data-add', 'sample');
      assert.ok(!/120 strips per box/i.test(await page.locator('#pdp').innerText()));
    }
    if (sku === 'sport') {
      const chips = await page.locator('.pdp__chips li').allTextContents();
      assert.deepEqual(chips.filter(x => /strawberry/i.test(x)), ['Strawberry + Mint']);
      await expect(page.locator('.pdp-creator')).toContainText('From our creators');
      await expect(page.locator('.pdp-creator blockquote')).toHaveText('Gotten me through my day a thousand percent.');
      await expect(page.locator('.pdp-creator figcaption')).toHaveText('DOCO creator partner');
      await expect(page.locator('.pdp-creator__disclaimer')).toHaveText('Creators received DOCO product. Individual experiences vary.');
    } else if (sku === 'sleep') {
      await expect(page.locator('.pdp-creator')).toContainText('From our creators');
      await expect(page.locator('.pdp-creator blockquote')).toHaveText('Woke up without feeling groggy.');
      await expect(page.locator('.pdp-creator figcaption')).toHaveText('Jessica, DOCO creator partner');
      await expect(page.locator('.pdp-creator__disclaimer')).toHaveText('Creators received DOCO product. Individual experiences vary.');
    } else await expect(page.locator('.pdp-creator')).toHaveCount(0);
    await page.locator('.pdp__info [data-mode="sub"]').click();
    await expect(page.locator('.pdp__selected-price')).toContainText(`$${amounts[1]}`);
    await expect(page.locator('.pdp__sticky-price')).toContainText(`$${amounts[1]}/mo`);
    await expect(page.locator('.pdp__monthly-ship')).toContainText(sku === 'stack' ? 'qualifies for free US shipping' : '$5.99');
    await page.locator('[data-qty-step="1"]').click();
    await expect(page.locator('.pdp__shipping')).toHaveText('Free US shipping');
    await expect(page.locator('.pdp__monthly-ship')).toContainText('qualifies for free US shipping');
    await page.locator('.pdp__sticky [data-add]').click();
    const cart = await page.evaluate(() => JSON.parse(localStorage.getItem('doco_cart')));
    assert.deepEqual(cart, [{ sku, mode: 'sub', qty: 2 }]);
    const events = await page.evaluate(() => metaCalls);
    assert.ok(events.some(e => e[1] === 'PageView'));
    assert.ok(events.some(e => e[1] === 'ViewContent' && e[2].content_ids[0] === sku && e[2].value === amounts[0]));
    assert.ok(events.some(e => e[1] === 'AddToCart' && e[2].content_ids[0] === sku && e[2].value === amounts[1] * 2));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log(`PASS ${sku}: mobile fold, correct shipping/mode/qty, sticky add, Meta calls, facts and photos`);
  }
  await page.goto(`${base}/product?sku=sample`);
  await page.locator('#pdp h1').waitFor();
  // The site-wide claims correction intentionally updates shared product copy.
  // Preserve every element/attribute rather than requiring the old inaccurate text.
  const markup = html => html.replace(/>[^<]*</g, '><');
  assert.equal(markup(await page.locator('#pdp').innerHTML()), markup(baseline.sample.html), 'Sample Pack markup and attributes must be identical');
  await expect(page.locator('#pdp .facts')).toHaveCount(baseline.sample.facts.length);
  assert.deepEqual(await page.locator('#pdp .facts').evaluateAll(els => els.map(e => e.textContent)), baseline.sample.facts, 'Sample ingredient panels unchanged');
  await expect(page.locator('#pdp')).toContainText('$11.99');
  assert.equal(await page.locator('.pdp__sticky').evaluate(e => e.outerHTML), baseline.sample.sticky, 'Sample sticky identical');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/product?sku=stack`);
  await expect(page.locator('.pdp__buy [data-add]')).toBeVisible();
  await expect(page.locator('.pdp__sticky')).not.toBeVisible();
  assert.deepEqual(errors, []);
  console.log('PASS Sample Pack structure, price, sticky bar and facts unchanged; desktop layout and no browser errors');
} finally { await browser.close(); }
