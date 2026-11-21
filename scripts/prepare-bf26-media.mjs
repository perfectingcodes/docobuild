import { mkdir, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { Client } from '@replit/object-storage';

const clips = {
  hero: 'attached_assets/DOCO_Four_Strips_Taste_Test_Reel_1080x1920_1795230768799.mp4',
  'card-no-pills': 'attached_assets/IMG_0531_1795231324394.MOV',
  'card-no-water': 'attached_assets/DOCO_Sleep_Ad_9x16_Reels-Stories_1795230781428.mp4',
  'card-pocket': 'attached_assets/DOCO_Amelia_Review_Reel_1080x1920_1795230764932.mp4',
};
const dir = 'generated-artifacts/bf26-media';
await mkdir(dir, { recursive: true });
function ffmpeg(args) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Video conversion failed');
}
if (!process.argv.includes('--upload-only')) {
  for (const [name, source] of Object.entries(clips)) {
    // Mobile-friendly H.264, silent, full clip duration, correctly auto-rotated.
    ffmpeg(['-i', source, '-map', '0:v:0', '-an', '-vf',
      'scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,fps=24',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '28', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', `${dir}/${name}.mp4`]);
    ffmpeg(['-i', `${dir}/${name}.mp4`, '-frames:v', '1', '-q:v', '2', `${dir}/${name}.jpg`]);
    console.log(`${name}: ${((await stat(`${dir}/${name}.mp4`)).size / 1048576).toFixed(2)} MB`);
  }
}
if (process.argv.includes('--upload') || process.argv.includes('--upload-only')) {
  const client = new Client();
  for (const name of Object.keys(clips)) {
    for (const ext of ['mp4', 'jpg']) {
      const filename = `${name}.${ext}`;
      const result = await client.uploadFromFilename(`bf26/${filename}`, `${dir}/${filename}`);
      if (!result.ok) throw new Error(`Could not upload ${filename}: ${result.error?.message || 'App Storage error'}`);
      console.log(`Uploaded ${filename} to App Storage`);
    }
  }
}
