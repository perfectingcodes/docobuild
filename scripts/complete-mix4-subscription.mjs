import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { stripe } from '../server/stripe.mjs';
const dir = 'generated-artifacts/mix4-subscription';
const saved = JSON.parse(await readFile(`${dir}/session.json`, 'utf8'));
const session = await stripe.checkout.sessions.retrieve(saved.id);
assert.equal(session.livemode, false);
assert.equal(session.mode, 'subscription');
assert.equal(session.status, 'open');
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const networkErrors = [];
page.on('response', async response => {
  if (response.status() >= 400 && new URL(response.url()).hostname.endsWith('stripe.com')) {
    const data = await response.json().catch(() => ({}));
    networkErrors.push({ status: response.status(), path: new URL(response.url()).pathname,
      message: data.error?.message || data.message || '' });
  }
});
async function find(selector) {
  let found;
  await expect.poll(async () => {
    for (const frame of page.frames()) {
      const locator = frame.locator(selector).first();
      if (await locator.count() && await locator.isVisible()) { found = locator; return true; }
    }
    return false;
  }, { timeout: 40000, message: 'Visible Stripe control: ' + selector }).toBe(true);
  return found;
}
try {
  await page.goto(saved.url);
  const email = await find('#linkAuthentication-emailInput, #email');
  await email.fill('joyce@docostrips.com');
  await (await find('#shippingAddress-nameInput, #shippingName')).fill('DOCO Sandbox Test');
  await (await find('#shippingAddress-addressLine1Input, #shippingAddressLine1')).fill('123 Main Street');
  const city = await find('#shippingAddress-localityInput, #shippingLocality');
  await city.fill('New York');
  await (await find('#shippingAddress-administrativeAreaInput, #shippingAdministrativeArea')).selectOption('NY');
  await (await find('#shippingAddress-postalCodeInput, #shippingPostalCode')).fill('10001');
  await (await find('#shippingAddress-phoneInput, #phoneNumber')).fill('2015550123');
  // Stripe can render the card choice in either the top document or the form iframe.
  for (const frame of page.frames()) {
    const card = frame.getByText('Card', { exact: true }).first();
    if (await card.count() && await card.isVisible()) { await card.click(); break; }
  }
  await (await find('input[name="number"], #cardNumber, input[autocomplete="cc-number"]')).fill('4242424242424242');
  await (await find('input[name="expiry"], #cardExpiry, input[autocomplete="cc-exp"]')).fill('1229');
  await (await find('input[name="cvc"], #cardCvc, input[autocomplete="cc-csc"]')).fill('123');
  for (const frame of page.frames()) {
    const linkOptIn = frame.locator('#payment-linkOptInInput');
    if (await linkOptIn.count() && await linkOptIn.isVisible()) await linkOptIn.uncheck();
    const useShipping = frame.locator('#billingAddress-syncAddressInput');
    if (await useShipping.count() && await useShipping.isVisible()) await useShipping.check();
  }
  assert.equal((await stripe.checkout.sessions.retrieve(saved.id)).livemode, false);
  const submit = await find('button[type="submit"]:has-text("Subscribe")');
  await submit.click();
  await expect.poll(async () => (await stripe.checkout.sessions.retrieve(saved.id)).payment_status,
    { timeout: 60000, intervals: [1000, 2000, 4000] }).toBe('paid');
  await page.screenshot({ path: `${dir}/after-test-payment.jpg`, fullPage: true });
  await writeFile(`${dir}/browser-result.json`, JSON.stringify({ status: 'paid', session: saved.id }));
  console.log('Sandbox subscription Checkout paid successfully.');
} catch (error) {
  await page.screenshot({ path: `${dir}/browser-blocker.jpg`, fullPage: true }).catch(() => {});
  const controls = [];
  for (const frame of page.frames()) controls.push(await frame.locator('input,select,button').evaluateAll(els => els.map(el => ({
    tag: el.tagName, id: el.id, type: el.type, invalid: el.getAttribute('aria-invalid'), label: el.getAttribute('aria-label'), text: el.tagName === 'BUTTON' ? el.textContent.slice(0, 80) : '',
  }))).catch(() => []));
  const alerts = [];
  for (const frame of page.frames()) {
    const text = await frame.locator('body').innerText().catch(() => '');
    alerts.push(...text.split('\n').filter(line => /required|invalid|error|unable|captcha|try again|verify|incomplete|security/i.test(line)));
  }
  await writeFile(`${dir}/browser-result.json`, JSON.stringify({ status: 'blocked', message: error.message, controls, alerts, networkErrors }, null, 2));
  throw error;
} finally { await browser.close(); }
