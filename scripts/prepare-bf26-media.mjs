import { mkdir, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const clips = {
  'card-no-pills': 'attached_assets/IMG_0531_1795231324394.MOV',
  'card-no-water': 'attached_assets/DOCO_Sleep_Ad_9x16_Reels-Stories_1795230781428.mp4',
  'card-pocket': 'attached_assets/DOCO_Amelia_Review_Reel_1080x1920_1795230764932.mp4',
};
const dir = 'assets/bf26';
await mkdir(dir, { recursive: true });
function ffmpeg(args) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Video conversion failed');
}
{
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
console.log('Commit these static files; the normal build includes them without external storage.');
