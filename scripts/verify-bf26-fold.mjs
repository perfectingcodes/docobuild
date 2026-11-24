import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const out = 'generated-artifacts/bf-fold';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'],
});
const offers = [
  ['mix5', 'Build my 5', '$79.99'],
  ['buy2get1', 'Pick my 3', '$59.98'],
  ['single20', 'Pick my box', '$23.99'],
];
const results = [];
try {
  for (const [screen, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    for (const [state, preview] of [['reveal', 'bf26-reveal'], ['live', 'bf26']]) {
      const context = await browser.newContext({ viewport: { width, height } });
      await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
      await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const began = Date.now();
      await page.goto(`${base}/black-friday?preview=${preview}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.bf-deal-strip')).toBeVisible({
        timeout: Math.max(100, 3000 - (Date.now() - began)),
      });
      const readyMs = Date.now() - began;
      assert.ok(readyMs < 3000, `Deals appear within three seconds (${readyMs} ms)`);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.evaluate(() => scrollY), 0, 'No scrolling before the first-screen capture');
      const headerBottom = await page.locator('.site-header').evaluate(el => el.getBoundingClientRect().bottom);
      for (const [key, label, price] of offers) {
        const tile = page.locator('.bf-deal-strip__tile').filter({ has: page.locator(`[data-offer-jump="${key}"]`) });
        const button = tile.getByRole('button', { name: label, exact: true });
        await expect(tile).toContainText(price);
        const rect = await tile.boundingBox();
        assert.ok(rect.y >= headerBottom - 1 && rect.y + rect.height <= height, `${key} tile is fully above the fold`);
        if (screen === 'mobile') assert.ok(rect.height <= 91, `${key} row is at most approximately 90px tall`);
        await expect(button).toBeEnabled();
        assert.ok(await button.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return el === hit || el.contains(hit);
        }), `${key} buy-navigation button is not covered`);
      }
      for (const selector of ['#bfTitle', '.bf-hero__deal', '#bfCountdownWrap']) {
        const box = await page.locator(selector).boundingBox();
        assert.ok(box.y >= headerBottom - 1 && box.y + box.height <= height, `${selector} fits in the first screen`);
      }
      assert.ok(await page.evaluate(() =>
        document.querySelector('.bf-hero').nextElementSibling.id === 'bfOffers' &&
        document.getElementById('bfOffers').compareDocumentPosition(document.querySelector('.bf-value')) & Node.DOCUMENT_POSITION_FOLLOWING
      ), 'The full offers section immediately follows the hero and precedes No Pills');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.screenshot({ path: `${out}/${state}-${screen}.jpg`, animations: 'disabled' });
      for (const [key, label] of offers) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
        await page.getByRole('button', { name: label, exact: true }).click();
        const target = page.locator(`[data-offer="${key}"]`);
        await expect(target).toHaveClass(/is-jump-highlight/);
        await expect(target.locator('.bf-picker')).toBeInViewport({ ratio: .8 });
        assert.equal(await page.locator('.is-jump-highlight').count(), 1);
        await expect(page.locator(`[data-add-offer="${key}"]`)).toBeDisabled();
        const add = target.locator('.bf-formula [data-step="1"]').first();
        const remove = target.locator('.bf-formula [data-step="-1"]').first();
        await expect(add).toBeEnabled(); // Existing reveal behavior allows planning a mix.
        const total = { mix5: 5, buy2get1: 3, single20: 1 }[key];
        for (let count = 0; count < total; count++) await add.click();
        if (state === 'reveal') {
          await expect(page.locator(`[data-add-offer="${key}"]`)).toBeDisabled();
          await expect(page.locator(`[data-add-offer="${key}"]`)).toHaveText('Unlocks Wed 12:00 AM ET');
        } else await expect(page.locator(`[data-add-offer="${key}"]`)).toBeEnabled();
        for (let count = 0; count < total; count++) await remove.click();
      }
      await expect(page.locator('.is-jump-highlight')).toHaveCount(0, { timeout: 4000 });
      await expect(page.locator('#bfBagCount')).toHaveText('0');
      assert.deepEqual(errors, []);
      results.push({ screen, state, readyMs });
      await context.close();
    }
  }
  if (process.argv.includes('--compare-pre-baseline')) {
    const baseline = JSON.parse(await readFile(`${out}/pre-baseline.json`, 'utf8'));
    const context = await browser.newContext();
    await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
    const page = await context.newPage();
    for (const [screen, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${base}/black-friday?preview=bf26-pre`);
      await expect(page.locator('#promoState')).toHaveAttribute('data-phase', 'pre');
      await expect(page.locator('.bf-deal-strip')).toBeHidden();
      await expect(page.locator('.bf-hero__deal')).toBeHidden();
      await expect(page.locator('#bfOffers')).toBeHidden();
      await page.screenshot({ path: `${out}/after-pre-${screen}.jpg`, animations: 'disabled' });
      const geometry = await page.locator('.bf-hero').evaluate(el => ({
        height: el.getBoundingClientRect().height,
        elements: [...el.querySelectorAll('h1,.bf-box-stage,.bf-hero__sub,#bfCountdownWrap')].map(x => {
          const r = x.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      }));
      assert.ok(Math.abs(geometry.height - baseline[screen].height) < 1, 'Pre-reveal hero height unchanged');
      for (let i = 0; i < geometry.elements.length; i++) for (const dim of ['x', 'y', 'w', 'h']) {
        assert.ok(Math.abs(geometry.elements[i][dim] - baseline[screen].elements[i][dim]) < 1,
          `Pre-reveal ${screen} element ${i} ${dim} unchanged`);
      }
    }
    await context.close();
    console.log('PASS pre-reveal geometry unchanged at both requested sizes; prices and deal strip remain hidden');
  }
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2));
  console.log('PASS all three prices and clickable deal buttons, headline and countdown above the fold at both sizes');
  console.log('PASS exact picker navigation, temporary highlights, reveal locking and unchanged empty bag');
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
