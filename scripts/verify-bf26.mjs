// Explicit real sandbox payment + two real Resend sends to the approved test inbox.
// Never run against a production workflow or credentials.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { stripe, pool } from '../server/stripe.mjs';
import { initializeMailer, resendSend, resendConnected } from '../server/mailer.mjs';
import { createStudio } from '../server/studio.mjs';

assert.notEqual(process.env.NODE_ENV, 'production');
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const sent = [], eventsSeen = [], openSessions = new Set();
const ready = await (await fetch(`${base}/api/commerce`)).json();
assert.equal(ready.testMode, true);
assert.equal(ready.enabled, true);
assert.equal(await initializeMailer(), true);
const studio = createStudio({
  pool, stripe, mailConnected: resendConnected,
  sendEmail: async mail => {
    assert.equal(mail.to, 'joyce@docostrips.com');
    assert.equal(mail.from, 'DOCO <joyce@docostrips.com>');
    assert.ok(mail.text.includes('BF26: + 1 free Sleep + 1 Sample Pack'));
    assert.ok(mail.html.includes('BF26: + 1 free Sleep + 1 Sample Pack'));
    const providerId = await resendSend(mail);
    sent.push({ subject: mail.subject, providerId, bf26LineIncluded: true });
    return providerId;
  },
});
async function create(items, preview) {
  const response = await fetch(`${base}/api/create-checkout-session`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({ items, preview }),
  });
  const result = await response.json();
  if (response.ok) {
    const id = result.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
    assert.ok(id, 'Only sandbox sessions are permitted');
    openSessions.add(id);
    return { response, session: await stripe.checkout.sessions.retrieve(id) };
  }
  return { response, result };
}
const pack = qty => [{ sku: 'stack', mode: 'once', qty }];
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
try {
  const normal = await create(pack(1));
  assert.equal(normal.response.status, 200);
  assert.equal(normal.session.amount_total, 7999);
  assert.equal(normal.session.custom_fields.length, 0, 'No dropdown before Nov 25 without preview');
  assert.equal(normal.session.metadata.promo, undefined);
  const triple = await create(pack(3), 'bf26');
  assert.equal(triple.session.amount_total, 23997);
  assert.equal(triple.session.custom_fields[0].optional, false);
  const rejected = await create(pack(4), 'bf26');
  assert.equal(rejected.response.status, 400);
  assert.match(rejected.result.error, /limited to 3/);
  console.log('PASS ordinary pre-promo checkout, three-pack limit, and unchanged existing prices');

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
  await context.exposeFunction('captureDocoPixel', args => eventsSeen.push(args));
  await context.addInitScript(() => {
    window.fbq = (...args) => { window.captureDocoPixel(args); };
    localStorage.setItem('doco_popup', 'done');
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/black-friday`);
  await expect(page.locator('.bf-state__text')).toHaveText('Black Friday starts Nov 25');
  await expect(page.locator('#promoCheckout')).toBeDisabled();
  await page.goto(`${base}/shop?preview=bf26`);
  await expect(page.locator('[data-bf26-badge]')).toBeVisible();
  await expect(page.locator('.launch-notice')).toHaveText('Black Friday: 5th box FREE with the Variety Pack →');
  await page.goto(`${base}/product?sku=stack&preview=bf26`);
  await expect(page.locator('.pdp__info [data-bf26-badge]')).toBeVisible();
  await page.goto(`${base}/black-friday?preview=bf26&utm_source=instagram&utm_campaign=bf26-test`);
  await expect(page.locator('#promoCheckout')).toBeEnabled();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: 'generated-artifacts/bf26-mobile.jpg', fullPage: true });
  const viewEvents = eventsSeen.filter(e => e[1] === 'ViewContent' && e[2]?.content_name === 'Variety Pack BF26');
  assert.equal(viewEvents.length, 2, 'One ViewContent on each landing-page load');
  await page.locator('#promoCheckout').click();
  await page.waitForURL('https://checkout.stripe.com/**');
  const id = page.url().match(/cs_test_[a-zA-Z0-9]+/)?.[0];
  assert.ok(id);
  openSessions.add(id);
  const checkout = await stripe.checkout.sessions.retrieve(id);
  assert.equal(checkout.livemode, false);
  assert.equal(checkout.amount_total, 7999);
  assert.equal(checkout.custom_fields[0].label.custom, 'Choose your FREE 5th box');
  assert.equal(checkout.custom_fields[0].optional, false);
  assert.deepEqual(checkout.custom_fields[0].dropdown.options.map(o => o.label),
    ['Sleep', 'Sports Energy', 'Calm + Stress', 'Multivitamin']);
  assert.equal(checkout.metadata.utm_source, 'instagram');
  assert.equal(checkout.metadata.utm_campaign, 'bf26-test');
  assert.match(checkout.success_url, /utm_source=instagram/);
  const lines = await stripe.checkout.sessions.listLineItems(id);
  assert.equal(lines.data.length, 1, 'No shipping or bonus price has been added');
  assert.equal(lines.data[0].amount_total, 7999);
  console.log('PASS real preview button: $79.99 total, $0 shipping, required four-choice dropdown, UTMs preserved');

  const form = page.frameLocator('iframe[src*="elements-inner-habanero"]');
  await form.locator('[name="email"]').fill('joyce@docostrips.com');
  await form.locator('#shippingAddress-nameInput').fill('DOCO BF26 Sandbox Test');
  await form.locator('#shippingAddress-addressLine1Input').fill('123 Test Street');
  await form.locator('#shippingAddress-localityInput').fill('New York');
  await form.locator('#shippingAddress-postalCodeInput').fill('10001');
  await form.locator('#shippingAddress-administrativeAreaInput').selectOption('NY');
  await form.locator('#shippingAddress-phoneInput').fill('2015550123');
  await form.getByLabel('Choose your FREE 5th box').selectOption({ label: 'Sleep' });
  await form.getByText('Card', { exact: true }).click();
  await form.locator('[name="number"]').fill('4242424242424242');
  await form.locator('[name="expiry"]').fill(`12${String(new Date().getFullYear() + 3).slice(-2)}`);
  await form.locator('[name="cvc"]').fill('123');
  if (await form.locator('[name="linkOptIn"]').count()) await form.locator('[name="linkOptIn"]').uncheck();
  assert.equal((await stripe.checkout.sessions.retrieve(id)).livemode, false);
  await form.getByRole('button', { name: 'Pay', exact: true }).click();
  await page.waitForURL(u => u.origin === new URL(base).origin && ['/thanks', '/thanks.html'].includes(u.pathname), { timeout: 90000 });
  await expect(page.locator('.thanks .eyebrow')).toHaveText('Test payment confirmed', { timeout: 30000 });
  let paid = await stripe.checkout.sessions.retrieve(id);
  assert.equal(paid.payment_status, 'paid');
  assert.equal(paid.amount_total, 7999);
  assert.equal(paid.metadata.free_box, 'sleep');
  const completedEvents = await stripe.events.list({ type: 'checkout.session.completed', created: { gte: checkout.created - 5 }, limit: 100 });
  const event = completedEvents.data.find(e => e.data.object.id === id);
  assert.ok(event);
  // Sandbox has no registered webhook: relay the genuine retrieved Stripe event
  // into the production email handler; this is not an external HTTP delivery test.
  await studio.onStripeEvent(event);
  assert.equal(sent.length, 2, 'Both real Resend sends must be accepted');
  await studio.onStripeEvent(event);
  assert.equal(sent.length, 2, 'No duplicate confirmation emails on event replay');
  await page.reload();
  await expect(page.locator('.thanks .eyebrow')).toHaveText('Test payment confirmed', { timeout: 30000 });
  const purchases = eventsSeen.filter(e => e[1] === 'Purchase');
  assert.equal(purchases.length, 1, 'One Purchase including refresh');
  assert.equal(purchases[0][2].value, 79.99);
  assert.equal(purchases[0][3].eventID, id);
  assert.equal(eventsSeen.filter(e => e[1] === 'InitiateCheckout').length, 1);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ sessionId: id, sandbox: true, amountTotal: paid.amount_total,
    freeBox: paid.metadata.free_box, bonus: paid.metadata.bonus, emails: sent,
    purchaseEventsIncludingRefresh: purchases.length, webhookTest: 'genuine event relayed to handler; no sandbox HTTP webhook' }, null, 2));

  // Browser-only after-state rendering; real boundary logic is separately unit tested.
  await page.route('**/api/promo/bf26*', route => route.fulfill({
    json: { active: false, preview: false, phase: 'after' },
  }));
  await page.goto(`${base}/black-friday`);
  await expect(page.locator('.bf-state__text')).toHaveText('Black Friday has ended');
  await expect(page.locator('#promoCheckout')).toBeHidden();
  await expect(page.locator('[data-after-link]')).toBeVisible();
  await expect(page.locator('.launch-notice')).not.toContainText('5th box');
  console.log('PASS end-state page and banner removal');
} finally {
  for (const id of openSessions) {
    const session = await stripe.checkout.sessions.retrieve(id);
    if (!session.livemode && session.status === 'open') await stripe.checkout.sessions.expire(id);
  }
  await browser.close();
  await pool.end();
}
