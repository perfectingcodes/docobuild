import { Client } from '@replit/object-storage';
import { access, mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export const BF26_VISUAL_VIDEOS = new Set([
  'bf-hero-loop.mp4',
  'bf-testimonial-ethan.mp4',
  'bf-testimonial-amelia.mp4',
  'bf-testimonial-pete.mp4',
]);

// Only these four public URLs are intercepted; every other asset is unchanged.
export function createBF26VisualAssetHandler({
  production = process.env.NODE_ENV === 'production',
  localRoot = path.resolve('assets'),
  cacheRoot = path.join(os.tmpdir(), 'doco-bf26-visual-media'),
  download,
} = {}) {
  const pending = new Map();
  let client;
  const fetchFile = download || (async (key, filename) => {
    client ||= new Client();
    const result = await client.downloadToFilename(key, filename);
    if (!result.ok) throw new Error('App Storage download failed');
  });
  return async function visualAsset(req, res, next) {
    const filename = req.params.filename;
    if (!BF26_VISUAL_VIDEOS.has(filename)) return next();
    if (!production) {
      const local = path.join(localRoot, filename);
      try {
        await access(local);
        return res.sendFile(local, { maxAge: '1h' });
      } catch { /* Published copies use durable App Storage, as does a fresh preview. */ }
    }
    const cached = path.join(cacheRoot, filename);
    try {
      try { await access(cached); } catch {
        if (!pending.has(filename)) {
          const job = (async () => {
            await mkdir(cacheRoot, { recursive: true });
            await fetchFile(`bf26/visual/${filename}`, `${cached}.part`);
            await rename(`${cached}.part`, cached);
          })().catch(async error => {
            await rm(`${cached}.part`, { force: true });
            throw error;
          }).finally(() => pending.delete(filename));
          pending.set(filename, job);
        }
        await pending.get(filename);
      }
      // sendFile preserves HTTP range requests for seekable creator videos.
      return res.sendFile(cached, { maxAge: '1h' });
    } catch {
      client = undefined;
      console.error(`Black Friday visual media unavailable: ${filename}; retaining poster`);
      return res.status(404).set('Cache-Control', 'no-store').end();
    }
  };
}

export function registerBF26VisualAssets(app) {
  app.get('/assets/:filename', createBF26VisualAssetHandler());
}
