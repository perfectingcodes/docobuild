// Homepage-only revision checks; no checkout requests or changes to Black Friday.
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const out = 'generated-artifacts/home-boxes';
await mkdir(out, {recursive:true});
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const current = await readFile('index.html','utf8');
const previous = execFileSync('git',['show','HEAD:index.html'],{encoding:'utf8'});
const original = execFileSync('git',['show','a7147c8:index.html'],{encoding:'utf8'});
const section = (html,cls) => html.match(new RegExp(`<section class="${cls}"[\\s\\S]*?</section>`))[0];
for(const cls of ['showcase','why','story']) {
  assert.equal(section(current,cls),section(original,cls),`${cls}: exact original pre-video markup restored`);
}
assert.equal(section(current,'wild'),section(previous,'wild'),'Six-photo strip and heading retained exactly');
assert.equal(current.match(/<footer[\s\S]*?<\/footer>/)[0],previous.match(/<footer[\s\S]*?<\/footer>/)[0],'Footer and FDA unchanged');
assert.equal(current.match(/<div class="hero__text">[\s\S]*?<div class="hero__media">/)[0],previous.match(/<div class="hero__text">[\s\S]*?<div class="hero__media">/)[0],'Hero text/buttons unchanged');
assert.doesNotMatch(current,/<video\b|home-video|creator partner|Real DOCO Customer|home\/sachet-/i);
assert.match(current,/<link[^>]+rel="preload"[^>]+bf-box-[^>]+>/);
for (const file of ['black-friday.html','css/style.css','css/bf26-redesign.css','js/main.js','js/black-friday.js','js/bf26-site.js','js/bf26-redesign.js','server/bf26.mjs','server/bf26-checkout.mjs','js/meta-pixel.js']) {
  assert.equal(await readFile(file,'utf8'),execFileSync('git',['show',`HEAD:${file}`],{encoding:'utf8'}),`${file} untouched`);
}
for(const sku of ['multi','sport','calm','sleep']) {
  assert.match(current,new RegExp(`src="assets/pouch-${sku}\\.webp"`));
  assert.match(current,new RegExp(`src="assets/strip-${sku}\\.webp"`));
}
const browser=await chromium.launch({executablePath:'/repl/tools/bin/chromium',args:['--no-sandbox']});
const screenshots=[];
try {
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]) {
    const context=await browser.newContext({viewport,reducedMotion:'reduce'});
    await context.addInitScript(()=>localStorage.setItem('doco_popup','1'));
    const page=await context.newPage();
    const errors=[], media=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/\.mp4|home\/sachet-|hero-lifestyle\.jpg/.test(r.url()))media.push(r.url());});
    await page.goto(base,{waitUntil:'networkidle'});
    await page.evaluate(()=>document.fonts.ready);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.equal(await page.locator('video').count(),0);
    assert.ok(await page.locator('.hero__media').evaluate(e=>e.getBoundingClientRect().width)>300);
    const boxes=page.locator('.hero__media img[src*="bf-box-"]');
    await expect(boxes).toHaveCount(4);
    for(const image of await boxes.all()) {
      const info=await image.evaluate(e=>({loaded:e.complete&&e.naturalWidth>0,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,nw:e.naturalWidth,nh:e.naturalHeight,animations:e.getAnimations({subtree:true}).filter(a=>a.playState==='running').length}));
      assert.ok(info.loaded && info.w<=info.nw && info.h<=info.nh,'Full-resolution box loaded without upscaling');
      assert.equal(info.animations,0,'Reduced motion disables box animations');
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await page.screenshot({path:`${out}/hero-${viewport.width}.jpg`});
    screenshots.push(`hero-${viewport.width}.jpg`);
    for(const [name,selector] of [['lineup','.wild'],['sachets','.showcase__stage'],['science','#science']]) {
      const el=page.locator(selector);
      if(name==='sachets') await page.locator('#showcase').evaluate(e=>scrollTo(0,scrollY+e.getBoundingClientRect().top));
      else await el.evaluate(e=>scrollTo(0,scrollY+e.getBoundingClientRect().top-120));
      await page.waitForTimeout(500);
      await page.screenshot({path:`${out}/${name}-viewport-${viewport.width}.jpg`});
      screenshots.push(`${name}-viewport-${viewport.width}.jpg`);
      if(name!=='sachets') {
        const height=await el.evaluate(e=>e.getBoundingClientRect().height);
        await page.setViewportSize({width:viewport.width,height:Math.max(viewport.height,Math.ceil(height)+180)});
        await el.evaluate(e=>scrollTo(0,scrollY+e.getBoundingClientRect().top-140));
        await page.waitForTimeout(250);
        await el.screenshot({path:`${out}/${name}-${viewport.width}.jpg`});
        await page.setViewportSize(viewport);
      }
    }
    await expect(page.locator('.wild h2')).toHaveText('MEET THE LINEUP.');
    await expect(page.locator('.wild__track img').first()).toHaveAttribute('src','assets/home/lineup-variety.webp');
    assert.equal(await page.locator('.wild__track img').count(),12);
    for(const sku of ['multi','sport','calm','sleep']) {
      await expect(page.locator(`.slide[data-sku="${sku}"] .pouch__img`)).toHaveAttribute('src',`assets/pouch-${sku}.webp`);
      await expect(page.locator(`.slide[data-sku="${sku}"] .pouch__strip`)).toHaveAttribute('src',`assets/strip-${sku}.webp`);
    }
    // Traversing the whole page must never initiate any removed video or flat-sachet fetch.
    await page.locator('footer').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    assert.deepEqual(media,[]);
    assert.deepEqual(errors,[]);
    await context.close();
  }
  // Confirm original drag-to-spin is still live, not just identical-looking imagery.
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.addInitScript(()=>localStorage.setItem('doco_popup','1'));
  const page=await context.newPage();
  await page.goto(base,{waitUntil:'networkidle'});
  const heroStage=page.locator('.hero-box-stage');
  await heroStage.dispatchEvent('pointermove',{clientX:1100,clientY:350,pointerType:'mouse'});
  assert.ok(await page.locator('.hero-box').first().evaluate(e=>e.style.getPropertyValue('--parallax-x')),'Fine-pointer depth responds');
  await heroStage.dispatchEvent('pointerleave');
  assert.equal(await page.locator('.hero-box').first().evaluate(e=>e.style.getPropertyValue('--parallax-x')),'','Depth resets on leave');
  await heroStage.dispatchEvent('pointermove',{clientX:1100,clientY:350,pointerType:'mouse'});
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(()=>page.locator('.hero-box').first().evaluate(e=>e.style.getPropertyValue('--parallax-x'))).toBe('');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#showcase').evaluate(e=>scrollTo(0,scrollY+e.getBoundingClientRect().top));
  await page.waitForTimeout(600);
  const pouch=page.locator('.slide[data-sku="multi"] .pouch');
  const rect=await pouch.boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down();
  await page.mouse.move(rect.x+rect.width/2+60,rect.y+rect.height/2,{steps:8});
  await expect(pouch).toHaveClass(/is-drag/);
  await page.mouse.up();
  await expect(pouch).not.toHaveClass(/is-drag/);
  await context.close();
  await writeFile(`${out}/verification.json`,JSON.stringify({passed:true,screenshots,checks:['exact original science/story/showcase','original pouches and strips','drag-to-spin','no videos or creator disclosures','full-resolution box hero','reduced motion','unchanged BF/checkout/footer/hero copy','six-photo strip retained']},null,2));
  console.log('PASS original imagery and 3D sachet behavior, four-box hero, no video requests, protected content, desktop/mobile screenshots');
}finally{await browser.close();}
