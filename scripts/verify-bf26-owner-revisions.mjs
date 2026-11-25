// Presentation regression checks; checkout requests are intercepted, never charged.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import { bf26State, BF26_START, BF26_REVEAL, BF26_END } from '../server/bf26.mjs';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const out = 'generated-artifacts/bf-dark-header';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const report = { screenshots: [], phases: [], checkout: [] };
const disclosure = 'Ethan, Jessica and Amelia are DOCO creator partners who received DOCO product. Individual experiences vary.';
const sources = ['card-no-pills', 'card-no-water', 'card-pocket'];
const prices = ['$79.99', '$59.98', '$23.99'];
const formulas = ['sleep', 'sport', 'calm', 'multi'];
const oldHTML = execFileSync('git', ['show', 'HEAD:black-friday.html'], { encoding: 'utf8' });
const newHTML = await readFile('black-friday.html', 'utf8');
assert.equal(newHTML.slice(newHTML.indexOf('<footer')), oldHTML.slice(oldHTML.indexOf('<footer')), 'Footer/FDA and trailing scripts unchanged');
for (const file of ['js/black-friday.js', 'js/bf26-site.js', 'server/bf26.mjs', 'server/bf26-checkout.mjs']) {
  assert.equal(await readFile(file, 'utf8'), execFileSync('git', ['show', `HEAD:${file}`], { encoding: 'utf8' }), `${file} untouched`);
}
assert.equal(BF26_REVEAL, Date.parse('2026-11-24T08:00:00-05:00'));
assert.equal(BF26_START, Date.parse('2026-11-25T00:00:00-05:00'));
assert.equal(BF26_END, Date.parse('2026-12-01T00:00:00-05:00'));

async function ready(page, phase) {
  await expect(page.locator('#promoState')).toHaveAttribute('data-phase', phase);
  await page.locator('.launch-notice').waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}
async function contextFor(viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
  await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
  return context;
}
function luminance(rgb) {
  const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map(c => {
    c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}
function ratio(a, b) {
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (values[0] + .05) / (values[1] + .05);
}
try {
  for (const [width, height] of [[1280, 680], [390, 844]]) {
    const context = await contextFor({ width, height });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const [name, preview, phase] of [['reveal', 'bf26-reveal', 'reveal'], ['live', 'bf26', 'active']]) {
      await page.goto(`${base}/black-friday?preview=${preview}`);
      await ready(page, phase);
      await expect(page.locator('#bfCountdownWrap')).toBeHidden();
      await expect(page.locator('#bf26SiteCountdown')).toHaveText(new RegExp(
        `^Black Friday ${phase === 'active' ? 'ends' : 'starts'} in \\d+d \\d+h \\d+m \\d+s`));
      await expect(page.locator('.bf-kicker,.bf-hero__deal-label,.bf-box-stage,.bf-live-stage,.bf-facts,.bf-creators,[data-bf-deadline-clock]')).toHaveCount(0);
      if (phase === 'active') await expect(page.locator('#promoState')).toBeHidden();
      await expect(page.locator('.bf-offer__price')).toHaveText(prices);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await expect(page.locator('.bf-edge,.bf-hero__sub')).toHaveCount(0);
      await expect(page.locator('#siteHeader .brand img')).toHaveAttribute('src', '/assets/logo.png');
      const header = await page.locator('#siteHeader').evaluate(n => ({
        bg: getComputedStyle(n).backgroundColor,
        hero: getComputedStyle(document.querySelector('.bf-hero')).backgroundColor,
        nav: getComputedStyle(n.querySelector('.mainnav a')).color,
        icon: getComputedStyle(n.querySelector('.iconbtn')).color,
        burger: getComputedStyle(n.querySelector('.burger span')).backgroundColor,
      }));
      assert.equal(header.bg, header.hero);
      for (const key of ['nav', 'icon', 'burger']) assert.ok(ratio(header[key], header.bg) >= 4.5, `Header ${key} contrast`);
      const banner = await page.locator('#bf26SiteCountdown').evaluate(n => ({
        color: getComputedStyle(n).color, background: getComputedStyle(n).backgroundColor,
      }));
      assert.equal(banner.background, 'rgb(114, 234, 219)', 'Existing DOCO teal');
      assert.ok(ratio(banner.color, banner.background) >= 4.5, 'Announcement AA contrast');
      await page.locator('#bf26SiteCountdown').hover();
      const hover = await page.locator('#bf26SiteCountdown').evaluate(n => ({
        color: getComputedStyle(n).color, background: getComputedStyle(n).backgroundColor,
      }));
      assert.ok(ratio(hover.color, hover.background) >= 4.5, 'Announcement hover AA contrast');
      await page.mouse.move(0, height - 1);
      const geometry = await page.evaluate(() => ({
        next: document.querySelector('.bf-hero').nextElementSibling.id,
        gap: document.querySelector('#bfOfferCards').getBoundingClientRect().top -
          document.querySelector('.bf-deals__head').getBoundingClientRect().bottom,
        firstCardTop: document.querySelector('#bfOfferCards').getBoundingClientRect().top,
      }));
      assert.equal(geometry.next, 'bfOffers');
      if (width > 900) assert.ok(geometry.gap >= 52, 'Desktop heading/card space increased by 40px');
      await expect(page.locator('.bf-value__disclosure')).toHaveText(disclosure);
      assert.deepEqual(await page.locator('.bf-value video').evaluateAll(v => v.map(n => n.dataset.src)),
        sources.map(n => `/assets/bf26/${n}.mp4`));
      assert.equal(await page.locator('.bf-value video[src]').count(), 0, 'Reduced motion stays poster-only');
      const contrast = await page.locator('.bf-value').evaluate(n => {
        return [...n.querySelectorAll('h2,h2 em,h3,p,.bf-card-index,.bf-eyebrow')].map(t => {
          const background = t.closest('.bf-value-card') || n;
          return {text: t.textContent.trim(), color: getComputedStyle(t).color,
            bg: getComputedStyle(background).backgroundColor};
        });
      });
      for (const c of contrast) assert.ok(ratio(c.color, c.bg) >= 4.5, `Value section AA: ${c.text}`);
      await expect(page.locator('.bf-terms')).toHaveCount(0);
      assert.ok(!await page.locator('body').innerText().then(t => t.includes('Build your mix, then check out when it feels right.')));
      // Test every formula in every deal, even while purchasing is locked in reveal.
      for (const card of await page.locator('.bf-offer').all()) {
        await expect(card.locator('[data-bf-panel]')).toHaveCount(4);
        for (const formula of formulas) {
          const link = card.locator(`[data-bf-panel="${formula}"]`);
          await expect(link).toHaveAttribute('aria-haspopup', 'dialog');
          const before = await card.locator('output').allTextContents();
          await link.click();
          await expect(page.locator('#bfFactsDialog')).toBeVisible();
          const actual = await page.locator('#bfFactsBody .facts').innerHTML();
          const canonical = await page.locator(`#ingredients-${formula} .facts`).innerHTML();
          assert.equal(actual, canonical);
          await page.locator('[data-bf-panel-close]').click();
          await expect(link).toBeFocused();
          assert.deepEqual(await card.locator('output').allTextContents(), before);
        }
      }
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      const path = `${out}/${name}-${width}x${height}.jpg`;
      await page.screenshot({ path, quality: 88, animations: 'disabled' });
      report.screenshots.push(path); report.phases.push({ name, width, ...geometry });
      if (name === 'live') {
        // Fit the section below the sticky header so the capture is unobscured.
        const sectionHeight = await page.locator('.bf-value').evaluate(n => n.getBoundingClientRect().height);
        await page.setViewportSize({ width, height: Math.ceil(sectionHeight) + 160 });
        await page.evaluate(() => scrollTo({
          top: document.querySelector('.bf-value').getBoundingClientRect().top + scrollY - 140,
          behavior: 'instant',
        }));
        const path = `${out}/no-pills-${width}.jpg`;
        await page.locator('.bf-value').screenshot({ path, quality: 88, animations: 'disabled' });
        report.screenshots.push(path);
        await page.setViewportSize({ width, height });
      }
    }
    assert.deepEqual(errors, []);
    await context.close();
  }

  // Natural pre/ended visibility, without adding an ended-state preview mode.
  const context = await contextFor({ width: 390, height: 844 });
  const page = await context.newPage();
  for (const [phase, now] of [['pre', BF26_REVEAL - 60000], ['after', BF26_END + 1000]]) {
    await page.route('**/api/promo/bf26*', route => route.fulfill({ json: bf26State({ now }) }));
    await page.goto(`${base}/black-friday`);
    await ready(page, phase);
    await expect(page.locator('#bfOffers')).toBeHidden();
    await expect(page.locator('.bf-hero__deal')).toBeHidden();
    await expect(page.locator('.bf-value')).toBeHidden();
    if (phase === 'after') {
      await expect(page.locator('#bfEnded')).toBeVisible();
      await expect(page.locator('#bf26SiteCountdown')).toBeHidden();
    } else await expect(page.locator('#bf26SiteCountdown')).toBeVisible();
    await page.unroute('**/api/promo/bf26*');
  }
  await context.close();

  // Verify each unchanged picker builds the same checkout payload/estimated total.
  for (const [offer, count, formula, total] of [
    ['mix5', 5, 'sleep', '79.99'], ['buy2get1', 3, 'sport', '59.98'], ['single20', 1, 'multi', '29.98'],
  ]) {
    const context = await contextFor({ width: 390, height: 844 });
    const page = await context.newPage();
    let request;
    await page.route('**/api/create-checkout-session', async route => {
      request = route.request().postDataJSON();
      await route.fulfill({ status: 503, json: { error: 'UI regression check; no Stripe session created.' } });
    });
    await page.goto(`${base}/black-friday?preview=bf26`);
    await ready(page, 'active');
    for (let i = 0; i < count; i++) await page.locator(`[data-picker="${offer}"] [data-formula="${formula}"] [data-step="1"]`).click();
    await expect(page.locator(`[data-add-offer="${offer}"]`)).toBeEnabled();
    await page.locator(`[data-add-offer="${offer}"]`).click();
    await expect(page.locator('#bfBagTotal')).toContainText(total);
    await page.locator('#bfCheckout').click();
    await expect.poll(() => request).toBeTruthy();
    assert.equal(request.offers[0].offer, offer);
    assert.equal(request.offers[0].formulas[formula], count);
    assert.equal(request.offers[0].quantity, 1);
    report.checkout.push({ offer, total, payloadVerified: true });
    await context.close();
  }

  // Normal-motion media still loads the original assets only on visibility.
  const mediaContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mediaContext.addInitScript(() => localStorage.setItem('doco_popup', '1'));
  const mediaPage = await mediaContext.newPage();
  await mediaPage.goto(`${base}/black-friday?preview=bf26`);
  await ready(mediaPage, 'active');
  await expect(mediaPage.locator('.bf-value video[src]')).toHaveCount(0);
  await mediaPage.locator('.bf-value video').first().scrollIntoViewIfNeeded();
  await expect(mediaPage.locator('.bf-value video').first()).toHaveAttribute('src', /card-no-pills\.mp4$/);
  await mediaContext.close();
  await writeFile(`${out}/results.json`, JSON.stringify(report, null, 2));
  console.log('PASS four first-screen captures, value section captures, all 48 formula dialog checks across states/viewports, header/announcement/value AA contrast, phase visibility, unchanged checkout payloads/totals, lazy videos and reduced motion.');
  console.log(JSON.stringify(report, null, 2));
} finally { await browser.close(); }
