import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const dir = 'generated-artifacts/mix4-subscription';
await mkdir(dir, { recursive: true });
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const report = { ui: [], blackFriday: {} };
const hash = data => createHash('sha256').update(data).digest('hex');
const published = await (await fetch('https://docostrips.com/black-friday')).text();
const local = await readFile('dist/black-friday.html', 'utf8');
const normalized = published.replace(/<script\b[^>]*src="https:\/\/i\.replit\.com\/script\.js"[^>]*><\/script>/g, '');
assert.equal(normalized, local, 'Black Friday application-authored HTML differs from published');
report.blackFriday = { rawByteIdentical: published === local, normalizedByteIdentical: normalized === local,
  exception: 'Production injects the Replit website analytics script immediately before </body>',
  localSha256: hash(local), publishedSha256: hash(published), normalizedPublishedSha256: hash(normalized), assets: [] };
const assets = [...new Set([...published.matchAll(/(?:src|href)="(\/?(?:css|js)\/[^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)].map(match => match[1]))];
await Promise.all(assets.map(async asset => {
  const path = asset.split('?')[0].replace(/^\//, '');
  const remote = Buffer.from(await (await fetch(new URL(asset, 'https://docostrips.com/'))).arrayBuffer());
  const current = await readFile('dist/' + path);
  const identical = remote.equals(current);
  const dedicated = /bf26|black-friday/.test(path);
  if (dedicated) assert.equal(identical, true, 'Campaign asset differs: ' + path);
  report.blackFriday.assets.push({ path, identical, dedicated });
}));
if (process.argv.includes('--assets-only')) {
  const previous = JSON.parse(await readFile(`${dir}/followup-report.json`, 'utf8'));
  report.ui = previous.ui;
  await writeFile(`${dir}/followup-report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.blackFriday, null, 2));
  process.exit(0);
}
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
    await context.addInitScript(() => { localStorage.setItem('doco_popup', '1'); });
    const page = await context.newPage();
    await page.goto(base + '/product?sku=mix-match-4');
    const notice = page.locator('.pdp__renewal');
    await notice.waitFor({ state: 'attached' });
    assert.equal(await notice.isVisible(), false, 'One-time renewal notice must be hidden');
    await page.locator('#pdp .mode__opt[data-mode="sub"]').click();
    assert.equal(await notice.isVisible(), true);
    await page.screenshot({ path: `${dir}/subscribe-${mobile ? 'mobile' : 'desktop'}.jpg` });
    await page.locator('#pdp .mode__opt[data-mode="once"]').click();
    assert.equal(await notice.isVisible(), false);
    await page.screenshot({ path: `${dir}/one-time-${mobile ? 'mobile' : 'desktop'}.jpg` });
    await page.goto(base);
    const card = page.locator('.pcard').first();
    await card.waitFor({ state: 'attached' });
    await card.scrollIntoViewIfNeeded();
    const pouch = card.locator('.pcard__pouch');
    await pouch.waitFor({ state: 'visible' });
    const source = await pouch.getAttribute('src');
    const check = async () => {
      assert.equal(await pouch.getAttribute('src'), source);
      assert.equal(await pouch.evaluate(el => getComputedStyle(el).opacity), '1');
      assert.equal(await card.locator('.pcard__photo').evaluate(el => getComputedStyle(el).display), 'none');
    };
    await check();
    if (mobile) {
      await card.locator('.pcard__media').evaluate(el => el.addEventListener('click', event => event.preventDefault()));
      await card.locator('.pcard__media').tap();
    } else {
      await card.hover();
      await card.locator('.pcard__media').focus();
    }
    await check();
    await page.screenshot({ path: `${dir}/static-sachets-${mobile ? 'mobile' : 'desktop'}.jpg` });
    report.ui.push({ viewport: mobile ? '390x844 touch' : '1440x900 desktop', renewalNotice: 'hidden on one-time; visible on subscription',
      sachets: 'same visible sachet before and after hover/focus or touch tap; photo layer hidden' });
    await context.close();
  }
} finally { await browser.close(); }
await writeFile(`${dir}/followup-report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
