// Three actual sandbox payments and six actual transactional emails to the
// previously approved test inbox. Never use production credentials.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { stripe, pool } from '../server/stripe.mjs';
import { initializeMailer, resendSend, resendConnected } from '../server/mailer.mjs';
import { createStudio } from '../server/studio.mjs';

assert.notEqual(process.env.NODE_ENV, 'production');
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const ready = await (await fetch(`${base}/api/commerce`)).json();
assert.equal(ready.testMode, true);
assert.equal(ready.enabled, true);
assert.equal(await initializeMailer(), true);
const open = new Set(), mail = [], pixels = [], results = [];
const cases = [
  { offer: 'mix5', formulas: { sleep: 2, sport: 1, calm: 1, multi: 1 }, subtotal: 7999, shipping: 0, sample: true,
    name: 'MIX & MATCH 5', packing: ['2 × Sleep', '1 × Sports Energy', '1 × Calm + Stress', '1 × Multivitamin'] },
  { offer: 'buy2get1', formulas: { sport: 1, calm: 2 }, subtotal: 5998, shipping: 0, sample: false,
    name: 'BUY 2, GET 1 FREE', packing: ['1 × Sports Energy', '2 × Calm + Stress'] },
  { offer: 'single20', formulas: { multi: 1 }, subtotal: 2399, shipping: 599, sample: false,
    name: '20% OFF ONE BOX', packing: ['1 × Multivitamin'] },
];
let currentCase;
const studio = createStudio({ pool, stripe, mailConnected: resendConnected, sendEmail: async message => {
  assert.equal(message.to, 'joyce@docostrips.com');
  assert.equal(message.from, 'DOCO <joyce@docostrips.com>');
  for (const phrase of [currentCase.name, ...currentCase.packing]) assert.ok(message.text.includes(phrase), phrase);
  assert.equal(message.text.includes('FREE Sample Pack'), currentCase.sample);
  const id = await resendSend(message);
  mail.push({ subject: message.subject, providerId: id, offer: currentCase.offer, packingConfirmed: true });
  return id;
} });
async function post(body) {
  const r = await fetch(`${base}/api/create-checkout-session`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, 'Idempotency-Key': randomUUID() },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (r.ok) {
    const id = data.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
    assert.ok(id, 'Refuse anything except sandbox checkout');
    open.add(id);
    return { status: r.status, data, session: await stripe.checkout.sessions.retrieve(id) };
  }
  return { status: r.status, data };
}
const selection = (offer, formulas, quantity = 1) => ({ offer, formulas, quantity });
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
async function context(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  await ctx.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
  await ctx.exposeFunction('captureDocoPixel', args => pixels.push(args));
  await ctx.addInitScript(() => {
    window.fbq = (...args) => { window.captureDocoPixel(args); };
    localStorage.setItem('doco_popup', 'done');
  });
  return ctx;
}
try {
  for (const preview of [undefined, 'bf26-pre', 'bf26-reveal']) {
    const invalid = await post({ offers: [selection('mix5', { sleep: 5 })], preview });
    assert.equal(invalid.status, 400, 'Outside-window or disabled preview cannot buy sale offers');
    assert.match(invalid.data.error, /closed/);
  }
  for (const offers of [
    [selection('mix5', { sleep: 4 })], [selection('buy2get1', { sport: 4 })],
    [selection('single20', { sleep: 1, calm: 1 })], [selection('single20', { invalid: 1 })],
    [selection('single20', { sleep: 1 }, 4)],
    [selection('single20', { sleep: 1 }, 2), selection('single20', { multi: 1 }, 2)],
  ]) assert.equal((await post({ offers, preview: 'bf26' })).status, 400);
  for (const mode of ['once', 'sub']) {
    const normal = await post({ items: [{ sku: 'stack', mode, qty: 1 }], preview: 'bf26' });
    assert.equal(normal.status, 200);
    assert.equal(normal.session.amount_total, mode === 'once' ? 7999 : 7199);
    assert.equal(normal.session.custom_fields.length, 0, 'Removed legacy dropdown is absent even during preview');
    assert.equal(normal.session.metadata.promo, undefined);
  }
  const mixed = await post({ offers: [selection('single20', { sleep: 1 })], items: [{ sku: 'multi', mode: 'sub', qty: 1 }], preview: 'bf26' });
  assert.equal(mixed.status, 400);
  console.log('PASS server rejects invalid selections and closed sale; regular prices/subscriptions retain normal checkout');

  const clockContext = await context();
  await clockContext.addInitScript(() => { Date.now = () => 4102444800000; });
  const clockPage = await clockContext.newPage();
  for (const [preview, phase, visible] of [['bf26-pre', 'pre', false], ['bf26-reveal', 'reveal', true], ['bf26', 'active', true]]) {
    await clockPage.goto(`${base}/black-friday?preview=${preview}`);
    await clockPage.waitForFunction(() => window.docoBF26?.getState());
    await expect(clockPage.locator('#bf26SiteCountdown')).toBeVisible();
    await expect(clockPage.locator('#bfOffers')).toBeVisible({ visible });
    const proof = await clockPage.evaluate(() => {
      const api = window.docoBF26, state = api.getState();
      return { state, time: api.now(), clock: document.querySelector('#bfClock').textContent,
        expected: api.formatCountdown(Date.parse(state.active ? state.endsAt : state.startsAt)),
        bar: document.querySelector('#bf26SiteCountdown').textContent };
    });
    assert.equal(proof.state.phase, phase);
    assert.equal(proof.clock, proof.expected);
    assert.ok(Math.abs(proof.time - proof.state.serverNow) < 15000, 'Device Date.now cannot change the server clock');
    assert.match(proof.clock, /^\d{2}:\d{2}:\d{2}:\d{2}$/);
    if (phase === 'pre') await expect(clockPage.locator('#bfPreMessage')).toContainText('Deals revealed Tuesday');
    if (phase === 'reveal') for (const button of await clockPage.locator('[data-add-offer]').all()) {
      await expect(button).toBeDisabled(); await expect(button).toHaveText('Unlocks Wed 12:00 AM ET');
    }
    if (phase === 'active') assert.match(proof.bar, /ends in .*Shop the deals/);
    else assert.match(proof.bar, /starts in/);
  }
  // Check injected clock on pages that do not share main.js as well.
  for (const path of ['/', '/shop', '/product?sku=stack', '/thanks', '/creators', '/admin', '/not-a-page']) {
    await clockPage.goto(base + path);
    await expect(clockPage.locator('#bf26SiteCountdown')).toBeVisible();
    await expect(clockPage.locator('#bf26SiteCountdown')).toContainText('Black Friday starts in');
  }
  console.log('PASS pre-reveal, Tuesday reveal, live countdowns, device clock independence, and all-page countdown injection');
  await clockContext.close();

  for (const test of cases) {
    currentCase = test;
    const ctx = await context(), page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(`${base}/black-friday?preview=bf26&utm_source=instagram&utm_campaign=bf26-v2-test`);
    await expect(page.locator('#bfOffers')).toBeVisible();
    const picker = page.locator(`[data-picker="${test.offer}"]`);
    for (const [sku, quantity] of Object.entries(test.formulas)) {
      for (let i = 0; i < quantity; i++) await picker.locator(`[data-formula="${sku}"] [data-step="1"]`).click();
    }
    await page.locator(`[data-add-offer="${test.offer}"]`).click();
    await expect(page.locator('#bfBagCount')).toHaveText('1');
    if (test.offer === 'mix5') await page.screenshot({ path: 'generated-artifacts/bf26-v2-mobile.jpg', fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'No horizontal overflow on 390px phone');
    await page.locator('#bfCheckout').click();
    await page.waitForURL('https://checkout.stripe.com/**');
    const id = page.url().match(/cs_test_[a-zA-Z0-9]+/)?.[0];
    assert.ok(id); open.add(id);
    const s = await stripe.checkout.sessions.retrieve(id);
    assert.equal(s.livemode, false);
    assert.equal(s.amount_total, test.subtotal + test.shipping);
    assert.equal(s.custom_fields.length, 0);
    assert.equal(s.metadata.promo, 'bf26');
    assert.equal(s.metadata.offer, test.offer);
    assert.equal(s.metadata.utm_source, 'instagram');
    const lines = await stripe.checkout.sessions.listLineItems(id);
    assert.equal(lines.data.filter(l => l.description === 'US shipping').reduce((sum, l) => sum + l.amount_total, 0), test.shipping);
    assert.equal(lines.data.some(l => l.description === 'FREE Sample Pack'), test.sample);
    const form = page.frameLocator('iframe[src*="elements-inner-habanero"]');
    await form.locator('[name="email"]').fill('joyce@docostrips.com');
    await form.locator('#shippingAddress-nameInput').fill('DOCO BF26 Sandbox Test');
    await form.locator('#shippingAddress-addressLine1Input').fill('123 Test Street');
    await form.locator('#shippingAddress-localityInput').fill('New York');
    await form.locator('#shippingAddress-postalCodeInput').fill('10001');
    await form.locator('#shippingAddress-administrativeAreaInput').selectOption('NY');
    await form.locator('#shippingAddress-phoneInput').fill('2015550123');
    await form.getByText('Card', { exact: true }).click();
    await form.locator('[name="number"]').fill('4242424242424242');
    await form.locator('[name="expiry"]').fill(`12${String(new Date().getFullYear() + 3).slice(-2)}`);
    await form.locator('[name="cvc"]').fill('123');
    if (await form.locator('[name="linkOptIn"]').count()) await form.locator('[name="linkOptIn"]').uncheck();
    assert.equal((await stripe.checkout.sessions.retrieve(id)).livemode, false);
    await form.getByRole('button', { name: 'Pay', exact: true }).click();
    await page.waitForURL(u => u.origin === new URL(base).origin && ['/thanks', '/thanks.html'].includes(u.pathname), { timeout: 90000 });
    await expect(page.locator('.thanks .eyebrow')).toHaveText('Test payment confirmed', { timeout: 30000 });
    const paid = await stripe.checkout.sessions.retrieve(id);
    assert.equal(paid.payment_status, 'paid');
    const events = await stripe.events.list({ type: 'checkout.session.completed', created: { gte: s.created - 5 }, limit: 100 });
    const completed = events.data.find(e => e.data.object.id === id);
    assert.ok(completed);
    // Workspace previews are not reliable public webhook destinations.
    // Relay the authenticated, real Stripe event into the same email handler.
    const before = mail.length;
    await studio.onStripeEvent(completed);
    assert.equal(mail.length - before, 2);
    await studio.onStripeEvent(completed);
    assert.equal(mail.length - before, 2, 'Event replay must not resend either email');
    await page.reload();
    await expect(page.locator('.thanks .eyebrow')).toHaveText('Test payment confirmed', { timeout: 30000 });
    const purchase = pixels.filter(e => e[1] === 'Purchase' && e[3]?.eventID === id);
    assert.equal(purchase.length, 1);
    assert.equal(purchase[0][2].value, (test.subtotal + test.shipping) / 100);
    assert.deepEqual(pageErrors, []);
    results.push({ offer: test.offer, sessionId: id, total: paid.amount_total / 100, shipping: test.shipping / 100,
      emails: mail.slice(before), purchaseCountIncludingRefresh: purchase.length });
    console.log(`PASS ${test.name}: paid $${(paid.amount_total / 100).toFixed(2)} sandbox; correct packing in both real Resend sends; one Purchase on refresh`);
    await ctx.close();
  }

  // Synthetic after-state UI only; real date boundaries are unit tested.
  const after = await context(), page = await after.newPage();
  await page.route('**/api/promo/bf26*', route => route.fulfill({ json: {
    phase: 'after', active: false, preview: false, serverNow: Date.parse('2026-12-01T05:00:01Z'),
    startsAt: '2026-11-25T05:00:00Z', endsAt: '2026-12-01T05:00:00Z', revealsAt: '2026-11-24T13:00:00Z',
  } }));
  await page.goto(base + '/black-friday');
  await expect(page.locator('#bfEnded')).toBeVisible();
  await expect(page.locator('#bfOffers')).toBeHidden();
  await expect(page.locator('#bfCountdownWrap')).toBeHidden();
  await expect(page.locator('#bf26SiteCountdown')).toBeHidden();
  await page.goto(base + '/product?sku=stack');
  await expect(page.locator('.pdp__info h1')).toContainText('Variety Pack');
  await expect(page.locator('.bf26-product-banner')).toHaveCount(0);
  await expect(page.locator('#bf26SiteCountdown')).toBeHidden();
  await expect(page.locator('.launch-notice')).toBeVisible();
  await after.close();
  await writeFile('generated-artifacts/bf26-v2-results.json', JSON.stringify({ results,
    emailTransport: 'Real Resend sends; genuine authenticated Stripe events relayed into handler, not HTTP webhook delivery' }, null, 2));
  console.log('PASS after-sale reversion; six real Resend emails accepted; no live charges');
} finally {
  for (const id of open) {
    const s = await stripe.checkout.sessions.retrieve(id);
    if (!s.livemode && s.status === 'open') await stripe.checkout.sessions.expire(id);
  }
  await browser.close();
  await pool.end();
}
