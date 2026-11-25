import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile, readdir, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const out = 'generated-artifacts/home-media';
await mkdir(out, { recursive: true });
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const html = await readFile('index.html', 'utf8');
const old = execFileSync('git', ['show', 'HEAD:index.html'], { encoding: 'utf8' });
assert.equal(html.match(/<footer[\s\S]*?<\/footer>/)[0], old.match(/<footer[\s\S]*?<\/footer>/)[0], 'Footer and FDA unchanged');
assert.equal(html.match(/<header[\s\S]*?<\/header>/)[0], old.match(/<header[\s\S]*?<\/header>/)[0], 'Header unchanged');
assert.equal(html.match(/<div class="hero__text">[\s\S]*?<div class="hero__media">/)[0], old.match(/<div class="hero__text">[\s\S]*?<div class="hero__media">/)[0], 'Hero copy and links unchanged');
for (const file of ['black-friday.html', 'css/style.css', 'css/bf26-redesign.css', 'js/main.js', 'js/black-friday.js', 'js/bf26-site.js', 'server/bf26.mjs', 'server/bf26-checkout.mjs', 'js/meta-pixel.js']) {
  assert.equal(await readFile(file, 'utf8'), execFileSync('git', ['show', `HEAD:${file}`], { encoding: 'utf8' }), `${file} untouched`);
}
for (const name of await readdir('assets/home')) {
  assert.deepEqual(await readFile(`dist/assets/home/${name}`), await readFile(`assets/home/${name}`), `${name} ships in normal build`);
}
assert.ok((await stat('assets/home/hero-jessica.mp4')).size < 1500000);
for (const name of ['multi', 'sport', 'calm', 'sleep']) {
  const buffer = execFileSync('ffmpeg', ['-v', 'error', '-i', `assets/home/sachet-${name}.webp`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], { maxBuffer: 5000000 });
  let transparent = 0, opaque = 0;
  for (let i = 3; i < buffer.length; i += 4) { if (!buffer[i]) transparent++; if (buffer[i] >= 250) opaque++; }
  assert.ok(transparent > 10000 && opaque > 10000, `${name}: actual transparency retained`);
}
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const screenshots = [];
try {
  for (const viewport of [{ width:1440,height:900 },{ width:390,height:844 }]) {
    const context = await browser.newContext({ viewport, reducedMotion:'reduce' });
    await context.addInitScript(() => localStorage.setItem('doco_popup','1'));
    const page = await context.newPage();
    const errors = [], mp4 = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (r.url().includes('.mp4')) mp4.push(r.url()); });
    await page.goto(base, { waitUntil:'networkidle' });
    await page.locator('.launch-notice').waitFor({ state:'attached' });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    assert.ok(await page.locator('.hero__media').evaluate(e=>e.getBoundingClientRect().width)>300,'Hero video frame cannot collapse on mobile');
    await page.screenshot({ path:`${out}/hero-${viewport.width}.jpg` });
    screenshots.push(`hero-${viewport.width}.jpg`);
    for (const [name, selector] of [['lineup','.wild'],['sachets','.lineup'],['amelia','#science'],['pete','.story']]) {
      const el = page.locator(selector);
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(450);
      const focus = (name === 'amelia' || name === 'pete') ? el.locator('.home-video-frame') : el;
      await focus.evaluate(e=>scrollTo(0,scrollY+e.getBoundingClientRect().top-140));
      await page.waitForTimeout(250);
      await page.screenshot({path:`${out}/${name}-viewport-${viewport.width}.jpg`});
      screenshots.push(`${name}-viewport-${viewport.width}.jpg`);
      // Keep fixed navigation and bottom shopping controls outside the section crop.
      const height = await el.evaluate(e=>e.getBoundingClientRect().height);
      await page.setViewportSize({width:viewport.width,height:Math.max(viewport.height,Math.ceil(height)+180)});
      await el.evaluate(e=>scrollTo(0,scrollY+e.getBoundingClientRect().top-140));
      await page.waitForTimeout(350);
      await el.screenshot({ path:`${out}/${name}-${viewport.width}.jpg` });
      screenshots.push(`${name}-${viewport.width}.jpg`);
      await page.setViewportSize(viewport);
    }
    assert.equal(mp4.length,0,'Reduced motion never requests video');
    await expect(page.locator('.wild h2')).toHaveText('MEET THE LINEUP.');
    await expect(page.locator('.wild__track img').first()).toHaveAttribute('src','assets/home/lineup-variety.webp');
    assert.equal(await page.locator('img[src*="pouch-multi.webp"],img[src*="pouch-sport.webp"],img[src*="pouch-calm.webp"],img[src*="pouch-sleep.webp"]').count(),0,'All rendered home sachets replaced');
    assert.deepEqual(errors,[]);
    await context.close();
  }
  const context = await browser.newContext({ viewport:{width:390,height:844} });
  await context.addInitScript(() => localStorage.setItem('doco_popup','1'));
  const page = await context.newPage();
  const requests=[];
  page.on('request',r=>requests.push(r.url()));
  await page.goto(base,{waitUntil:'networkidle'});
  assert.ok(!requests.some(s=>/\/home\/(amelia|pete)\.mp4/.test(s)),'Belowfold clips absent from initial load');
  for (const name of ['hero','amelia','pete']) {
    const video=page.locator(`[data-home-video="${name}"]`);
    await video.scrollIntoViewIfNeeded();
    await expect.poll(()=>video.evaluate(v=>!v.paused && v.readyState>=2),{timeout:20000}).toBe(true);
    assert.equal(await video.evaluate(v=>v.muted && v.loop && v.playsInline && !v.controls),true);
    await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
    if(name!=='pete') await expect.poll(()=>video.evaluate(v=>v.paused)).toBe(true);
    await video.scrollIntoViewIfNeeded();
    await expect.poll(()=>video.evaluate(v=>!v.paused)).toBe(true);
  }
  // A stream can also fail after playback has already replaced its poster.
  for(const video of await page.locator('[data-home-video]').all()) {
    await video.scrollIntoViewIfNeeded();
    await expect.poll(()=>video.evaluate(v=>!v.paused)).toBe(true);
    await video.evaluate(v=>v.dispatchEvent(new Event('error')));
    await expect(video.locator('..').locator('.home-video-poster')).toBeVisible();
    await expect(video).toBeHidden();
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const video of await page.locator('[data-home-video]').all()) {
    await expect.poll(()=>video.evaluate(v=>v.paused && !v.getAttribute('src'))).toBe(true);
  }
  await context.close();
  const failure = await browser.newContext({viewport:{width:1440,height:900}});
  await failure.route('**/assets/home/*.mp4',route=>route.abort());
  const p=await failure.newPage();
  await p.goto(base,{waitUntil:'networkidle'});
  await expect(p.locator('.hero__media .home-video-frame')).toHaveClass(/is-failed/);
  await expect(p.locator('.hero__media .home-video-poster')).toBeVisible();
  await failure.close();
  await writeFile(`${out}/verification.json`,JSON.stringify({passed:true,screenshots,checks:['protected files unchanged','normal static publish includes media','alpha transparency','reduced motion','zero belowfold initial MP4 requests','autoplay pause and resume','failure poster fallback','desktop/mobile no overflow']},null,2));
  console.log('PASS homepage media, static build, protected content, lazy loading, playback, fallback, reduced motion, responsive screenshots');
} finally { await browser.close(); }
