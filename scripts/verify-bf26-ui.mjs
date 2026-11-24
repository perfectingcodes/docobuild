import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
  await context.addInitScript(() => localStorage.setItem('doco_popup', 'done'));
  const page = await context.newPage();
  async function assertAlignedSelectors() {
    const positions = await page.locator('.bf-offer__body').evaluateAll(nodes => nodes.map(body => {
      const scale = body.getBoundingClientRect().width / body.offsetWidth;
      const top = body.querySelector('.bf-picker').getBoundingClientRect().top;
      const rows = Array.from({ length: 4 }, (_, i) =>
        (body.querySelector(`.bf-formula:nth-of-type(${i + 1})`).getBoundingClientRect().top - top) / scale);
      const add = body.querySelector('[data-add-offer]').getBoundingClientRect();
      return [...rows, (body.getBoundingClientRect().bottom - add.bottom) / scale];
    }));
    for (const position of positions) for (let i = 0; i < position.length; i++) {
      assert.ok(Math.abs(position[i] - positions[0][i]) < 2, 'Stepper spacing and Add-button bottom insets stay consistent');
    }
  }
  async function assertFooterPadding() {
    const footer = await page.locator('.footer').evaluate(node => {
      const container = node.querySelector('.container:not(.footer__bottom)');
      const lower = node.querySelector('.footer__bottom');
      const expectedLeft = container.getBoundingClientRect().left + parseFloat(getComputedStyle(container).paddingLeft);
      const expectedRight = container.getBoundingClientRect().right - parseFloat(getComputedStyle(container).paddingRight);
      return { expectedLeft, expectedRight, paragraphs: [...lower.querySelectorAll('p')].map(p => {
        const range = document.createRange(); range.selectNodeContents(p);
        const rects = [...range.getClientRects()];
        return { left: Math.min(...rects.map(r => r.left)), right: Math.max(...rects.map(r => r.right)) };
      }) };
    });
    for (const p of footer.paragraphs) {
      assert.ok(p.left >= footer.expectedLeft - 1, 'Footer text shares the main container left padding');
      assert.ok(p.right <= footer.expectedRight + 1, 'Footer text stays inside the container right padding');
    }
  }
  for (const [preview, subtitle, direction] of [
    ['bf26-pre', 'Deals revealed Tuesday, Nov 24', 'starts'],
    ['bf26-reveal', 'Deals unlock Wed, Nov 25 at 12:00 AM ET', 'starts'],
    ['bf26', 'Sale ends Mon, Nov 30 at 11:59 PM ET', 'ends'],
  ]) {
    await page.goto(base + '/black-friday?preview=' + preview);
    await expect(page.locator('.bf-countdown__note')).toHaveText(subtitle);
    assert.deepEqual(await page.locator('#bfCountdownWrap .bf-countdown__units span').allTextContents(), ['DAYS', 'HRS', 'MIN', 'SEC']);
    await expect(page.locator('#bf26SiteCountdown')).toHaveText(
      new RegExp(`^Black Friday ${direction} in \\d+d \\d+h \\d+m \\d+s${direction === 'ends' ? ' — Shop the deals' : ''}$`));
  }
  console.log('PASS state-specific subtitles, large countdown unit labels, and readable top-bar time units');
  await page.goto(base + '/black-friday?preview=bf26');
  await expect(page.locator('#bfOffers')).toBeVisible();
  await page.locator('#bfOfferCards').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('.bf-offer__image img')]
    .every(image => image.complete && image.naturalWidth > 0));
  const cards = await page.locator('.bf-offer').evaluateAll(nodes => nodes.map(n => {
    const box = n.getBoundingClientRect(), frame = n.querySelector('.bf-offer__image');
    const image = frame.querySelector('img'), rect = frame.getBoundingClientRect();
    return { x: box.x, width: box.width, height: box.height, frameWidth: rect.width, frameHeight: rect.height,
      fit: getComputedStyle(image).objectFit, radius: getComputedStyle(n).borderRadius, loaded: image.complete && image.naturalWidth > 0 };
  }));
  assert.equal(cards.length, 3);
  await assertAlignedSelectors();
  await assertFooterPadding();
  for (const c of cards) {
    assert.ok(c.height > 0 && c.frameWidth > 0 && c.frameHeight > 0);
    assert.ok(cards[0].width >= c.width - 1, 'Best-value card is visually dominant');
    assert.equal(c.fit, 'contain');
    assert.notEqual(c.radius, '0px');
    assert.equal(c.loaded, true);
  }
  const hero = await page.locator('.bf-hero').boundingBox();
  await page.locator('#bfOffers').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'generated-artifacts/bf26-v2-offers-desktop.jpg' });
  assert.ok(hero.height > 0);
  async function choose(offer, sku, quantity) {
    const picker = page.locator(`[data-picker="${offer}"]`);
    for (let i = 0; i < quantity; i++) await picker.locator(`[data-formula="${sku}"] [data-step="1"]`).click();
    await page.locator(`[data-add-offer="${offer}"]`).click();
  }
  await choose('mix5', 'sleep', 5);
  await choose('mix5', 'calm', 5);
  await expect(page.locator('.bf-bag__row')).toHaveCount(2);
  await expect(page.locator('.bf-bag__row').nth(0)).toContainText('5 Sleep');
  await expect(page.locator('.bf-bag__row').nth(1)).toContainText('5 Calm + Stress');
  await page.locator('.bf-bag__row').first().getByRole('button', { name: /^Add / }).click();
  await expect(page.locator('#bfBagCount')).toHaveText('3');
  for (const button of await page.locator('.bf-bag__row').getByRole('button', { name: /^Add / }).all()) await expect(button).toBeDisabled();
  const requests = [];
  await page.route('**/api/create-checkout-session', async route => {
    requests.push({ key: route.request().headers()['idempotency-key'], payload: route.request().postDataJSON() });
    await route.fulfill({ status: 503, json: { error: 'Simulated network retry check' } });
  });
  await page.locator('#bfCheckout').click();
  await expect(page.locator('#checkoutMessage')).toHaveText('Simulated network retry check');
  await page.locator('#bfCheckout').click();
  await expect.poll(() => requests.length).toBe(2);
  assert.equal(requests[0].key, requests[1].key, 'Unchanged retry retains idempotency');
  assert.equal(requests[0].payload.offers.reduce((sum, o) => sum + o.quantity, 0), 3);
  assert.deepEqual(requests[0].payload.offers.map(o => o.formulas.sleep), [5, 0]);
  await expect(page.locator('#bfCheckout')).toBeEnabled();
  await page.locator('.bf-bag__row').nth(1).locator('.bf-bag__remove').click();
  await page.locator('#bfCheckout').click();
  await expect.poll(() => requests.length).toBe(3);
  assert.notEqual(requests[2].key, requests[1].key, 'Changing the bag creates a new idempotency key');
  await expect(page.locator('#bfCheckout')).toBeEnabled();
  await choose('buy2get1', 'sport', 3);
  await choose('single20', 'multi', 1);
  await page.locator('#bfCheckout').click();
  await expect.poll(() => requests.length).toBe(4);
  assert.deepEqual(requests[3].payload.offers.map(o => o.offer), ['mix5', 'buy2get1', 'single20']);
  console.log('PASS dominant best-value card, contained box art, multiple formula mixes, aggregate limits, multi-offer bag and retry safety');
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await assertAlignedSelectors();
    await assertFooterPadding();
    const frames = await page.locator('.bf-offer__image').evaluateAll(nodes => nodes.map(n => {
      const r = n.getBoundingClientRect(); return r.width / r.height;
    }));
    for (const ratio of frames) assert.ok(Number.isFinite(ratio) && ratio > 0, `${width}px box-art frames remain visible`);
  }
  await page.locator('.bf-offer').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'generated-artifacts/bf26-v2-offer-mobile.jpg' });
  await page.locator('#bfCountdownWrap').screenshot({ path: 'generated-artifacts/bf26-countdown-mobile.jpg' });
  await page.locator('.footer__bottom').screenshot({ path: 'generated-artifacts/bf26-footer-mobile.jpg' });
  for (const path of ['/shop', '/product?sku=sample']) {
    await page.goto(base + path);
    await expect(page.locator('.footer__legal')).toBeAttached();
    await assertFooterPadding();
  }
  console.log('PASS desktop, tablet, 390px and 320px card alignment, footer padding, framing and overflow checks');
  await page.route('**/api/promo/bf26*', route => route.fulfill({ json: {
    phase: 'after', active: false, preview: false, serverNow: Date.parse('2026-12-01T05:00:01Z'),
    startsAt: '2026-11-25T05:00:00Z', endsAt: '2026-12-01T05:00:00Z', revealsAt: '2026-11-24T13:00:00Z',
  } }));
  await page.goto(base + '/black-friday');
  await expect(page.locator('.bf-hero')).toBeHidden();
  await expect(page.locator('#bfEnded')).toBeVisible();
  await expect(page.locator('#bfOffers')).toBeHidden();
  await expect(page.locator('#bfCountdownWrap')).toBeHidden();
  await expect(page.locator('#bf26SiteCountdown')).toBeHidden();
  await expect(page.locator('.launch-notice')).toBeVisible();
  console.log('PASS the expired page removes the offer hero and restores normal navigation');
} finally { await browser.close(); }
