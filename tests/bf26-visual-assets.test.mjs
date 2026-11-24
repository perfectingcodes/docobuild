import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bf26VisualData } from '../server/bf26-visual-data.mjs';

const assetRoot = fileURLToPath(new URL('../assets/', import.meta.url));
const visualFiles = [
  ...['calm', 'energy', 'multivitamin', 'sleep'].map(name => `bf-box-${name}.webp`),
  'bf-hero-loop.mp4', 'bf-hero-poster.jpg',
  ...['ethan', 'amelia', 'pete'].flatMap(name =>
    [`bf-testimonial-${name}.mp4`, `bf-testimonial-${name}-poster.jpg`]),
];
const cardFiles = ['card-no-pills', 'card-no-water', 'card-pocket']
  .flatMap(name => [`bf26/${name}.mp4`, `bf26/${name}.jpg`]);

test('Black Friday display savings derive from canonical full-size single-box prices', () => {
  assert.deepEqual(bf26VisualData(), {
    offers: {
      mix5: { boxes: 5, cents: 7999, savingsCents: 6996 },
      buy2get1: { boxes: 3, cents: 5998, savingsCents: 2999 },
      single20: { boxes: 1, cents: 2399, savingsCents: 600 },
    },
  });
});

test('display savings are unavailable rather than invented for missing or differing regular prices', () => {
  for (const catalog of [{}, { multi: { once: 2999 } },
    { multi: { once: 2999 }, sport: { once: 3099 }, calm: { once: 2999 }, sleep: { once: 2999 } }]) {
    for (const offer of Object.values(bf26VisualData(catalog).offers)) assert.equal(offer.savingsCents, null);
  }
});

async function fixture(t) {
  const app = express();
  app.set('env', 'production');
  // The site's ordinary static middleware, with no special video route or bucket.
  app.use('/assets', express.static(assetRoot, { dotfiles: 'deny', etag: true }));
  app.use((_req, res) => res.sendStatus(404));
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  return { base: `http://127.0.0.1:${server.address().port}` };
}

test('all 12 Black Friday visual assets serve exact committed-source bytes through production static middleware', async t => {
  const { base } = await fixture(t);
  assert.equal(visualFiles.length, 12);
  for (const name of visualFiles) {
    const response = await fetch(`${base}/assets/${name}`);
    assert.equal(response.status, 200, name);
    const expected = await readFile(`${assetRoot}/${name}`);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected, name);
    const type = name.endsWith('.mp4') ? 'video/mp4' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    assert.equal(response.headers.get('content-type'), type, name);
    const head = await fetch(`${base}/assets/${name}`, { method: 'HEAD' });
    assert.equal(head.status, 200, name);
    assert.equal(Number(head.headers.get('content-length')), expected.length, name);
  }
});

test('all seven Black Friday videos support partial byte ranges for mobile playback and seeking', async t => {
  const { base } = await fixture(t);
  for (const name of [...visualFiles, ...cardFiles].filter(name => name.endsWith('.mp4'))) {
    const expected = await readFile(`${assetRoot}/${name}`);
    const response = await fetch(`${base}/assets/${name}`, { headers: { Range: 'bytes=2-99' } });
    assert.equal(response.status, 206, name);
    assert.equal(response.headers.get('content-range'), `bytes 2-99/${expected.length}`, name);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected.subarray(2, 100), name);
  }
});

test('existing value-card clips and posters also ship as ordinary static files', async t => {
  const { base } = await fixture(t);
  for (const name of cardFiles) {
    const response = await fetch(`${base}/assets/${name}`);
    assert.equal(response.status, 200, name);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(`${assetRoot}/${name}`), name);
  }
});

test('Pete has an accurate live-preview customer label; creator disclosures remain unchanged', async () => {
  const html = await readFile(new URL('../black-friday.html', import.meta.url), 'utf8');
  const cards = html.match(/<article class="bf-creator-card"[\s\S]*?<\/article>/g);
  assert.equal(cards.length, 3);
  assert.match(cards[0], /<h3>Ethan<\/h3><p>DOCO creator partner<\/p>/);
  assert.match(cards[1], /<h3>Amelia<\/h3><p>DOCO creator partner<\/p>/);
  assert.match(cards[2], /<h3>Pete<\/h3>/);
  assert.match(cards[2], /class="bf-live-customer-label">Real DOCO Customer<\/p>/);
  assert.match(cards[2], /alt="Pete"/);
  assert.doesNotMatch(cards[2], /creator partner|verified buyer/i);
  assert.match(html, /Ethan and Amelia received DOCO product\. Individual experiences vary\./);
});

test('the app and media preparation scripts have no Black Friday storage interceptors or uploads', async () => {
  const source = await readFile(new URL('../server/app.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /registerBF26Media|registerBF26VisualAssets/);
  for (const name of ['prepare-bf26-media.mjs', 'prepare-bf26-visual-assets.mjs']) {
    const script = await readFile(new URL(`../scripts/${name}`, import.meta.url), 'utf8');
    assert.doesNotMatch(script, /@replit\/object-storage|uploadFromFilename|downloadToFilename/);
  }
});
