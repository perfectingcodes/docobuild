import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { synchronizeFAQ, plainText } from '../scripts/build-content-schema.mjs';

const main = readFileSync('js/main.js', 'utf8');
const home = readFileSync('index.html', 'utf8');
const catalog = vm.runInNewContext(`(${main.match(/var P = (\{[\s\S]*?\n  \});/)[1]})`);
test('bundle upsells render Mix & Match 2, 3 and 4 with one-time and 15%-off monthly prices', () => {
  const declaration = main.match(/function dealHTML\(s, k\) \{[^\n]+/)[0];
  const context = {
    P: catalog, money: n => '$' + n.toFixed(2), esc: String,
    productUrl: sku => '/product?sku=' + (sku === 'stack' ? 'mix-match-4' : sku === 'mix3' ? 'mix-match-3' : sku === 'mix2' ? 'mix-match-2' : sku),
  };
  const mix4 = vm.runInNewContext(declaration + ';dealHTML("stack", "1 box free")', context);
  assert.match(mix4, /\$104\.85/);
  assert.match(mix4, /1 box free/);
  assert.match(mix4, /\$26\.21\/box/);
  assert.match(mix4, /89\.12\/mo subscribed/);
  const mix3 = vm.runInNewContext(declaration + ';dealHTML("mix3", "Want 3 boxes?")', context);
  assert.match(mix3, /\$84\.85/);
  assert.match(mix3, /\$28\.28\/box/);
  assert.match(mix3, /72\.12\/mo subscribed/);
  const mix2 = vm.runInNewContext(declaration + ';dealHTML("mix2", "Pick any 2 boxes")', context);
  assert.match(mix2, /\$59\.90/);
  assert.match(mix2, /\$29\.95\/box/);
  assert.match(mix2, /50\.92\/mo subscribed/);
});
const text = synchronizeFAQ(home);
const forbidden = /Absorbs in seconds|absorbed in seconds|absorbs directly|delivers through the lining|no digestion to wait on|No crash later|Energy and Sleep are quick and noticeable|actives go to work fast|6 botanicals|★★★★★/i;

test('public copy and generated metadata do not repeat removed absorption and guaranteed-outcome claims', () => {
  for (const [name, source] of Object.entries({
    sourceHome: home, home: text, main,
    shop: readFileSync('shop.html', 'utf8'),
    product: readFileSync('product.html', 'utf8'),
    thanks: readFileSync('thanks.html', 'utf8'),
    creators: readFileSync('creators.html', 'utf8'),
  })) assert.doesNotMatch(source, forbidden, name);
});
test('hero uses the approved testing statement and no public page or script invents star ratings', () => {
  assert.match(home, /<p class="rating">THIRD-PARTY LAB TESTED by Eurofins · Made in an NSF GMP-certified facility<\/p>/);
  const files = [
    ...readdirSync('.').filter(name => name.endsWith('.html') && name !== 'admin.html'),
    ...readdirSync('js').filter(name => name.endsWith('.js')).map(name => 'js/' + name),
  ];
  const unsupportedRatings = /[★☆⭐]|&#(?:0*973[34]|x0*260[56]);|&(?:star|starf);|["'](?:aggregateRating|ratingValue|reviewCount)["']\s*:/i;
  for (const file of files) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), unsupportedRatings, `${file}: no fabricated star rating or count`);
  }
  assert.doesNotMatch(home, /Reviews open with the first orders/);
});
test('lab testing statements never imply that every batch has been tested', () => {
  const files = [
    ...readdirSync('.').filter(name => name.endsWith('.html')),
    ...readdirSync('js').filter(name => name.endsWith('.js')).map(name => 'js/' + name),
    'llms.txt',
  ];
  for (const file of files) assert.doesNotMatch(plainText(readFileSync(file, 'utf8')), /\b(?:every|each)\s+batch\b|\ball\s+batches\b/i, file);
  const bf = readFileSync('black-friday.html', 'utf8');
  assert.match(bf, /<h2 id="bfTestedTitle">THIRD-PARTY<br>LAB TESTED<\/h2>/);
  assert.match(bf, /<p>THIRD-PARTY LAB TESTED<\/p>/);
});
test('home FAQ search answers come from the visible corrected answers, without changing other structured data', () => {
  const parse = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const before = parse(home);
  const after = parse(text);
  assert.deepEqual(after.filter(x => x['@type'] !== 'FAQPage'), before.filter(x => x['@type'] !== 'FAQPage'));
  const faq = after.find(x => x['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 8);
  assert.match(faq.mainEntity[0].acceptedAnswer.text, /dissolves in about 15 seconds/);
  assert.match(faq.mainEntity[0].acceptedAnswer.text, /not when you may notice an effect/);
  assert.match(faq.mainEntity[3].acceptedAnswer.text, /Sample Pack has four strips/);
  assert.equal(synchronizeFAQ(text), text, 'Schema generation is idempotent');
});
test('dissolving copy and the comparison chart describe format and convenience, never faster results', () => {
  const files = [
    ...readdirSync('.').filter(name => name.endsWith('.html')),
    ...readdirSync('js').filter(name => name.endsWith('.js')).map(name => 'js/' + name),
    'llms.txt',
  ];
  const unsupported = /absorb(?:ed|s|ing)?\s+(?:in\s+seconds|directly|faster)|(?:skip|bypass)(?:s|es|ping)?\s+(?:the\s+)?digestion|no\s+(?:waiting\s+(?:on|for)\s+)?digestion|(?:works?|acts?|gets?\s+to\s+work|go(?:es)?\s+to\s+work)\s+(?:fast(?:er)?|in\s+seconds)|30\+\s*(?:min|minutes)\s+like\s+a\s+pill/i;
  for (const file of files) assert.doesNotMatch(readFileSync(file, 'utf8'), unsupported, file);
  assert.match(home, /<strong>Dissolves in about 15 seconds\.<\/strong><span>No pills, no water\.<\/span>/);
  for (const name of ['description', 'og:description', 'twitter:description']) {
    const meta = home.match(new RegExp('<meta (?:name|property)="' + name + '"[^>]*>'))?.[0];
    assert.match(meta, /Dissolves in about 15 seconds\. No pills, no water\./);
  }
  const chart = home.match(/<ul class="why__race"[\s\S]*?<\/ul>/)?.[0];
  assert.ok(chart);
  assert.equal([...chart.matchAll(/class="why__row(?: why__row--doco)?"/g)].length, 3);
  assert.equal([...chart.matchAll(/--w:100%/g)].length, 3, 'Decorative bars cannot imply comparative performance');
  assert.doesNotMatch(chart, /absorp|digest|fast|results|minutes|\bmin\b/i);
  assert.match(chart, /<b>No water<\/b>/);
  assert.match(chart, /<b>Swallow<\/b>/);
  assert.match(chart, /<b>Chew<\/b>/);
  const altText = [...home.matchAll(/\balt="([^"]*)"/g)].map(match => match[1]).join(' ');
  assert.doesNotMatch(altText, unsupported);
});
test('Calm summaries match approved active amounts and five botanical count', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(catalog.calm.ingredients.map(row => row.slice(0, 2)))), [
    ['SunTheanine® L-theanine', '50 mg'], ['Holy basil', '30 mg'], ['Passionflower', '10 mg'],
    ['Lemon balm', '10 mg'], ['Ashwagandha', '5 mg'],
    ['Chamomile flower extract (Matricaria chamomilla)', '5 mg'],
  ]);
  assert.ok(catalog.calm.pills.includes('5 botanicals'));
  assert.match(home, /<b>Passionflower<\/b><i>10 mg<\/i>/);
  assert.match(home, /<b>Chamomile flower extract \(Matricaria chamomilla\)<\/b><i>5 mg<\/i>/);
  assert.match(home, />10<small>mg<\/small><\/b><span class="key__l">Passionflower/);
});
test('every homepage formula panel lists exactly the product Supplement Facts names, amounts and order', () => {
  for (const sku of ['multi', 'sport', 'calm', 'sleep']) {
    const slide = home.match(new RegExp('<article class="slide" data-sku="' + sku + '"[\\s\\S]*?</article>'))?.[0];
    assert.ok(slide, `${sku}: homepage panel exists`);
    const list = slide.match(/<div class="slide__inside">[\s\S]*?<ul>([\s\S]*?)<\/ul>/)?.[1];
    assert.ok(list, `${sku}: ingredient list exists`);
    const rows = [...list.matchAll(/<li><b>([\s\S]*?)<\/b><i>([\s\S]*?)<\/i><\/li>/g)]
      .map(([, name, amount]) => [plainText(name), plainText(amount)]);
    assert.deepEqual(rows, JSON.parse(JSON.stringify(catalog[sku].ingredients.map(row => row.slice(0, 2)))),
      `${sku}: no missing, extra or mismatched active ingredients`);
    // Numeric ingredient callouts must also agree; exclude the nutrient-count callout.
    const callouts = [...slide.matchAll(/<b class="key__n">([\s\S]*?)<\/b><span class="key__l">([\s\S]*?)<\/span>/g)];
    for (const [, amountHTML, labelHTML] of callouts) {
      const label = plainText(labelHTML);
      if (label === 'Full daily panel' || label === 'Added melatonin') continue;
      const amount = plainText(amountHTML.replace('<small>', ' <small>'));
      const ingredient = catalog[sku].ingredients.find(row => row[0] === label);
      assert.ok(ingredient, `${sku}: callout ingredient ${label} exists`);
      assert.equal(amount, ingredient[1], `${sku}: callout amount for ${label}`);
    }
  }
});
test('catalog prices match approved pricing and Sleep does not claim melatonin is absent', () => {
  for (const sku of ['multi', 'sport', 'calm', 'sleep']) {
    assert.equal(catalog[sku].price, 34.95);
    assert.equal(catalog[sku].sub, 29.71);
  }
  assert.equal(catalog['duo-domore'], undefined);
  assert.equal(catalog['duo-relax'], undefined);
  assert.equal(catalog.mix2.price, 59.90);
  assert.equal(catalog.mix2.sub, 50.92);
  assert.equal(catalog.mix3.price, 84.85);
  assert.equal(catalog.mix3.sub, 72.12);
  assert.equal(catalog.stack.price, 104.85);
  assert.equal(catalog.stack.sub, 89.12);
  assert.equal(catalog.sample.price, 11.99);
  assert.equal(catalog.sample.sub, undefined);
  assert.ok(catalog.sleep.pills.includes('No added melatonin'));
  assert.ok(catalog.sleep.callouts.includes('No added melatonin'));
  assert.doesNotMatch(main, /['"]No melatonin['"]/);
});
test('creator copy identifies hypothetical terms rather than claiming verified performance', () => {
  const creators = readFileSync('creators.html', 'utf8');
  assert.match(creators, /not typical results or a program offer/);
  assert.match(creators, /earnings may be zero/);
  assert.match(creators, /20% commission, 15% audience discount, a \$45 cart, 2% clicks and 3% orders/);
  assert.doesNotMatch(creators, /using typical rates|our average cart|Free product, every month|20% of every order|Works on the whole shop/);
});
test('formula and quiz marketing describes ingredients rather than promising outcomes', () => {
  const sportsTag = '80 mg caffeine + L-theanine. No drink to carry.';
  assert.equal(catalog.sport.tag, sportsTag);
  assert.match(home, /<p class="serif-accent slide__tag">80 mg caffeine \+ L-theanine\. No drink to carry\.<\/p>/);
  const promises = /no crash|crash[- ]free|energy now|clarity on demand|recover to win|fall asleep fast(?:er)?|wake up ready|stay cool under pressure|instant (?:energy|calm|sleep|relief|focus|results?|stack)|guaranteed (?:results?|energy|sleep|relief)|works? in \d+\s*(?:min|minutes|seconds)/i;
  const files = [
    ...readdirSync('.').filter(name => name.endsWith('.html')),
    ...readdirSync('js').filter(name => name.endsWith('.js')).map(name => 'js/' + name),
    'llms.txt',
  ];
  for (const file of files) assert.doesNotMatch(readFileSync(file, 'utf8'), promises, file);
  assert.match(main, /d: '50 mg L-theanine \+ 5 botanicals'/);
  assert.match(main, /d: 'Tart cherry, saffron and B6'/);
  assert.match(main, /d: '10 vitamins and minerals'/);
});
