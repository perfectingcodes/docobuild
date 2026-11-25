// Homepage-only derivatives. Originals and Black Friday assets remain untouched.
import { mkdir, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const dir = 'assets/home';
await mkdir(dir, { recursive: true });
function convert(args) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (result.status) throw new Error('Homepage media conversion failed');
}
const photos = {
  'lineup-variety': 'doco_variety_1795577427194.jpeg',
  'lineup-duo': 'DOCO_duo_1795577427194.png',
  'lineup-energy': 'DOCO_IMAGES_3_1795577427194.png',
  'lineup-sleep': 'doco_sleep_1795577427194.jpg',
  'lineup-calm': 'doco_stress_1795577427194.jpg',
  'lineup-multi': 'DOCO_IMAGES_1795577432851.png',
};
const sachets = {
  'sachet-sleep': 'Isolated_purple_DOCO_sleep_sachet-4_1795577432851.png',
  'sachet-multi': 'Orange_DOCO_multivitamin_sachet-3_1795577432851.png',
  'sachet-calm': 'Powder_Blue_DOCO_Calm_Stress_Sachet-2_1795577439841.png',
  'sachet-sport': 'Red_DOCO_sports_energy_sachet-1_1795577439841.png',
};
for (const [name, source] of Object.entries({ ...photos, ...sachets })) {
  const sachet = name.startsWith('sachet');
  // The uploaded sachets already have alpha; preserve it, including white lettering.
  const max = sachet ? 800 : 960;
  convert(['-i', `attached_assets/${source}`, '-vf', `scale='min(${max},iw)':'min(${max},ih)':force_original_aspect_ratio=decrease`,
    '-frames:v', '1', '-c:v', 'libwebp', '-quality', sachet ? '58' : '62', '-compression_level', '6', `${dir}/${name}.webp`]);
}
const videos = {
  'hero-jessica': { source: 'assets/bf26/card-no-water.mp4', bitrate: '70k' },
  amelia: { source: 'assets/bf26/card-pocket.mp4', bitrate: '100k', duration: '10' },
  pete: { source: 'assets/bf-testimonial-pete.mp4', bitrate: '100k', duration: '10' },
};
for (const [name, { source, bitrate, duration }] of Object.entries(videos)) {
  // Silent lightweight loops; preserve the full original clips used by Black Friday.
  convert(['-i', source, ...(duration ? ['-t', duration] : []), '-map', '0:v:0', '-an', '-vf', 'scale=480:-2,setsar=1,fps=20',
    '-c:v', 'libx264', '-preset', 'slow', '-b:v', bitrate, '-maxrate', '190k', '-bufsize', '380k',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${dir}/${name}.mp4`]);
  convert(['-i', `${dir}/${name}.mp4`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '78', `${dir}/${name}.webp`]);
  console.log(name, (await stat(`${dir}/${name}.mp4`)).size);
}
if ((await stat(`${dir}/hero-jessica.mp4`)).size >= 1500000) throw new Error('Hero exceeds 1.5 MB budget');
