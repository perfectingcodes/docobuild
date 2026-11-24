// Final campaign presentation and actual sandbox hosted-checkout verification.
// Creates and expires unpaid test sessions only; never submits a payment.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import { stripe, pool } from '../server/stripe.mjs';
import { bf26State, BF26_START, BF26_REVEAL, BF26_END } from '../server/bf26.mjs';

assert.notEqual(process.env.NODE_ENV, 'production');
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const out = 'generated-artifacts/bf-final';
const baseline = JSON.parse(await readFile(`${out}/baseline.json`, 'utf8'));
const presentationOnly = process.argv.includes('--presentation-only');
const ready = await (await fetch(`${base}/api/commerce`)).json();
assert.equal(ready.testMode, true, 'Refuse live checkout testing');
assert.equal(ready.enabled, true);
assert.equal(BF26_REVEAL, Date.parse('2026-11-24T08:00:00-05:00'));
assert.equal(BF26_START, Date.parse('2026-11-25T00:00:00-05:00'));
assert.equal(BF26_END, Date.parse('2026-12-01T00:00:00-05:00'));
assert.equal(bf26State({ now: BF26_REVEAL - 1 }).phase, 'pre');
assert.equal(bf26State({ now: BF26_REVEAL }).phase, 'reveal');
assert.equal(bf26State({ now: BF26_START }).phase, 'active');
assert.equal(bf26State({ now: BF26_END - 1 }).phase, 'active');
assert.equal(bf26State({ now: BF26_END }).phase, 'after');

const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'],
});
const sessions = new Set(), report = { screenshots: [], states: [],
  checkout: presentationOnly ? JSON.parse(await readFile(`${out}/results.json`, 'utf8')).checkout : [], assets: [] };
try {
  for (const [width, height] of [[1280, 680], [1440, 900], [390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
    await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const [name, preview, phase] of [
      ['reveal', 'bf26-reveal', 'reveal'], ['live', 'bf26', 'active'],
    ]) {
      await page.goto(`${base}/black-friday?preview=${preview}`);
      await expect(page.locator('#promoState')).toHaveAttribute('data-phase', phase);
      await page.locator('.launch-notice').waitFor({ state: 'attached' });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await expect(page.locator('.bf-hero__deal')).toBeVisible();
      await expect(page.locator('.bf-offer__price')).toHaveText(['$79.99', '$59.98', '$23.99']);
      await expect(page.locator('.bf-live-customer-label')).toBeVisible();
      await expect(page.locator('.bf-live-customer-label')).toHaveText('Real DOCO Customer');
      const geometry = await page.evaluate(() => Object.fromEntries([
        '#bfTitle', '.bf-hero__price', '.bf-box--hero', '.bf-offer', '.bf-offer__image',
      ].map(selector => {
        const el = document.querySelector(selector), r = el.getBoundingClientRect(), s = getComputedStyle(el);
        return [selector, { width: r.width, height: r.height, fontSize: s.fontSize, lineHeight: s.lineHeight }];
      })));
      for (const [selector, previous] of Object.entries(baseline[width])) {
        for (const key of ['width', 'height']) assert.ok(Math.abs(geometry[selector][key] - previous[key]) < 1,
          `${name}/${width}: ${selector} ${key} preserved (${previous[key]} -> ${geometry[selector][key]})`);
        assert.equal(geometry[selector].fontSize, previous.fontSize, `${selector} font size unchanged`);
        assert.equal(geometry[selector].lineHeight, previous.lineHeight);
      }
      const order = await page.evaluate(() => ({
        offers: document.querySelector('.bf-hero').nextElementSibling.id,
        stage: document.getElementById('bfOffers').nextElementSibling.className,
        cardTop: document.querySelector('#bfOfferCards').getBoundingClientRect().top,
        videoTop: document.querySelector('.bf-box--hero').getBoundingClientRect().top,
        clockText: document.querySelector('#bfCountdownWrap').innerText,
        clockBottom: document.querySelector('#bfClockReadable').getBoundingClientRect().bottom,
        bannerTop: document.querySelector('.bf-edge').getBoundingClientRect().top,
      }));
      assert.equal(order.offers, 'bfOffers');
      assert.match(order.stage, /bf-live-stage/);
      assert.ok(order.clockBottom <= order.bannerTop, 'Compact countdown is not covered by the white banner');
      assert.ok(order.videoTop > order.cardTop);
      if (width === 1280) assert.ok(order.cardTop < height - 10, `${name}: offer cards visible on 1280×680 (${order.cardTop})`);
      assert.match(order.clockText, phase === 'active' ? /Ends in/i : /Starts in|Goes live in/i);
      assert.match(order.clockText, /\d+d.*\d+h.*\d+m.*\d+s/);
      for (const button of await page.locator('[data-add-offer]').all()) {
        await expect(button).toBeDisabled();
        if (phase === 'reveal') await expect(button).toHaveText('Unlocks Wed 12:00 AM ET');
      }
      assert.equal(await page.getByText('NO WATER. NO FUSS. JUST YOUR LINEUP.', { exact: true }).count(), 0);
      const clock = await page.evaluate(() => {
        const api = window.docoBF26, s = api.getState();
        return { actual: document.getElementById('bfClock').textContent,
          expected: api.formatCountdown(Date.parse(s.active ? s.endsAt : s.startsAt)) };
      });
      assert.equal(clock.actual, clock.expected);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      const file = `${out}/${name}-${width}x${height}.jpg`;
      await page.screenshot({ path: file, quality: 88, animations: 'disabled' });
      report.screenshots.push(file);
      report.states.push({ name, width, height, cardTop: order.cardTop, clock: order.clockText });
    }
    assert.deepEqual(errors, []);
    await context.close();
  }

  // Natural server phases use the same approved design without any preview parameter.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
  const page = await context.newPage();
  for (const [phase, now] of [['pre', BF26_REVEAL - 1], ['reveal', BF26_REVEAL + 1000],
    ['active', BF26_START + 1000], ['after', BF26_END + 1000]]) {
    await page.route('**/api/promo/bf26*', route => route.fulfill({ json: bf26State({ now }) }));
    await page.goto(`${base}/black-friday`);
    await page.waitForFunction(phase => window.docoBF26?.getState()?.phase === phase, phase);
    await expect(page.locator('.brand img').first()).toHaveAttribute('src', /logo-orange\.png$/);
    if (phase === 'pre' || phase === 'after') {
      await expect(page.locator('#bfOffers')).toBeHidden();
      await expect(page.locator('.bf-hero__deal')).toBeHidden();
    }
    if (phase === 'after') {
      await expect(page.locator('#bfEnded')).toBeVisible();
      await expect(page.locator('.bf-hero')).toBeHidden();
      await expect(page.locator('.bf-live-stage')).toBeHidden();
      await expect(page.locator('#bf26SiteCountdown')).toBeHidden();
    }
    await page.unroute('**/api/promo/bf26*');
  }
  await context.close();

  // Exercise each real picker -> bag -> hosted Stripe redirect with unpaid test sessions.
  for (const test of presentationOnly ? [] : [
    { offer: 'mix5', formula: 'sleep', boxes: 5, subtotal: 7999, shipping: 0 },
    { offer: 'buy2get1', formula: 'calm', boxes: 3, subtotal: 5998, shipping: 0 },
    { offer: 'single20', formula: 'multi', boxes: 1, subtotal: 2399, shipping: 599 },
  ]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
    const page = await context.newPage();
    await page.goto(`${base}/black-friday?preview=bf26`);
    await expect(page.locator('#promoState')).toHaveAttribute('data-phase', 'active');
    for (let n = 0; n < test.boxes; n++) await page.locator(
      `[data-picker="${test.offer}"] [data-formula="${test.formula}"] [data-step="1"]`).click();
    await page.locator(`[data-add-offer="${test.offer}"]`).click();
    await expect(page.locator('#bfBagCount')).toHaveText('1');
    await page.locator('#bfCheckout').click();
    await page.waitForURL('https://checkout.stripe.com/**', { timeout: 60000 });
    const id = page.url().match(/cs_test_[a-zA-Z0-9]+/)?.[0];
    assert.ok(id, 'Hosted session is sandbox only');
    sessions.add(id);
    const session = await stripe.checkout.sessions.retrieve(id);
    assert.equal(session.livemode, false);
    assert.equal(session.amount_total, test.subtotal + test.shipping);
    assert.equal(session.metadata.offer, test.offer);
    assert.equal(session.custom_fields.length, 0);
    const lines = await stripe.checkout.sessions.listLineItems(id);
    const shipping = lines.data.filter(l => l.description === 'US shipping').reduce((sum, l) => sum + l.amount_total, 0);
    assert.equal(shipping, test.shipping);
    assert.equal(lines.data.some(l => l.description === 'FREE Sample Pack'), test.offer === 'mix5');
    report.checkout.push({ offer: test.offer, subtotal: test.subtotal, shipping, total: session.amount_total, hostedStripeReached: true });
    await context.close();
  }

  for (const name of [
    ...['energy', 'calm', 'sleep', 'multivitamin'].map(n => `bf-box-${n}.webp`),
    'bf-hero-loop.mp4', 'bf-hero-poster.jpg',
    ...['ethan', 'amelia', 'pete'].flatMap(n => [`bf-testimonial-${n}.mp4`, `bf-testimonial-${n}-poster.jpg`]),
    ...['no-pills', 'no-water', 'pocket'].flatMap(n => [`bf26/card-${n}.mp4`, `bf26/card-${n}.jpg`]),
  ]) {
    execFileSync('git', ['ls-files', '--error-unmatch', `assets/${name}`], { stdio: 'pipe' });
    assert.deepEqual(await readFile(`assets/${name}`), await readFile(`dist/assets/${name}`));
    const response = await fetch(`${base}/assets/${name}`, name.endsWith('.mp4') ? { headers: { Range: 'bytes=0-99' } } : {});
    assert.equal(response.status, name.endsWith('.mp4') ? 206 : 200);
    report.assets.push(name);
  }
  await writeFile(`${out}/results.json`, JSON.stringify(report, null, 2));
  console.log('PASS approved design across natural and preview phases; six first-screen captures; sizes preserved');
  console.log('PASS 1280×680 offer cards visible; server countdown and exact schedule unchanged; pre/ended gating preserved');
  console.log('PASS actual hosted Stripe sandbox totals: $79.99, $59.98, $29.98 ($23.99 + $5.99); no payments submitted');
  console.log('PASS all 18 tracked media assets packaged byte-for-byte and served; MP4 range requests supported');
} finally {
  for (const id of sessions) {
    const session = await stripe.checkout.sessions.retrieve(id);
    if (session.status === 'open') await stripe.checkout.sessions.expire(id);
  }
  await browser.close();
  await pool.end();
}
