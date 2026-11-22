import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
  const home = await context.newPage();
  const product = await context.newPage();
  await home.goto(base);
  for (const sku of ['multi', 'sport', 'calm', 'sleep']) {
    const rows = await home.locator(`.slide[data-sku=${sku}] .slide__inside li`)
      .evaluateAll(els => els.map(e => [e.querySelector('b').textContent, e.querySelector('i').textContent]));
    await product.goto(`${base}/product?sku=${sku}`);
    await expect(product.locator('#pdp .facts')).toHaveCount(1);
    const facts = await product.locator('#pdp .facts tbody tr')
      .evaluateAll(els => els.map(e => [e.querySelector('th').textContent, e.querySelector('td').textContent]));
    assert.deepEqual(rows, facts, `${sku}: homepage matches rendered Supplement Facts exactly`);
    console.log(`PASS ${sku}: all ${rows.length} ingredient names and amounts match`);
  }
  for (const [width, height] of [[320, 568], [390, 660], [390, 844], [768, 900], [1440, 1000]]) {
    await home.setViewportSize({ width, height });
    assert.equal(await home.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    for (const sku of ['multi', 'sport', 'calm', 'sleep']) {
      const list = home.locator(`.slide[data-sku=${sku}] .slide__inside ul`);
      const result = await list.evaluate(el => {
        el.scrollTop = el.scrollHeight;
        const last = el.lastElementChild.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return {
          shown: getComputedStyle(el.parentElement).display !== 'none',
          hiddenRows: [...el.children].some(li => getComputedStyle(li).display === 'none'),
          horizontalOverflow: el.scrollWidth > el.clientWidth + 1,
          lastAccessible: last.bottom <= box.bottom + 1 && last.top >= box.top - 1,
          focusable: el.tabIndex === 0,
        };
      });
      assert.deepEqual(result, {
        shown: true, hiddenRows: false, horizontalOverflow: false, lastAccessible: true, focusable: true,
      }, `${sku}: complete list accessible at ${width}×${height}`);
    }
  }
  console.log('PASS full ingredient lists accessible on short phones, standard phones, tablet and desktop');
} finally {
  await browser.close();
}
