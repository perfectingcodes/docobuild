import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { stripe } from '../server/stripe.mjs';
import { mix4PackingDetails } from '../server/mix4.mjs';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const dir = 'generated-artifacts/mix4';
await mkdir(dir, { recursive: true });
const reused = process.argv.includes('--reuse-session')
  ? JSON.parse(await readFile(`${dir}/verification.json`, 'utf8')).checkout : null;
const readiness = await (await fetch(base + '/api/commerce')).json();
assert.equal(readiness.testMode, true, 'Refusing live checkout tests');
assert.equal(readiness.enabled, true);
for (const file of ['black-friday.html', 'js/black-friday.js', 'js/bf26-redesign.js', 'js/bf26-site.js',
  'css/bf26-redesign.css', 'css/black-friday.css', 'server/bf26.mjs', 'server/bf26-checkout.mjs']) {
  assert.equal(await readFile(file, 'utf8'), execFileSync('git', ['show', `HEAD:${file}`], { encoding: 'utf8' }), file + ' changed');
}
const original = execFileSync('git', ['show', 'a7147c8:index.html'], { encoding: 'utf8' });
const media = text => text.slice(text.indexOf('    <div class="hero__media">'), text.indexOf('</section>', text.indexOf('    <div class="hero__media">')));
const homepage = await (await fetch(base)).text();
assert.equal(media(homepage), media(original), 'Original hero media must be exact');
assert.ok(!homepage.includes('hero-box-stage'));
assert.ok(!homepage.includes('Variety Pack'));
assert.ok(homepage.includes('MEET THE LINEUP.'));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
let captured;
const report = { checks: [], screenshots: [], checkout: null };
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    await context.addInitScript(() => { localStorage.setItem('doco_popup', '1'); });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.locator('.pcard__pouch').first().waitFor({ state: 'attached' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${dir}/hero-${viewport.width}.jpg` });
    const card = page.locator('.pcard').first();
    await card.scrollIntoViewIfNeeded();
    await card.hover();
    await card.locator('a').first().focus();
    assert.equal(await card.locator('.pcard__photo').evaluate(el => getComputedStyle(el).display), 'none');
    assert.equal(await card.locator('.pcard__pouch').evaluate(el => getComputedStyle(el).opacity), '1');
    await page.locator('.lineup').first().evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 95));
    await page.screenshot({ path: `${dir}/pick-your-edge-${viewport.width}.jpg` });
    assert.equal(await page.locator('video').count(), 0);
    await page.goto(base + '/product?sku=stack&utm_source=mix4-test');
    assert.ok(page.url().includes('sku=mix-match-4'));
    await page.locator('[data-mix-total]').waitFor();
    assert.equal(await page.locator('#pdp h1').textContent(), 'Mix & Match 4');
    const add = page.locator('#pdp [data-add="stack"]');
    assert.equal(await add.isDisabled(), true);
    await page.getByRole('button', { name: 'Add Sleep', exact: true }).click({ clickCount: 2 });
    await page.getByRole('button', { name: 'Add Sports Energy', exact: true }).click();
    assert.equal(await add.isDisabled(), true);
    await page.getByRole('button', { name: 'Add Sports Energy', exact: true }).click();
    assert.equal(await add.isDisabled(), false);
    assert.equal(await page.locator('[data-mix-total]').textContent(), '4 / 4 boxes');
    assert.equal(await page.getByRole('button', { name: 'Add Multivitamin', exact: true }).isDisabled(), true);
    await page.getByRole('button', { name: 'Remove Sleep', exact: true }).click();
    assert.equal(await add.isDisabled(), true);
    await page.getByRole('button', { name: 'Add Sleep', exact: true }).click();
    await page.locator('.mix4-picker').evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 145));
    await page.screenshot({ path: `${dir}/picker-${viewport.width}.jpg` });
    await add.click();
    let stored = await page.evaluate(() => JSON.parse(localStorage.getItem('doco_cart')));
    assert.deepEqual(stored[0], { sku: 'stack', mode: 'once', qty: 1, mix: { sleep: 2, sport: 2 } });
    await page.locator('#cartBtn').click();
    assert.match(await page.locator('.line__mix').textContent(), /2x Sleep, 2x Sports Energy/);
    await page.screenshot({ path: `${dir}/bag-${viewport.width}.jpg` });
    await page.route('**/api/create-checkout-session', async route => {
      captured = route.request().postDataJSON();
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Payload captured by preview test' }) });
    });
    await Promise.all([page.waitForResponse('**/api/create-checkout-session'), page.locator('#checkoutBtn').click()]);
    assert.deepEqual(captured.items, stored);
    await page.unroute('**/api/create-checkout-session');
    // Reload verifies the choice persists, then add a different mix as its own line.
    await page.goto(base + '/product?sku=mix-match-4&mode=sub');
    await page.locator('[data-mix-total]').waitFor();
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Add Calm + Stress', exact: true }).click();
    await page.locator('#pdp [data-add="stack"]').click();
    stored = await page.evaluate(() => JSON.parse(localStorage.getItem('doco_cart')));
    assert.equal(stored.length, 2);
    assert.equal(stored[1].mode, 'sub');
    assert.deepEqual(stored[1].mix, { calm: 4 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(errors, []);
    report.checks.push(`${viewport.width}px: static sachets, exact-four gating, repeats, bag contents, checkout payload, persistence, separate mixes and monthly option passed`);
    for (const section of ['hero', 'pick-your-edge', 'picker', 'bag']) report.screenshots.push(`${section}-${viewport.width}.jpg`);
    await context.close();
  }
  const post = items => fetch(base + '/api/create-checkout-session', {
    method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({ items }),
  });
  for (const mix of [undefined, { sleep: 3 }, { sleep: 5 }, { fake: 4 }, { sleep: -1, sport: 5 }]) {
    assert.equal((await post([{ sku: 'stack', mode: 'once', qty: 1, mix }])).status, 400);
  }
  const items = [{ sku: 'stack', mode: 'once', qty: 1, mix: { sleep: 2, sport: 2 } }];
  let result;
  if (reused) {
    const existing = await stripe.checkout.sessions.retrieve(reused.id);
    assert.equal(existing.livemode, false);
    result = { url: existing.url };
  } else {
    const response = await post(items);
    result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result));
  }
  const id = result.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
  assert.ok(id, 'Sandbox session required');
  const session = await stripe.checkout.sessions.retrieve(id, { expand: ['line_items'] });
  assert.equal(session.livemode, false);
  assert.equal(session.amount_total, 7999);
  assert.equal(session.line_items.data.length, 1, 'No shipping line');
  assert.equal(session.line_items.data[0].description, 'Mix & Match 4');
  assert.equal(session.line_items.data[0].price.unit_amount, 7999);
  assert.deepEqual(JSON.parse(session.metadata.mix4_0).mix, items[0].mix);
  assert.match(session.custom_text.submit.message, /2x Sleep, 2x Sports Energy/);
  const hosted = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  await hosted.goto(result.url);
  await hosted.getByText('Mix & Match 4', { exact: true }).first().waitFor({ timeout: 45000 });
  await hosted.screenshot({ path: `${dir}/stripe-test-checkout.jpg`, fullPage: true });
  report.checkout = { id, livemode: session.livemode, status: session.status, total: session.amount_total / 100,
    shipping: 0, description: session.line_items.data[0].description, price: session.line_items.data[0].price.id,
    metadata: session.metadata, packing: mix4PackingDetails(session) };
  report.checks.push('Actual sandbox Checkout session contains the chosen mix, correct existing price and no shipping charge');
  await writeFile(`${dir}/verification.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally { await browser.close(); }
