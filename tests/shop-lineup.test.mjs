import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { synchronizeShopLineup } from '../scripts/build-shop-lineup.mjs';

test('shop reuses the exact home scroller without changing its heading or other markup', () => {
  const home = readFileSync('index.html', 'utf8');
  const shop = readFileSync('shop.html', 'utf8');
  const matcher = /<div class="wild__scroller">[\s\S]*?<\/ul><\/div>/;
  const result = synchronizeShopLineup(home, shop);
  assert.equal(result.match(matcher)[0], home.match(matcher)[0]);
  assert.equal(result.replace(matcher, ''), shop.replace(matcher, ''));
  const images = [...result.match(matcher)[0].matchAll(/<img src="([^"]+)" alt="([^"]*)"/g)];
  assert.deepEqual(images.slice(0, 6).map(m => m[1]), [
    'variety', 'duo', 'energy', 'sleep', 'calm', 'multi',
  ].map(name => `assets/home/lineup-${name}.webp`));
  assert.equal(images.length, 12);
  assert.deepEqual(images.slice(0, 6).map(m => m.slice(1)), images.slice(6).map(m => m.slice(1)));
});

test('missing markup fails the build instead of silently keeping old images', () => {
  assert.throws(() => synchronizeShopLineup('', ''), /Missing home/);
  assert.throws(() => synchronizeShopLineup('<div class="wild__scroller"><ul></ul></div>', ''), /Missing shop/);
});
