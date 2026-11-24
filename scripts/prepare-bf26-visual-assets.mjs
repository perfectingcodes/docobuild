// Exact uploaded media, committed in assets/ and copied by the normal site build.
import { copyFile, mkdir } from 'node:fs/promises';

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
await mkdir('assets', { recursive: true });
for (const [filename, source] of Object.entries(uploads)) {
  await copyFile(`attached_assets/${source}`, `assets/${filename}`);
  console.log(`Copied public asset ${filename}`);
}
console.log('All 12 public assets are ready for the normal static build; no external storage is used.');
