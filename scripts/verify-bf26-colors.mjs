import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { bf26State, BF26_END, BF26_START } from '../server/bf26.mjs';

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const out = 'generated-artifacts/bf-home-header-teal';
const originals = Object.fromEntries(['css/bf26-redesign.css', 'css/black-friday.css', 'js/bf26-redesign.js']
  .map(file => [file, execFileSync('git', ['show', `79c877e:${file}`], { encoding: 'utf8' })]));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'],
});
const results = [];
try {
  for (const [screen, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    await context.addInitScript(() => localStorage.setItem('doco_popup', '1'));
    await context.route(/facebook\.com|connect\.facebook\.net/, route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let baseline = false;
    await context.route('**/*', async route => {
      const file = new URL(route.request().url()).pathname.slice(1);
      if (baseline && originals[file]) return route.fulfill({
        body: originals[file], contentType: file.endsWith('.css') ? 'text/css' : 'application/javascript',
      });
      return route.fallback();
    });
    const sharedStyles = () => page.evaluate(() => {
      const read = selector => {
        const el = document.querySelector(selector);
        const s = getComputedStyle(el);
        return Object.fromEntries(['backgroundColor','color','borderColor','boxShadow','backdropFilter','filter']
          .map(key => [key, s[key]]));
      };
      return {
        header: read('.site-header'), nav: read('.mainnav a'),
        button: read('.site-header__actions .btn'), arrow: read('.site-header__actions .arr'),
        logo: read('.brand img'), bar: read('#bf26SiteCountdown'),
        logoPath: new URL(document.querySelector('.brand img').src).pathname,
      };
    });
    await page.goto(`${base}/?preview=bf26`);
    await page.locator('.launch-notice').waitFor({ state: 'attached' });
    await expect(page.locator('#bf26SiteCountdown')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const homeStyles = await sharedStyles();
    async function snapshot() {
      // Storefront readiness also inserts footer account links independently
      // of the campaign response; compare only after both have settled.
      await page.locator('.launch-notice').waitFor({ state: 'attached', timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      if (new URL(page.url()).searchParams.get('preview') === 'bf26') {
        await expect(page.locator('body')).toHaveClass(/bf-live-prototype/);
      }
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      return page.evaluate(() => {
        const targets = 'main > section,.bf-offer,.bf-offer__image,.bf-picker,.bf-formula,.bf-add,.bf-box--hero,' +
          '.bf-creator-card,.bf-faq-list,.site-header,#bf26SiteCountdown,.footer';
        return [...document.querySelectorAll(targets)].map(el => {
          const style = getComputedStyle(el);
          const box = el.getBoundingClientRect();
          return {
            name: el.id || el.className,
            x: box.x, y: box.y + scrollY, width: box.width, height: box.height,
            color: style.color, background: style.background, fontSize: style.fontSize,
          };
        });
      });
    }
    async function contrast() {
      return page.evaluate(() => {
        const rgba = color => {
          const values = color.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0];
          return [...values.slice(0, 3), values[3] ?? 1];
        };
        const over = (fg, bg) => fg.slice(0, 3).map((v, i) => v * fg[3] + bg[i] * (1 - fg[3]));
        const luminance = rgb => rgb.map(v => {
          v /= 255;
          return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
        }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const failures = [];
        let checked = 0;
        while (walker.nextNode()) {
          const node = walker.currentNode;
          const el = node.parentElement;
          if (!node.textContent.trim() || !el || !el.closest('main,.site-header,#bf26SiteCountdown') ||
              el.closest('[aria-hidden="true"],script,style')) continue;
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (!rect.width || !rect.height || style.visibility === 'hidden') continue;
          let opacity = 1;
          const chain = [];
          for (let ancestor = el; ancestor; ancestor = ancestor.parentElement) {
            chain.unshift(ancestor);
            opacity *= Number(getComputedStyle(ancestor).opacity);
          }
          if (opacity === 0) continue;
          let bg = [255, 255, 255];
          for (const ancestor of chain) bg = over(rgba(getComputedStyle(ancestor).backgroundColor), bg);
          const foreground = rgba(style.color);
          foreground[3] *= opacity;
          const fg = over(foreground, bg);
          const a = luminance(fg), b = luminance(bg);
          const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
          checked++;
          if (ratio < 4.5) failures.push({
            text: node.textContent.trim().slice(0, 65), element: el.className || el.tagName,
            color: style.color, background: bg, opacity, ratio: Number(ratio.toFixed(2)),
          });
        }
        return { checked, failures };
      });
    }
    for (const [state, preview, phase] of [
      ['pre', 'bf26-pre', 'pre'], ['reveal', 'bf26-reveal', 'reveal'], ['live', 'bf26', 'active'],
    ]) {
      baseline = true;
      await page.goto(`${base}/black-friday?preview=${preview}`);
      await expect(page.locator('#promoState')).toHaveAttribute('data-phase', phase);
      const before = await snapshot();
      baseline = false;
      await page.goto(`${base}/black-friday?preview=${preview}`);
      await expect(page.locator('#promoState')).toHaveAttribute('data-phase', phase);
      const after = await snapshot();
      await writeFile(`${out}/geometry-${screen}-${state}.json`, JSON.stringify({ before, after }, null, 2));
      assert.equal(before.length, after.length);
      for (let i = 0; i < before.length; i++) {
        for (const key of ['x', 'y', 'width', 'height']) {
          assert.ok(Math.abs(before[i][key] - after[i][key]) < 1,
            `${screen}/${state} ${before[i].name} ${key} is unchanged (${before[i][key]} -> ${after[i][key]})`);
        }
        assert.equal(before[i].fontSize, after[i].fontSize);
        if (state !== 'live' || !/bfOffers|bf-offer|bf-picker|bf-formula|bf-add|bf-bag|siteHeader|bf26SiteCountdown/.test(before[i].name)) {
          assert.equal(before[i].color, after[i].color);
          assert.equal(before[i].background, after[i].background);
        }
      }
      if (state === 'live') {
        const pete = page.locator('.bf-live-customer-label');
        await expect(pete).toHaveText('Real DOCO Customer');
        await expect(pete).toBeVisible();
        const peteBox = await pete.boundingBox();
        const disclosureBox = await page.locator('.bf-creators__disclosure').boundingBox();
        assert.ok(peteBox.y + peteBox.height <= disclosureBox.y, 'Pete label fits before the unchanged disclosure');
        const colors = await page.evaluate(() => Object.fromEntries(
          ['.bf-hero', '.bf-deals', '.bf-live-stage', '.bf-value', '.bf-creators', '.bf-faq'].map(selector =>
            [selector, getComputedStyle(document.querySelector(selector)).backgroundColor])));
        assert.ok(new Set(Object.values(colors)).size >= 5, 'Distinct brand backgrounds separate the main sections');
        const requested = await page.evaluate(() => {
          const bg = selector => getComputedStyle(document.querySelector(selector)).backgroundColor;
          const style = selector => {
            const s = getComputedStyle(document.querySelector(selector));
            return { background: s.backgroundColor, color: s.color };
          };
          return {
            hero: bg('.bf-hero'), offers: bg('.bf-deals'), cards: [...document.querySelectorAll('.bf-offer')].map(el => getComputedStyle(el).backgroundColor),
            bag: bg('.bf-bag'), edge: style('.bf-edge'), header: style('.site-header'),
            bar: style('#bf26SiteCountdown'), headerButton: style('.site-header__actions .btn'),
            add: style('.bf-add'), step: style('.bf-formula button[data-step="1"]'), checkout: style('.bf-bag__checkout button'),
          };
        });
        assert.equal(requested.offers, requested.hero);
        assert.equal(requested.bag, requested.hero);
        for (const card of requested.cards) assert.equal(card, requested.hero);
        for (const selector of ['add', 'step', 'checkout']) {
          assert.equal(requested[selector].background, 'rgb(114, 234, 219)', `${selector} uses existing DOCO teal`);
        }
        assert.equal(requested.edge.background, 'rgb(255, 255, 255)');
        assert.equal(requested.edge.color, 'rgb(0, 0, 0)');
        assert.deepEqual(await sharedStyles(), homeStyles, 'Header, logo, nav, button and announcement reuse exact homepage styling');
        const initial = await contrast();
        await writeFile(`${out}/contrast-${screen}.json`, JSON.stringify(initial, null, 2));
        assert.deepEqual(initial.failures, [], 'All visible campaign text and controls meet 4.5:1');
        for (const detail of await page.locator('.bf-faq-list details').all()) {
          await detail.evaluate(el => { el.open = true; });
        }
        for (let i = 0; i < 5; i++) await page.locator('[data-picker="mix5"] [data-step="1"]').first().click();
        await page.locator('[data-add-offer="mix5"]').click();
        const expanded = await contrast();
        await writeFile(`${out}/contrast-expanded-${screen}.json`, JSON.stringify(expanded, null, 2));
        assert.deepEqual(expanded.failures, [], 'Expanded FAQ, enabled buttons and populated bag meet 4.5:1');
        for (const selector of ['.bf-formula button[data-step="1"]:not(:disabled)',
          '.bf-bag__qty button', '.bf-bag__checkout button', '.bf-faq-list summary']) {
          await page.locator(selector).first().hover();
          assert.deepEqual((await contrast()).failures, [], `${selector} hover colors meet 4.5:1`);
        }
        // Keep a selected deal in the requested pricing/bag captures.
        await page.reload();
        await expect(page.locator('#promoState')).toHaveAttribute('data-phase', 'active');
        await snapshot();
        // Trigger lazy posters/videos without leaving the capture scrolled down.
        await page.evaluate(async () => {
          for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) {
            scrollTo({ top: y, behavior: 'instant' });
            await new Promise(resolve => setTimeout(resolve, 40));
          }
          scrollTo({ top: 0, behavior: 'instant' });
        });
        await page.screenshot({ path: `${out}/live-${screen}-top.jpg`, quality: 85, animations: 'disabled' });
        for (let i = 0; i < 5; i++) await page.locator('[data-picker="mix5"] [data-step="1"]').first().click();
        await page.locator('[data-add-offer="mix5"]').click();
        for (const [name, selector] of [['pricing', '.bf-deals'], ['creators', '.bf-creators']]) {
          await page.evaluate(selector => {
            const el = document.querySelector(selector);
            const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
            scrollTo({ top: el.getBoundingClientRect().top + scrollY - headerBottom - 8, behavior: 'instant' });
          }, selector);
          await page.screenshot({ path: `${out}/live-${screen}-${name}.jpg`, quality: 85, animations: 'disabled' });
          await page.locator(selector).screenshot({ path: `${out}/live-${screen}-${name}-full.jpg`, quality: 85, animations: 'disabled' });
        }
        results.push({ screen, state, colors, checked: initial.checked, expandedChecked: expanded.checked });
      } else {
        await expect(page.locator('.bf-live-customer-label')).toBeHidden();
        results.push({ screen, state, unchanged: true });
      }
    }
    // Natural live and ended states must not activate this sandbox-only styling.
    for (const now of [BF26_START + 1000, BF26_END + 1000]) {
      await page.route('**/api/promo/bf26*', route => route.fulfill({ json: bf26State({ now }) }));
      await page.goto(`${base}/black-friday`);
      await expect(page.locator('body')).not.toHaveClass(/bf-live-prototype/);
      await page.unroute('**/api/promo/bf26*');
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2));
  console.log('PASS live-only DOCO section colors, >=4.5:1 text/control contrast including expanded FAQ and populated bag');
  console.log('PASS unchanged geometry and other section colors at both sizes; pre/reveal, natural live, ended and footer untouched');
  console.log('PASS exact shared homepage header/announcement, teal buttons, black/white edge and selected-deals screenshots; no browser errors');
} finally {
  await browser.close();
}
