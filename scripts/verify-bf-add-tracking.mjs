import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const output = 'generated-artifacts/bf-add-tracking';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const report = [];
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: 'reduce' });
    await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
    // Keep the actual site bootstrap/adapter, capture its fbq queue without sending test analytics to Meta.
    await context.route('https://connect.facebook.net/**', route => route.fulfill({ contentType: 'application/javascript', body: '' }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/black-friday?preview=bf26');
    await expect(page.locator('[data-add-offer="mix5"]')).toHaveText('Pick 5 more');
    const events = () => page.evaluate(() => window.fbq.queue.filter(call => call[0] === 'track' && call[1] === 'AddToCart').map(call => call[2]));
    const expected = [];
    for (const [key, boxes, value] of [['mix5', 5, 79.99], ['buy2get1', 3, 59.98], ['single20', 1, 23.99]]) {
      const button = page.locator(`[data-add-offer="${key}"]`);
      await button.locator('..').click({ position: { x: 12, y: 12 } });
      assert.equal((await events()).length, expected.length, 'Incomplete picks must not track');
      const picker = page.locator(`[data-picker="${key}"]`);
      for (let i = 0; i < boxes; i++) await picker.locator('[data-formula="sleep"] [data-step="1"]').click();
      assert.equal((await events()).length, expected.length, 'Picking alone must not track');
      await button.click();
      expected.push({
        content_ids: key === 'mix5' ? ['sleep', 'sample'] : ['sleep'],
        content_type: 'product',
        content_name: { mix5: 'MIX & MATCH 5', buy2get1: 'BUY 2, GET 1 FREE', single20: '20% OFF ONE BOX' }[key],
        value, currency: 'USD'
      });
      assert.deepEqual(await events(), expected);
      await button.locator('..').click({ position: { x: 12, y: 12 } });
      assert.deepEqual(await events(), expected, 'Reset/disabled clicks must not duplicate');
    }
    await page.locator('#cartBtn').click();
    assert.deepEqual(await events(), expected, 'Opening the bag must not duplicate');
    await page.locator('.bf-bag__remove').first().click();
    assert.deepEqual(await events(), expected, 'Removing a deal must not emit AddToCart');
    for (const mode of ['bf26-reveal', 'bf26-pre']) {
      await page.goto(base + '/black-friday?preview=' + mode);
      if (mode === 'bf26-reveal') await expect(page.locator('[data-add-offer="mix5"]')).toHaveText('Unlocks Wed 12:00 AM ET');
      else await expect(page.locator('#bfOffers')).toBeHidden();
      assert.deepEqual(await events(), [], 'Non-live states must not emit AddToCart');
    }
    assert.deepEqual(errors, []);
    report.push({ width, events: expected, checks: 'Each successful add tracked exactly once; incomplete/reset clicks, bag navigation/removal, reveal and pre-reveal emit no AddToCart', metaDelivery: 'Actual fbq queue verified; external Meta library intentionally blocked to avoid test analytics' });
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(`${output}/results.json`, JSON.stringify(report, null, 2));
}
console.log(JSON.stringify(report, null, 2));
