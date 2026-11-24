// Exact uploaded media, with large video files kept in durable App Storage.
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Client } from '@replit/object-storage';

const uploads = {
  'bf-box-calm.webp': 'bf-box-calm_1795478808818.webp',
  'bf-box-energy.webp': 'bf-box-energy_1795478808819.webp',
  'bf-box-multivitamin.webp': 'bf-box-multivitamin_1795478808819.webp',
  'bf-box-sleep.webp': 'bf-box-sleep_1795478808819.webp',
  'bf-hero-loop.mp4': 'bf-hero-loop_1795478808819.mp4',
  'bf-hero-poster.jpg': 'bf-hero-poster_1795478808819.jpg',
  'bf-testimonial-amelia-poster.jpg': 'bf-testimonial-amelia-poster_1795478808819.jpg',
  'bf-testimonial-amelia.mp4': 'bf-testimonial-amelia_1795478808819.mp4',
  'bf-testimonial-ethan-poster.jpg': 'bf-testimonial-ethan-poster_1795478808819.jpg',
  'bf-testimonial-ethan.mp4': 'bf-testimonial-ethan_1795478808819.mp4',
  'bf-testimonial-pete-poster.jpg': 'bf-testimonial-pete-poster_1795478808820.jpg',
  'bf-testimonial-pete.mp4': 'bf-testimonial-pete_1795478808820.mp4',
};
await mkdir('generated-artifacts/bf-redesign/storage-check', { recursive: true });
for (const [filename, source] of Object.entries(uploads)) {
  await copyFile(`attached_assets/${source}`, `assets/${filename}`);
  console.log(`Copied public asset ${filename}`);
}
if (process.argv.includes('--local-only')) {
  console.log('Local preview assets prepared; durable App Storage upload was not requested.');
} else {
  const client = new Client();
  for (const filename of Object.keys(uploads).filter(name => name.endsWith('.mp4'))) {
    const dest = `assets/${filename}`;
    const result = await client.uploadFromFilename(`bf26/visual/${filename}`, dest);
    if (!result.ok) throw new Error(`App Storage upload failed for ${filename}: ${result.error?.message || 'unknown error'}`);
    const check = `generated-artifacts/bf-redesign/storage-check/${filename}`;
    const downloaded = await client.downloadToFilename(`bf26/visual/${filename}`, check);
    if (!downloaded.ok) throw new Error(`App Storage verification failed for ${filename}`);
    const digest = async file => createHash('sha256').update(await readFile(file)).digest('hex');
    if (await digest(dest) !== await digest(check)) throw new Error(`Stored bytes differ for ${filename}`);
    console.log(`Stored and verified ${filename} (${(await stat(dest)).size} bytes)`);
  }
}
