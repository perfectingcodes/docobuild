import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { webkit, devices, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { stripe } from '../server/stripe.mjs';

const out = 'generated-artifacts/bf-webkit';
fs.mkdirSync(out, { recursive: true });
const root = process.cwd() + '/.cache/ms-playwright/webkit-2370/minibrowser-wpe';
const dirs = fs.readdirSync('/repl/tools').map(n => '/repl/tools/' + n + '/lib').filter(p => fs.existsSync(p));
const store = fs.readdirSync('/nix/store').map(n => '/nix/store/' + n + '/lib').filter(p => fs.existsSync(p));
dirs.unshift('/nix/store/58mqxzavsx1csy5fqy1bmma1lfmpafnr-icu4c-74.2/lib', '/nix/store/35qkk81q844wgvk515wjd1kbfpxla2sg-libbacktrace-0-unstable-2024-03-02/lib', '/nix/store/ah4525ca553drv47jhvgpl9sl87i7a1d-libxml2-2.13.8/lib');
dirs.push('/lib/x86_64-linux-gnu');
const env = () => ({ ...process.env, PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS: '1',
  GIO_EXTRA_MODULES: store.filter(p => fs.existsSync(p + '/gio/modules/libgiognutls.so')).map(p => p + '/gio/modules').join(':'),
  LD_LIBRARY_PATH: [root + '/lib', root + '/sys/lib', ...dirs].join(':'),
  WEBKIT_EXEC_PATH: root + '/bin', WEBKIT_INJECTED_BUNDLE_PATH: root + '/lib', WEBKIT_INSPECTOR_RESOURCES_PATH: root + '/share' });
const loader = '/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2';
for (let i = 0; i < 40; i++) {
  try { execFileSync(loader, ['--list', root + '/bin/MiniBrowser'], { env: env(), stdio: ['ignore', 'pipe', 'pipe'] }); break; }
  catch (error) {
    const message = String(error.stderr);
    const name = message.match(/loading shared libraries: ([^:]+):/)?.[1];
    const path = name && store.find(p => !dirs.includes(p) && fs.existsSync(p + '/' + name));
    if (!path) throw new Error(message);
    dirs.unshift(path);
  }
}
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1';
const browser = await webkit.launch({ executablePath: root + '/bin/MiniBrowser', env: env() });
const results = [];
let id;
try {
  for (const [label, base, suffix] of [
    ['live-before', 'https://docostrips.com', ''],
    ['preview', `https://${process.env.REPLIT_DEV_DOMAIN}`, '?preview=bf26']
  ]) {
    if (process.argv.includes('--preview-only') && label !== 'preview') continue;
    const context = await browser.newContext({ ...devices['iPhone 13'] });
    const pixels = [], errors = [];
    await context.exposeFunction('recordPixel', args => pixels.push(args));
    await context.addInitScript(() => { localStorage.setItem('doco_popup', '1'); window.fbq = (...args) => window.recordPixel(args); });
    await context.route(/connect.facebook.net|facebook.com\/tr/, route => route.abort());
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/black-friday' + suffix, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await expect(page.locator('[data-add-offer="mix5"]')).toHaveText('Pick 5 more');
    await page.locator('[data-picker="mix5"]').scrollIntoViewIfNeeded({ timeout: 10000 }).catch(() => {});
    const geometry = await page.locator('.bf-offer').evaluateAll(cards => cards.map(card => {
      const read = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return { top:r.top, bottom:r.bottom, height:r.height, display:s.display, minHeight:s.minHeight, flex:s.flex, overflow:s.overflow, opacity:s.opacity }; };
      return { card:read(card), image:read(card.querySelector('.bf-offer__image')), body:read(card.querySelector('.bf-offer__body')), picker:read(card.querySelector('.bf-picker')) };
    }));
    const device = await page.evaluate(() => ({ hoverNone:matchMedia('(hover:none)').matches, touch:navigator.maxTouchPoints, userAgent:navigator.userAgent }));
    await page.screenshot({ path:`${out}/${label}.jpg` });
    results.push({ label, geometry, device, errors });
    fs.writeFileSync(`${out}/results.json`, JSON.stringify(results,null,2));
    console.log(label, JSON.stringify(results.at(-1)));
    if (label === 'preview' && process.argv.includes('--checkout')) {
      for (let i=0;i<5;i++) await page.locator('[data-picker="mix5"] [data-formula="sleep"] [data-step="1"]').tap({timeout:10000});
      await page.locator('[data-add-offer="mix5"]').tap();
      await expect(page.locator('#bfBagCount')).toHaveText('1');
      await expect.poll(() => pixels.filter(e=>e[1]==='AddToCart').length).toBe(1);
      await page.screenshot({path:`${out}/bag-iphone13.jpg`});
      let responseData;
      await page.route('**/api/create-checkout-session', async route=>{
        const response=await route.fetch(); responseData=await response.json(); await route.fulfill({response});
      });
      const commerce=await(await page.request.get(base+'/api/commerce')).json();
      assert.equal(commerce.testMode,true);
      await page.locator('#bfCheckout').tap();
      await page.waitForURL('https://checkout.stripe.com/**',{timeout:30000});
      id=responseData.url.match(/cs_test_[A-Za-z0-9]+/)[0];
      const session=await stripe.checkout.sessions.retrieve(id);
      assert.equal(session.livemode,false);assert.equal(session.amount_total,7999);
      assert.equal(pixels.filter(e=>e[1]==='InitiateCheckout').length,1);
      results.at(-1).checkout={id,total:session.amount_total/100,metadata:session.metadata,pixels};
      for(const row of geometry) assert.ok(row.picker.bottom<=row.card.bottom,'Picker must be inside visible card');
      assert.deepEqual(errors,[]);
      console.log('PASS WebKit iPhone 13: five taps, AddToCart and Stripe $79.99 handoff');
    }
    await context.close();
  }
} finally {
  fs.writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2));
  if(id) await stripe.checkout.sessions.expire(id);
  await browser.close();
}
