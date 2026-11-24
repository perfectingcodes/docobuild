import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const [preview, visible, active] of [
    ['bf26-pre', false, false], ['bf26-reveal', true, false], ['bf26', true, true],
  ]) {
    await page.goto(`${base}/black-friday?preview=${preview}`);
    await page.waitForFunction(() => window.docoBF26?.getState());
    await expect(page.locator('h1')).toContainText(/BLACK\s*FRIDAY/);
    await expect(page.locator('h1')).toContainText('Our biggest deal of the year');
    if (visible) await expect(page.locator('.bf-hero__deal')).toBeVisible();
    else await expect(page.locator('.bf-hero__deal')).toBeHidden();
    await expect(page.locator('#bfCountdownWrap')).toBeVisible();
    const sections = page.locator('[data-bf-revealed]');
    assert.ok(await sections.count() >= 7, 'All long-scroll content sections have reveal gating');
    for (const section of await sections.all()) {
      if (visible) await expect(section).toBeVisible();
      else await expect(section).toBeHidden();
    }
    if (!visible) {
      await expect(page.locator('#bfPreMessage')).toBeVisible();
      await expect(page.locator('.footer')).toBeHidden();
      await expect(page.locator('#bfOffers')).toBeHidden();
      continue;
    }
    await expect(page.locator('#offers')).toHaveCount(1);
    await expect(page.locator('[data-bf-panel]')).toHaveCount(4);
    await expect(page.locator('.footer')).toBeVisible();
    await expect(page.locator('.footer .signup')).toBeHidden();
    await expect(page.locator('#pop:visible')).toHaveCount(0);
    await expect(page.locator('[data-bf-deadline-clock]')).toContainText(active ? 'Ends in ' : 'Starts in ');
    if (!active) {
      for (const button of await page.locator('[data-add-offer]').all()) {
        await expect(button).toBeDisabled();
        await expect(button).toHaveText('Unlocks Wed 12:00 AM ET');
      }
    }
  }
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const copy of ['No pills. No water. No excuses.', 'Heavy metals', 'Pesticides', 'Microbes',
    'Eurofins', 'FDA-registered', 'NSF GMP-certified', '30-day refund', 'Fort Myers']) {
    assert.ok(text.toLowerCase().includes(copy.toLowerCase()), `Includes approved copy: ${copy}`);
  }
  await expect(page.locator('#shopIngredients .facts')).toHaveCount(4, { timeout: 20000 });
  for (const sku of ['sport', 'calm', 'sleep', 'multi']) {
    const trigger = page.locator(`[data-bf-panel="${sku}"]`);
    await trigger.click();
    const dialog = page.locator('#bfFactsDialog');
    await expect(dialog).toBeVisible();
    const source = await page.locator(`#ingredients-${sku} .facts`).innerHTML();
    assert.equal(await page.locator('#bfFactsBody .facts').innerHTML(), source, `${sku}: no changed ingredients`);
    await expect(dialog).toContainText('Food and Drug Administration');
    const overflow = await dialog.evaluate(el => el.scrollWidth > el.clientWidth);
    assert.equal(overflow, false, `${sku}: full-size facts fit on a phone`);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  }
  const faqs = page.locator('[data-bf-revealed] details');
  assert.equal(await faqs.count(), 6);
  for (const faq of await faqs.all()) {
    await expect(faq).not.toHaveAttribute('open');
    await faq.locator('summary').click();
    await expect(faq).toHaveAttribute('open', '');
    await faq.locator('summary').click();
  }
  // Approved centered layout puts the offer cards directly below the hero.
  await expect(page.locator('#promoCheckout')).toBeHidden();
  await page.locator('#bfOffers').scrollIntoViewIfNeeded();
  await expect(page.locator('#bfOffers')).toBeInViewport();
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
      `${width}px: no page overflow`);
    const visibleImages = await page.locator('.bf-value .bf-image-frame img').evaluateAll(images => images.map(img => {
      const r = img.getBoundingClientRect();
      return { width: r.width, height: r.height, fit: getComputedStyle(img).objectFit, src: img.getAttribute('src') };
    }).filter(r => r.width && r.height));
    for (const image of visibleImages) {
      assert.equal(image.fit, 'cover', `${width}px: no stretched photo`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'generated-artifacts/bf26-landing-mobile.jpg', fullPage: false });
  await page.locator('#bfCountdownWrap').screenshot({ path: 'generated-artifacts/bf26-landing-countdown.jpg' });
  assert.deepEqual(errors, [], 'No browser errors');
  console.log('PASS all three preview states, exact facts dialogs, FAQ toggles, signup suppression and offer navigation');
  console.log('PASS 1440px, 1024px, 768px, 390px and 320px layouts; cover photos; no overflow or browser errors');
} finally {
  await browser.close();
}
