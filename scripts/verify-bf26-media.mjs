import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const url = `${base}/black-friday?preview=bf26`;
async function context(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  await ctx.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
  return ctx;
}
try {
  const ctx = await context();
  const page = await ctx.newPage();
  const requests = [];
  const errors = [];
  page.on('request', req => { if (/(?:\/media\/bf26\/.*|\/assets\/bf-hero-loop)\.mp4/.test(req.url())) requests.push(req.url()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  const frames = page.locator('[data-bf-video]');
  await expect(frames).toHaveCount(4);
  await expect(frames.first()).toHaveClass(/is-playing/, { timeout: 30000 });
  assert.ok(requests.some(src => src.endsWith('bf-hero-loop.mp4')), 'New uploaded hero loaded');
  assert.equal(requests.some(src => src.includes('card-')), false, 'Card videos stay unloaded offscreen');
  for (const video of await frames.locator('video').all()) {
    assert.deepEqual(await video.evaluate(v => ({
      muted: v.muted, loop: v.loop, inline: v.playsInline, controls: v.controls,
      autoplay: v.autoplay, cover: getComputedStyle(v).objectFit,
    })), { muted: true, loop: true, inline: true, controls: false, autoplay: true, cover: 'cover' });
  }
  await expect(frames.locator('.bf-video-credit')).toHaveCount(3);
  for (let i = 1; i < 4; i++) {
    await frames.nth(i).scrollIntoViewIfNeeded();
    await expect(frames.nth(i)).toHaveClass(/is-playing/, { timeout: 30000 });
    const time = await frames.nth(i).locator('video').evaluate(async video => {
      const before = video.currentTime;
      await new Promise(resolve => setTimeout(resolve, 500));
      return video.currentTime - before;
    });
    assert.ok(time > 0, `Card ${i} actually plays`);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const frame of await frames.all()) {
    await expect(frame).not.toHaveClass(/is-playing/);
    await expect(frame.locator('video')).not.toHaveAttribute('src');
  }
  assert.deepEqual(errors, []);
  await ctx.close();

  const reduced = await context({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const reducedPage = await reduced.newPage();
  const reducedRequests = [];
  reducedPage.on('request', req => { if (req.url().includes('.mp4')) reducedRequests.push(req.url()); });
  await reducedPage.goto(url);
  for (const frame of await reducedPage.locator('[data-bf-video]').all()) {
    await frame.scrollIntoViewIfNeeded();
    await expect(frame).toHaveClass(/has-poster/);
    await expect(frame.locator('.bf-video-poster')).toBeVisible();
    await expect(frame.locator('video')).not.toHaveAttribute('src');
  }
  assert.deepEqual(reducedRequests, [], 'Reduced motion never downloads videos');
  await reduced.close();

  for (const missingPoster of [false, true]) {
    const failed = await context({ viewport: { width: 390, height: 844 } });
    await failed.route(/\/assets\/bf26\/|\/assets\/bf-hero-(?:loop\.mp4|poster\.jpg)/, async route => {
      if (route.request().url().endsWith('.mp4') || missingPoster) {
        await route.fulfill({ status: 404, body: '' });
      } else await route.continue();
    });
    const failedPage = await failed.newPage();
    await failedPage.goto(url);
    for (const frame of await failedPage.locator('[data-bf-video]').all()) {
      await frame.scrollIntoViewIfNeeded();
      await expect(frame).toHaveClass(/is-failed/, { timeout: 20000 });
      const photo = frame.locator('.bf-video-fallback');
      await expect(photo).toBeVisible();
      await expect.poll(() => photo.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
      await expect(frame.locator('video')).toBeHidden();
    }
    await failed.close();
  }

  const mobile = await context({ viewport: { width: 390, height: 844 } });
  const phone = await mobile.newPage();
  await phone.goto(url);
  const hero = phone.locator('[data-bf-video]').first();
  await hero.scrollIntoViewIfNeeded();
  await expect(hero).toHaveClass(/is-playing/, { timeout: 30000 });
  await phone.screenshot({ path: 'generated-artifacts/bf26-video-mobile.jpg' });
  await phone.locator('.bf-value-grid').scrollIntoViewIfNeeded();
  await phone.screenshot({ path: 'generated-artifacts/bf26-video-cards-mobile.jpg' });
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mobile.close();

  const range = await fetch(`${base}/assets/bf-hero-loop.mp4`, { headers: { Range: 'bytes=0-99' } });
  assert.equal(range.status, 206, 'Seeking/mobile streaming accepts byte ranges');
  assert.equal((await range.arrayBuffer()).byteLength, 100);
  console.log('PASS uploaded hero and three existing cards play muted/inline, cover framing, lazy cards, creator labels, phone layout, byte ranges');
  console.log('PASS reduced motion (including live preference change), missing clips and missing posters retain photos');
} finally {
  await browser.close();
}
