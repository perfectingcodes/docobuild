import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { bf26VisualData } from '../server/bf26-visual-data.mjs';
import { createBF26VisualAssetHandler, BF26_VISUAL_VIDEOS } from '../server/bf26-visual-assets.mjs';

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

async function fixture(t, options = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'bf26-visual-test-'));
  const localRoot = path.join(root, 'assets');
  await mkdir(localRoot);
  const app = express();
  app.get('/assets/:filename', createBF26VisualAssetHandler({
    localRoot, cacheRoot: path.join(root, 'cache'), ...options,
  }));
  app.use((_req, res) => res.sendStatus(404));
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  return { base: `http://127.0.0.1:${server.address().port}`, localRoot };
}

test('visual asset route touches only the four named video URLs', async t => {
  let downloads = 0;
  const { base } = await fixture(t, { production: true, download: async () => { downloads++; } });
  assert.equal(BF26_VISUAL_VIDEOS.size, 4);
  for (const name of ['logo-orange.png', 'random.mp4', 'bf26-visual-data.json', '..%2Fprivate.mp4']) {
    assert.equal((await fetch(`${base}/assets/${name}`)).status, 404);
  }
  assert.equal(downloads, 0);
});

test('preview serves exact local videos and supports byte-range playback', async t => {
  const { base, localRoot } = await fixture(t, {
    production: false,
    download: async () => assert.fail('Local preview must not download existing media'),
  });
  await writeFile(path.join(localRoot, 'bf-hero-loop.mp4'), '0123456789abcdef');
  const response = await fetch(`${base}/assets/bf-hero-loop.mp4`, { headers: { Range: 'bytes=2-5' } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-type'), 'video/mp4');
  assert.equal(response.headers.get('content-range'), 'bytes 2-5/16');
  assert.equal(await response.text(), '2345');
});

test('published video route reads durable storage rather than relying on a workspace file', async t => {
  let downloads = 0;
  const { base, localRoot } = await fixture(t, {
    production: true,
    download: async (key, dest) => {
      assert.equal(key, 'bf26/visual/bf-testimonial-ethan.mp4');
      downloads++;
      await writeFile(dest, 'durable video bytes');
    },
  });
  await writeFile(path.join(localRoot, 'bf-testimonial-ethan.mp4'), 'wrong local bytes');
  for (let i = 0; i < 2; i++) {
    const response = await fetch(`${base}/assets/bf-testimonial-ethan.mp4`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'durable video bytes');
  }
  assert.equal(downloads, 1, 'The durable download is cached');
});

test('failed storage requests return a clear 404 and can recover on retry', async t => {
  let attempts = 0;
  const { base } = await fixture(t, {
    production: true,
    download: async (_key, dest) => {
      if (++attempts === 1) throw new Error('Expected test outage');
      await writeFile(dest, 'recovered media');
    },
  });
  const failed = await fetch(`${base}/assets/bf-testimonial-pete.mp4`);
  assert.equal(failed.status, 404);
  assert.equal(failed.headers.get('cache-control'), 'no-store');
  const recovered = await fetch(`${base}/assets/bf-testimonial-pete.mp4`);
  assert.equal(recovered.status, 200);
  assert.equal(await recovered.text(), 'recovered media');
});
