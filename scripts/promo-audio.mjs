// Builds the soundtrack for promo/trainers-promo.html: voice-over + an original music bed made here in code.
// Usage: node scripts/promo-audio.mjs out.wav [--film=partners] [--music-only]
// Voice: put recordings in promo/vo/ named like the lines in the film (0a.wav ... 8c.wav; 44.1 kHz 16-bit mono). The current ones are
// the open Kokoro-82M voice "af_heart" (Apache 2.0).
// Any line without a recording uses a macOS system voice as a GUIDE ONLY; it is not for publishing.
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// --film=partners builds the film for trainers who don't use DOCO; its recordings are in promo/vo-partners/.
const FILM = (process.argv.find(a => a.startsWith('--film=')) || '--film=trainers').slice(7), VOX = FILM === 'trainers' ? 'promo/vo' : `promo/vo-${FILM}`;
const SR = 44100, html = readFileSync(`promo/${FILM}-promo.html`, 'utf8');
const VO = JSON.parse(html.match(/\/\*VO\*\/([\s\S]*?)\/\*END\*\//)[1]);
const starts = [...html.matchAll(/class="sc [^"]*" data-s="([\d.]+) ([\d.]+)"/g)].map(m => [+m[1], +m[2]]);
const DUR = starts.at(-1)[1], N = Math.round(DUR * SR), tmp = mkdtempSync(join(tmpdir(), 'doco-vo-'));

function wav(file) {
  const b = readFileSync(file); let i = 12, rate = SR, ch = 1, bits = 16;
  while (i < b.length) { const id = b.toString('latin1', i, i + 4), n = b.readUInt32LE(i + 4);
    if (id === 'fmt ') { ch = b.readUInt16LE(i + 10); rate = b.readUInt32LE(i + 12); bits = b.readUInt16LE(i + 22); }
    if (id === 'data') { if (rate !== SR || bits !== 16) throw new Error(file + ' must be 44.1 kHz, 16-bit'); const len = Math.min(n, b.length - i - 8), o = new Float32Array(Math.floor(len / 2 / ch)); for (let k = 0; k < o.length; k++) o[k] = b.readInt16LE(i + 8 + k * 2 * ch) / 32768; return o; }
    i += 8 + n + (n & 1); }
  throw new Error('No audio in ' + file);
}
const spoken = t => t.replaceAll('DOCO', 'doo-co').replace('docostrips.com/trainers', 'doo-co strips dot com, slash trainers').replaceAll('’', "'");
const voice = new Float32Array(N); let guides = 0, room = Infinity;
const musicOnly = process.argv.includes('--music-only');
(musicOnly ? [] : VO).forEach(([id, sc, off, text], n) => {
  let file = `${VOX}/${id}.wav`;
  if (!existsSync(file)) { guides++; file = join(tmp, id + '.wav'); execFileSync('say', ['-v', 'Samantha', '-r', '168', '--file-format=WAVE', '--data-format=LEI16@44100', '-o', file, spoken(text)]); }
  let x = wav(file), a = 0, z = x.length; while (a < z && Math.abs(x[a]) < .008) a++; while (z > a && Math.abs(x[z - 1]) < .008) z--; x = x.slice(a, z);
  // High-pass, then level every line to the same loudness.
  // The natural voice is made at 24 kHz: take off everything above what it really holds.
  for (const q of [.54, 1.31]) { const w0 = 2 * Math.PI * 10500 / SR, al = Math.sin(w0) / (2 * q), cs = Math.cos(w0), a0 = 1 + al; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = ((1 - cs) / 2 * (x[i] + 2 * x1 + x2) + 2 * cs * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; x[i] = v; } }
  let lp = 0; for (let i = 0; i < x.length; i++) { lp += .0115 * (x[i] - lp); x[i] -= lp; }
  let e = 0, c = 0; for (const v of x) if (Math.abs(v) > .01) { e += v * v; c++; } const g = .12 / Math.sqrt(e / Math.max(1, c));
  const at = Math.round((starts[sc][0] + off) * SR), next = VO[n + 1] ? starts[VO[n + 1][1]][0] + VO[n + 1][2] : DUR;
  room = Math.min(room, next - at / SR - x.length / SR); if (at / SR + x.length / SR > next) console.warn(`Line ${id} runs into the next one by ${(at / SR + x.length / SR - next).toFixed(2)}s`);
  for (let i = 0; i < x.length && at + i < N; i++) voice[at + i] += x[i] * g * Math.min(1, i / 200, (x.length - i) / 400);
});

/* ---- music: 100 bpm, F - Am - C - G, warm chords, soft pluck, light drums ---- */
const L = new Float32Array(N), R = new Float32Array(N), BEAT = .6, BAR = 2.4, hz = m => 440 * 2 ** ((m - 69) / 12);
const CH = [[53, 57, 60, 64], [57, 60, 64, 67], [48, 55, 60, 64], [55, 59, 62, 67]], BASS = [41, 45, 36, 43];
let seed = 7; const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
const add = (t, len, fn, gain, pan = 0) => { const s = Math.round(t * SR), n = Math.round(len * SR), l = gain * Math.sqrt((1 - pan) / 2), r = gain * Math.sqrt((1 + pan) / 2); for (let i = 0; i < n && s + i < N; i++) { if (s + i < 0) continue; const v = fn(i / SR); L[s + i] += v * l; R[s + i] += v * r; } };
const TAU = Math.PI * 2, outro = starts.at(-1)[0];
for (let b = 0; b * BAR < DUR; b++) {
  const t = b * BAR, c = b % 4, full = t >= 2.3 && t < DUR - 4;
  CH[c].forEach((m, i) => { const f = hz(m); add(t, BAR + .5, x => { const env = Math.min(1, x / .35) * Math.min(1, Math.max(0, (BAR + .5 - x) / .5)); return env * (Math.sin(TAU * f * x) + .35 * Math.sin(TAU * f * 1.003 * 2 * x) + .16 * Math.sin(TAU * f * .998 * 3 * x)); }, .042, (i - 1.5) * .35); });
  if (!full) continue;
  for (let q = 0; q < 4; q++) {
    const at = t + q * BEAT;
    if (q % 2 === 0) add(at, .35, x => Math.sin(TAU * (48 * x + 7 * (1 - Math.exp(-x * 28)))) * Math.exp(-x * 11), .3);
    else add(at, .16, x => noise() * Math.exp(-x * 30), .05, .1);
    add(at + BEAT / 2, .05, x => noise() * Math.exp(-x * 90), .035, -.25);
    add(at, BEAT * .9, x => { const f = hz(BASS[c]); return (Math.sin(TAU * f * x) + .3 * Math.sin(TAU * 2 * f * x)) * Math.min(1, x / .01) * Math.exp(-x * 3.4); }, .13);
  }
  for (let e = 0; e < 8; e++) { if ([1, 4].includes(e)) continue; const f = hz(CH[c][[0, 2, 1, 3, 2, 1, 3, 2][e]] + 12); [[0, .06, .3], [.45, .02, -.5]].forEach(([d, g, p]) => add(t + e * BEAT / 2 + d, .5, x => (Math.sin(TAU * f * x) + .3 * Math.sin(TAU * 2 * f * x) * Math.exp(-x * 12)) * Math.min(1, x / .004) * Math.exp(-x * 9), g, p)); }
}
// A soft air sweep under each scene change.
for (const at of [2.2, ...starts.slice(1).map(s => s[0] - .45)]) { let lp = 0; add(at, .95, x => { const e = Math.sin(Math.PI * Math.min(1, x / .95)) ** 2; lp += (.03 + .22 * e) * (noise() - lp); return lp * e; }, .16); }

// Duck the music under the voice, fade the ends, and limit.
const mix = [new Float32Array(N), new Float32Array(N)]; let env = 0, peak = 0; const out = Buffer.alloc(44 + N * 4);
for (let i = 0; i < N; i++) {
  let target = 0; if (i % 32 === 0) { for (let k = 0; k < 4000; k += 80) target = Math.max(target, Math.abs(voice[Math.min(N - 1, i + k)])); target = target > .02 ? 1 : 0; env += (target - env) * (target > env ? .012 : .0022); }
  const t = i / SR, m = .95 * (1 - .58 * env) * Math.min(1, t / .8, (DUR - t) / 3);
  [L, R].forEach((ch, k) => { const v = ch[i] * m + voice[i]; peak = Math.max(peak, Math.abs(v)); mix[k][i] = v; });
}
// Bring the loudest moment to just under full scale; only stray peaks are rounded off.
const lift = Math.min(1.6, 1.15 / peak); for (let i = 0; i < N; i++) for (const k of [0, 1]) { let v = mix[k][i] * lift; const a = Math.abs(v); if (a > .7) v = Math.sign(v) * (.7 + .22 * Math.tanh((a - .7) / .22)); out.writeInt16LE(Math.round(v * 32767), 44 + i * 4 + k * 2); }
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 4, 40);
writeFileSync(process.argv[2] || 'promo/doco-trainers-audio.wav', out);
if (musicOnly) { console.log(DUR + 's, music only, peak ' + peak.toFixed(2)); process.exit(0); }
const rms = (x, on) => { let e = 0, c = 0; for (let i = 0; i < N; i += 3) if (on(i)) { e += x[i] ** 2; c++; } return (10 * Math.log10(e / c)).toFixed(1); };
console.log(`${DUR}s, ${guides} of ${VO.length} lines use the guide voice. Peak ${peak.toFixed(2)}. Voice ${rms(voice, i => Math.abs(voice[i]) > .01)} dB, music ${rms(L, i => i > 5 * SR)} dB before ducking. Tightest gap between lines ${room.toFixed(2)}s.`);
