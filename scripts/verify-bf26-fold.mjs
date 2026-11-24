import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const out = 'generated-artifacts/bf-centered-prototype';
await mkdir(out, { recursive: true });
const original = Object.fromEntries(['css/bf26-redesign.css', 'js/bf26-redesign.js']
  .map(file => [file, execFileSync('git', ['show', `2c7ff4a:${file}`], { encoding: 'utf8' })]));
const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'],
});
const results = [];
try {
  for (const [screen, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
    await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let baseline = false;
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      const file = url.pathname === '/black-friday' ? 'black-friday.html' : url.pathname.slice(1);
      if (baseline && original[file]) {
        await route.fulfill({ body: original[file], contentType: file.endsWith('.css') ? 'text/css' :
          file.endsWith('.js') ? 'application/javascript' : 'text/html' });
      } else await route.fallback();
    });
    async function geometry() {
      await page.evaluate(() => document.fonts.ready);
      return page.evaluate(() => {
        const selectors = ['#bfTitle', '#bfTitle em', '.bf-hero__deal', '.bf-hero__price', '.bf-box--hero', '#bfCountdownWrap',
          '.bf-hero__sub', '.bf-hero__stats', '.bf-offer', '.bf-offer__image', '.bf-picker'];
        return Object.fromEntries(selectors.map(selector => {
          const el = document.querySelector(selector);
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return [selector, { x: rect.x, y: rect.y, width: rect.width, height: rect.height,
            fontSize: style.fontSize, lineHeight: style.lineHeight }];
        }));
      });
    }
    for (const [state, preview, phase] of [
      ['pre', 'bf26-pre', 'pre'], ['reveal', 'bf26-reveal', 'reveal'], ['live', 'bf26', 'active'],
    ]) {
      baseline = true;
      await page.goto(`${base}/black-friday?preview=${preview}`);
      await expect(page.locator('#promoState')).toHaveAttribute('data-phase', phase);
      const before = await geometry();
      baseline = false;
      await page.goto(`${base}/black-friday?preview=${preview}`);
      await expect(page.locator('#promoState')).toHaveAttribute('data-phase', phase);
      const after = await geometry();
      for (const [selector, values] of Object.entries(before)) {
        const hero = !selector.startsWith('.bf-offer') && selector !== '.bf-picker';
        const dimensions = state !== 'live' ? (hero ? ['x', 'y', 'width', 'height'] : ['width', 'height'])
          : selector === '.bf-box--hero' || !hero ? ['width', 'height'] : [];
        for (const dimension of dimensions) {
          assert.ok(Math.abs(values[dimension] - after[selector][dimension]) < 1,
            `${screen}/${state} ${selector} ${dimension} matches full-size original`);
        }
        assert.equal(values.fontSize, after[selector].fontSize);
        assert.equal(values.lineHeight, after[selector].lineHeight);
      }
      assert.equal(await page.locator('.bf-deal-strip').count(), 0);
      assert.equal(await page.evaluate(() => scrollY), 0);
      assert.ok(await page.evaluate(() =>
        document.querySelector('.bf-hero').nextElementSibling.id === 'bfOffers' &&
        Boolean(document.getElementById('bfOffers').compareDocumentPosition(document.querySelector('.bf-value')) &
          Node.DOCUMENT_POSITION_FOLLOWING)));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const sticky = page.getByRole('button', { name: 'Shop Black Friday deals', exact: true });
      if (state === 'pre') {
        await expect(page.locator('.bf-hero__deal')).toBeHidden();
        await expect(page.locator('#bfOffers')).toBeHidden();
        await expect(sticky).toBeHidden();
      } else {
        await expect(page.locator('.bf-offer__price')).toHaveText(['$79.99', '$59.98', '$23.99']);
        await expect(page.locator('[data-offer-savings]')).toHaveText(['SAVE $69.96', 'SAVE $29.99', 'SAVE $6.00']);
        if (screen === 'mobile' && state !== 'live') await expect(sticky).toBeVisible();
        else if (screen === 'mobile') {
          const cards = await page.locator('#bfOfferCards').boundingBox();
          if (cards.y <= height * 1.75) await expect(sticky).toBeHidden();
          else await expect(sticky).toBeVisible();
        }
        else await expect(sticky).toBeHidden();
        await page.screenshot({ path: `${out}/${state}-${screen}.jpg`, animations: 'disabled' });
        if (state === 'live') {
          const order = await page.evaluate(() => {
            const cards = document.getElementById('bfOffers');
            const stage = document.querySelector('.bf-box-stage');
            const value = document.querySelector('.bf-value');
            return {
              afterCards: Boolean(cards.compareDocumentPosition(stage) & Node.DOCUMENT_POSITION_FOLLOWING),
              beforeValue: Boolean(stage.compareDocumentPosition(value) & Node.DOCUMENT_POSITION_FOLLOWING),
              insideHero: Boolean(stage.closest('.bf-hero')),
              centered: Math.abs(document.querySelector('.bf-hero__copy').getBoundingClientRect().x +
                document.querySelector('.bf-hero__copy').getBoundingClientRect().width / 2 - innerWidth / 2) < 1,
            };
          });
          assert.deepEqual(order, { afterCards: true, beforeValue: true, insideHero: false, centered: true });
          const timer = await page.locator('.bf-countdown').boundingBox();
          const digits = await page.locator('.bf-countdown__digits').boundingBox();
          assert.ok(Math.abs(timer.x + timer.width / 2 - digits.x - digits.width / 2) < 1,
            'Countdown digits are centered under the hero');
          if (screen === 'desktop') {
            const cards = await page.locator('#bfOfferCards').boundingBox();
            assert.ok(cards.y < height - 30, 'The top of the full-size cards is visible on the first screen');
          }
          await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), height);
          await page.screenshot({ path: `${out}/${state}-${screen}-one-scroll.jpg`, animations: 'disabled' });
        }
        if (screen === 'mobile' && await sticky.isVisible()) await sticky.click();
        else await page.locator('#bfOfferCards').scrollIntoViewIfNeeded();
        await expect(page.locator('#bfOfferCards')).toBeInViewport();
        await expect(sticky).toBeHidden();
        await page.locator('#bfOfferCards').screenshot({
          path: `${out}/${state}-offers-${screen}.jpg`, animations: 'disabled',
        });
        if (state === 'reveal') {
          for (const button of await page.locator('[data-add-offer]').all()) await expect(button).toBeDisabled();
        }
        if (screen === 'mobile' && state !== 'live') {
          await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
          await expect(sticky).toBeVisible();
        }
      }
      assert.deepEqual(errors, []);
      results.push({ screen, state, preservedOriginalFontsAndMediaSizes: true });
    }
    await context.close();
  }
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2));
  console.log('PASS pre/reveal geometry unchanged; active fonts, full-size cards and phone video match the approved baseline');
  console.log('PASS active centered hero, then offers, then video, then No Pills; desktop cards visible on the first screen');
  console.log('PASS mobile sticky decision, prices, badges, reveal purchase locks, pre-reveal hiding, no overflow or browser errors');
} finally {
  await browser.close();
}
