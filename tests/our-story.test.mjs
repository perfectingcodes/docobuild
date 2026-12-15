import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync('our-story.html', 'utf8');
const main = readFileSync('js/main.js', 'utf8');
const catalog = vm.runInNewContext(`(${main.match(/var P = (\{[\s\S]*?\n  \});/)[1]})`);

test('our-story draft has noindex, DOCO title, and is included in the local build', () => {
  assert.match(html, /<meta\s+name="robots"\s+content="noindex">/i);
  assert.match(html, /<title>[^<]*DOCO[^<]*<\/title>/);
  assert.match(readFileSync('build.sh', 'utf8'), /\bour-story\.html\b/);
});

test('all nine required sections appear in order with exact supplied copy and placeholders', () => {
  const orderedSnippets = [
    // 1. Hero
    'Our Story',
    'Our mission is to make daily wellness simple.',
    'No pills. No powders. No shaker bottles. Just one strip that dissolves on your tongue, wherever your day takes you.',
    '/assets/hero-lifestyle.webp',
    // 2. Founders
    '[FOUNDERS PHOTO - Joyce &amp; Chris]',
    'Built for busy people who don&rsquo;t slow down',
    'DOCO started with two business owners in Southwest Florida whose days ran from early training sessions to long hours on the job. We needed support that kept up with us, not another routine that slowed us down. So we built it: oral dissolving strips that go anywhere. Pocket, gym bag, glovebox, desk drawer. Open, place, done.',
    'Joyce &amp; Chris, Co-founders',
    // 3. Problem
    'Fixing what&rsquo;s broken in supplements',
    'Like you, we were tired of it. Shelves of products built around hype instead of results. Hidden ingredients. Chalky powders, horse-sized pills and sugary cans. We decided there had to be a better way, and that it should be honest about exactly what&rsquo;s inside.',
    '/assets/tongue.webp',
    'No more pills',
    'Nothing to swallow, no water needed.',
    'No more powders',
    'No scoops, shakers or mess.',
    'No more hype',
    'Clear labels, no hidden blends.',
    // 4. Our Standards
    'Our Standards',
    '[CONFIRM sourcing copy]',
    'Made in an NSF GMP-certified facility.',
    'Third-party lab tested by Eurofins.',
    'Transparency',
    'Every ingredient and amount is on the label.',
    // 5. How It Works
    'Dissolves in about 15 seconds',
    '/assets/step-peel.webp',
    'Peel',
    '/assets/step-place.webp',
    'Place',
    '/assets/step-go.webp',
    'Go',
    // 6. The Lineup
    '/assets/home/lineup-multi.webp',
    'Multivitamin',
    '/assets/home/lineup-energy.webp',
    'Sports Energy',
    '/assets/home/lineup-calm.webp',
    'Calm + Stress',
    '/assets/home/lineup-sleep.webp',
    'Sleep',
    // 7. Reviews
    'What customers say',
    '[REAL CUSTOMER REVIEW]',
    '[Name]',
    'Some testimonials may come from customers who received free product or other incentives.',
    // 8. CTA
    'Do more. Be more.',
    '30 strips per box. Subscribe &amp; Save 15%. Free US shipping on every order.',
    'Shop the formulas',
    '/assets/pouch-stack.webp',
    // 9. Footer disclaimer
    'These statements have not been evaluated by the Food and Drug Administration. This product is not intended to diagnose, treat, cure, or prevent any disease.',
  ];

  let cursor = -1;
  for (const snippet of orderedSnippets) {
    const idx = html.indexOf(snippet, cursor + 1);
    assert.ok(idx > cursor, `Expected "${snippet}" in order after index ${cursor}`);
    cursor = idx;
  }

  assert.equal([...html.matchAll(/\[REAL CUSTOMER REVIEW\]/g)].length, 3);
  assert.equal([...html.matchAll(/\[Name\]/g)].length, 3);
});

test('lineup cards match homepage formula names and one-line descriptors and link to /product', () => {
  const lineupSection = html.match(/<section class="os-section os-lineup"[\s\S]*?<\/section>/)?.[0];
  assert.ok(lineupSection);
  const cards = [...lineupSection.matchAll(/<a class="os-formula[^"]*"[^>]*href="([^"]+)"[\s\S]*?<h3>([^<]+)<\/h3>\s*<p>([^<]+)<\/p>/g)];
  assert.equal(cards.length, 4);
  const expected = ['multi', 'sport', 'calm', 'sleep'].map(sku => [catalog[sku].name, catalog[sku].tag]);
  const actual = cards.map(([, href, name, desc]) => {
    assert.equal(href, '/product');
    return [name, desc];
  });
  assert.deepEqual(actual, expected);
});

test('all images are local /assets files that exist and no forbidden claims or brands appear', () => {
  const mainHtml = html.match(/<main[\s\S]*?<\/main>/)?.[0] || '';
  const imgs = [...mainHtml.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(imgs.length >= 10);
  for (const src of imgs) {
    assert.match(src, /^\/assets\//, `Image must be under /assets: ${src}`);
    assert.ok(existsSync(src.slice(1)), `Image file must exist: ${src}`);
  }
  assert.doesNotMatch(html, /Hurricane Air/i);
  assert.doesNotMatch(html, /application\/ld\+json/i);
});

test('draft stays undiscoverable from sitemap, llms.txt, and existing navigation/footer links', () => {
  for (const file of ['sitemap.xml', 'llms.txt', 'robots.txt', 'index.html', 'shop.html', 'product.html', 'creators.html', 'christmas.html', 'our-story.html']) {
    const content = readFileSync(file, 'utf8');
    assert.doesNotMatch(content, /href="\/our-story(?:\.html)?"/i, `${file} must not link to /our-story`);
    if (file === 'sitemap.xml' || file === 'llms.txt') {
      assert.doesNotMatch(content, /our-story/i, `${file} must not list our-story`);
    }
  }
  assert.match(html, /<a href="\/#story">Our story<\/a>/);
});
