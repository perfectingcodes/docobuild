import { Client } from '@replit/object-storage';
import { mkdir, access, rm, rename } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { registerBF26VisualAssets } from './bf26-visual-assets.mjs';

const files = new Set(['hero', 'card-no-pills', 'card-no-water', 'card-pocket']
  .flatMap(name => [`${name}.mp4`, `${name}.jpg`]));
const inFlight = new Map();
const cache = path.join(os.tmpdir(), 'doco-bf26-media');
let client;

export function registerBF26Media(app) {
  registerBF26VisualAssets(app);
  app.get('/media/bf26/:filename', async (req, res) => {
    const { filename } = req.params;
    if (!files.has(filename)) return res.sendStatus(404);
    // Optimized build outputs are available locally only in the development preview.
    // Published instances always read durable App Storage; no large Git assets needed.
    const local = path.resolve('generated-artifacts/bf26-media', filename);
    if (process.env.NODE_ENV !== 'production') {
      try {
        await access(local);
        return res.sendFile(local, { maxAge: '1h' });
      } catch { /* Fetch the durable copy when a local preview copy isn't present. */ }
    }
    const dest = path.join(cache, filename);
    try {
      try { await access(dest); } catch {
        if (!inFlight.has(filename)) {
          const download = (async () => {
            await mkdir(cache, { recursive: true });
            client ||= new Client();
            const result = await client.downloadToFilename(`bf26/${filename}`, `${dest}.part`);
            if (!result.ok) throw new Error('App Storage download failed');
            await rename(`${dest}.part`, dest);
          })().catch(async error => {
            await rm(`${dest}.part`, { force: true });
            throw error;
          }).finally(() => inFlight.delete(filename));
          inFlight.set(filename, download);
        }
        await inFlight.get(filename);
      }
      return res.sendFile(dest, { maxAge: '1h' });
    } catch {
      client = undefined; // Allow a newly configured bucket to recover without a restart.
      console.error(`Black Friday media unavailable: ${filename}; showing photo fallback`);
      return res.status(404).set('Cache-Control', 'no-store').end();
    }
  });
}
