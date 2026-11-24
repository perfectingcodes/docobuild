import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { bf26State, BF26_END } from '../server/bf26.mjs';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const out = 'generated-artifacts/bf-redesign';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'],
});
const results = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
  await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const clips = [];
  page.on('request', request => {
    if (/\/assets\/bf-testimonial-.*\.mp4/.test(request.url())) clips.push(request.url());
  });
  async function assertStickyState() {
    const visible = await page.evaluate(() => {
      const rect = document.getElementById('bfOfferCards').getBoundingClientRect();
      const offersVisible = rect.top < innerHeight && rect.bottom > 0;
      if (window.docoBF26.getState().phase === 'active' &&
          rect.top + scrollY <= innerHeight * 1.75) return false;
      return ['reveal', 'active'].includes(window.docoBF26.getState().phase) && innerWidth <= 700 && !offersVisible;
    });
    if (visible) await expect(page.locator('.bf-sticky-shop')).toBeVisible();
    else await expect(page.locator('.bf-sticky-shop')).toBeHidden();
  }

  for (const [preview, phase] of [
    ['bf26-pre', 'pre'], ['bf26-reveal', 'reveal'], ['bf26', 'active'],
  ]) {
    await page.goto(`${base}/black-friday?preview=${preview}`);
    await expect(page.locator('#promoState')).toHaveAttribute('data-phase', phase);
    if (phase === 'pre') {
      await expect(page.locator('.bf-hero__deal')).toBeHidden();
      await expect(page.locator('#bfOffers')).toBeHidden();
      await expect(page.locator('.bf-creators')).toBeHidden();
      await expect(page.locator('.bf-sticky-shop')).toBeHidden();
    } else {
      await expect(page.locator('.bf-hero__deal')).toContainText('5 boxes for $79.99');
      await expect(page.locator('.bf-creators')).toBeVisible();
      await expect(page.locator('.bf-offer__price')).toHaveText(['$79.99', '$59.98', '$23.99']);
      await assertStickyState();
      if (phase === 'reveal') {
        for (const button of await page.locator('[data-add-offer]').all()) await expect(button).toBeDisabled();
      }
    }
    const hero = page.locator('.bf-box--hero');
    const height = (await hero.boundingBox()).height;
    assert.ok(height <= 844 * .6 + 2, 'Mobile hero video is at most 60vh');
    const [media, heading, price] = await Promise.all([
      hero.boundingBox(), page.locator('#bfTitle').boundingBox(), page.locator('.bf-hero__deal').boundingBox(),
    ]);
    if (phase === 'active') assert.ok(media.y > heading.y, 'Active prototype moves video below offers');
    else assert.ok(heading.y > media.y, 'Pre/reveal keep the approved video-first mobile layout');
    if (price) assert.ok(price.y >= heading.y + heading.height - 1, 'Price follows the headline');
    results.push({ preview, phase, mobileVideoHeight: height });
  }
  assert.equal(clips.length, 0, 'No testimonial MP4 bytes requested before a visitor clicks');
  await expect(page.locator('.bf-creator-card h3')).toHaveText(['Ethan', 'Amelia', 'Pete']);
  await expect(page.locator('.bf-creator-card').nth(0).locator('p')).toHaveText('DOCO creator partner');
  await expect(page.locator('.bf-creator-card').nth(1).locator('p')).toHaveText('DOCO creator partner');
  await expect(page.locator('.bf-creator-card').nth(2).locator('p')).toHaveText('Real DOCO Customer');
  await expect(page.locator('.bf-creator-card').nth(2).locator('p')).toBeVisible();
  await expect(page.locator('.bf-creator-card').nth(2).locator('img')).toHaveAttribute('alt', 'Pete');
  await expect(page.locator('.bf-creators__disclosure')).toHaveText('Ethan and Amelia received DOCO product. Individual experiences vary.');
  await expect(page.locator('[data-offer-savings]')).toHaveText(['SAVE $69.96', 'SAVE $29.99', 'SAVE $6.00']);
  await expect(page.locator('[data-offer="mix5"] .bf-offer__image img')).toHaveCount(4);
  await expect(page.locator('[data-offer="buy2get1"] .bf-offer__image img')).toHaveCount(3);
  await expect(page.locator('[data-offer="single20"] .bf-offer__image img')).toHaveCount(1);
  assert.equal(await page.locator('.bf-box--hero video').getAttribute('muted'), '');
  assert.equal(await page.locator('.bf-box--hero video').evaluate(v => v.loop && v.playsInline), true);
  await page.locator('#bfOfferCards').scrollIntoViewIfNeeded();
  await expect(page.locator('.bf-sticky-shop')).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
  await assertStickyState();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator('.bf-sticky-shop')).toBeHidden();
  console.log('PASS state-gated hero, actual-price savings badges, offer art, mobile-only sticky CTA and zero eager testimonial downloads');

  const videos = page.locator('[data-bf-creator] video');
  for (const video of await videos.all()) {
    assert.equal(await video.getAttribute('preload'), 'none');
    assert.equal(await video.getAttribute('src'), null);
  }
  await page.locator('[data-bf-creator]').first().scrollIntoViewIfNeeded();
  await page.locator('[data-bf-creator]').nth(0).getByRole('button').click();
  await expect.poll(() => videos.nth(0).evaluate(v => !v.paused && !v.muted && v.controls)).toBe(true);
  await page.locator('[data-bf-creator]').nth(1).getByRole('button').click();
  await expect.poll(() => videos.nth(1).evaluate(v => !v.paused && !v.muted)).toBe(true);
  assert.equal(await videos.nth(0).evaluate(v => v.paused), true);
  assert.equal(await videos.evaluateAll(nodes => nodes.filter(v => !v.paused).length), 1);
  console.log('PASS click-to-play with sound, native controls and exclusive creator-video playback');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.locator('.bf-box--hero video').getAttribute('src')).toBeNull();
  await expect(page.locator('.bf-box--hero .bf-video-poster')).toBeVisible();
  await page.locator('[data-bf-creator]').nth(2).scrollIntoViewIfNeeded();
  await page.locator('[data-bf-creator]').nth(2).getByRole('button').click();
  await expect.poll(() => videos.nth(2).evaluate(v => !v.paused && !v.muted)).toBe(true);
  console.log('PASS reduced-motion hero poster; user-initiated testimonial playback remains accessible');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Exercise the existing ended state without adding/changing a preview mode or live schedule.
  await page.route('**/api/promo/bf26*', route => route.fulfill({
    json: bf26State({ now: BF26_END + 1000 }),
  }));
  await page.goto(`${base}/black-friday`);
  await expect(page.locator('#bfEnded')).toBeVisible();
  for (const selector of ['.bf-hero', '#bfOffers', '.bf-creators', '#bfCountdownWrap', '.bf-sticky-shop']) {
    await expect(page.locator(selector)).toBeHidden();
  }
  await expect(page.locator('.footer__legal')).toContainText('Food and Drug Administration');
  await page.screenshot({ path: `${out}/ended-state.jpg`, animations: 'disabled' });
  console.log('PASS existing ended state hides all sale content and retains the FDA footer');
  await page.unroute('**/api/promo/bf26*');

  // Screenshot complete sections so mobile images include their headings and all cards.
  for (const [label, viewport] of [
    ['desktop', { width: 1440, height: 1000 }],
    ['mobile', { width: 390, height: 844 }],
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${base}/black-friday?preview=bf26`);
    await expect(page.locator('.bf-hero__deal')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${out}/${label}-hero.jpg`, animations: 'disabled' });
    await page.locator('#bfOffers').scrollIntoViewIfNeeded();
    await expect(page.locator('.bf-sticky-shop')).toBeHidden();
    const sectionStyle = '.site-header, #bf26SiteCountdown, .bf-sticky-shop { visibility: hidden !important; }';
    await page.locator('#bfOffers').screenshot({ path: `${out}/${label}-offers.jpg`, animations: 'disabled', style: sectionStyle });
    await page.locator('.bf-creators').scrollIntoViewIfNeeded();
    for (const image of await page.locator('.bf-creator-poster').all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    }
    for (const frame of await page.locator('.bf-creator-video').all()) {
      const box = await frame.boundingBox();
      assert.ok(Math.abs(box.width / box.height - 9 / 16) < .01, 'Creator cards retain 9:16 framing');
    }
    await page.locator('.bf-creators').screenshot({ path: `${out}/${label}-testimonials.jpg`, animations: 'disabled', style: sectionStyle });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  assert.deepEqual(errors, []);
  await page.route('**/assets/bf26-visual-data.json', route => route.fulfill({ json: { offers: {} } }));
  await page.reload();
  await expect(page.locator('[data-offer-savings]')).toHaveText(['BEST VALUE', '1 FREE', '20% OFF']);
  console.log('PASS text-badge fallbacks when regular-price data is unavailable');
  await writeFile(`${out}/state-results.json`, JSON.stringify(results, null, 2));
  console.log('PASS six desktop/mobile section screenshots; no browser errors');
} finally {
  await browser.close();
}
