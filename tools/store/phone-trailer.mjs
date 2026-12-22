// Google Play trailer: the phone (web) build recorded in Electron (phone-record.cjs),
// framed as a phone on a 1920x1080 canvas, with the same intro/outro cards as the
// Microsoft Store trailer.
//   node tools/store/phone-trailer.mjs <out.mp4> <www-url>
// <www-url> serves mobile/www (node mobile/build-www.mjs). Needs chromium, ffmpeg, python3 (Pillow).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [outArg, url] = process.argv.slice(2);
const out = resolve(outArg);
const work = mkdtempSync(join(tmpdir(), 'skiftplan-phone-'));
const frames = join(work, 'frames');
mkdirSync(frames);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, argv) => {
  const r = spawnSync(cmd, argv, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${argv.join(' ')}\n${r.stderr}`);
  return r.stdout;
};

// Record in Electron (offscreen paint events give smooth 30 fps).
const root = resolve(here, '../..');
const r = spawnSync(join(root, 'node_modules/.bin/electron'), [join(here, 'phone-record.cjs'), frames, url], { encoding: 'utf8', timeout: 180000 });
console.log((r.stdout || '').trim());
if (r.stderr && /FEIL/.test(r.stderr)) throw new Error(r.stderr);
const scenes = JSON.parse(readFileSync(join(frames, 'scenes.json'), 'utf8'));

// --- Frame on a 1920x1080 canvas ---------------------------------------------------
const SW = 560, SH = Math.round(SW * 16 / 9); // screen 560x996
const X = (1920 - SW) / 2, Y = (1080 - SH) / 2;
run('python3', ['-I', '-c', `
import sys
from PIL import Image, ImageDraw
w, SW, SH, X, Y = sys.argv[1], ${SW}, ${SH}, ${X}, ${Y}
bg = Image.new('RGB', (1920, 1080), '#E9EDF0')
d = ImageDraw.Draw(bg)
b = 14
d.rounded_rectangle((X - b, Y - b, X + SW + b, Y + SH + b), radius=62, fill='#1B2836')
bg.save(w + '/bg.png')
m = Image.new('L', (SW, SH), 0)
ImageDraw.Draw(m).rounded_rectangle((0, 0, SW - 1, SH - 1), radius=48, fill=255)
m.save(w + '/mask.png')
`, work]);

const enc = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', '30'];
const clips = [];
const card = (kind, secs) => {
  const png = join(work, `${kind}.png`);
  run('chromium', ['--headless=new', '--allow-file-access-from-files', '--hide-scrollbars', '--virtual-time-budget=4000',
    `--screenshot=${png}`, '--window-size=1920,1080', `file://${join(here, 'msstore-art.html')}?kind=${kind}&style=buer`]);
  const f = join(work, `${kind}.mp4`);
  run('ffmpeg', ['-y', '-loop', '1', '-t', String(secs), '-i', png, '-vf', 'scale=1920:1080,setsar=1,fps=30', ...enc, f]);
  clips.push(f);
};
card('intro', 3);
for (const s of scenes) {
  if (!s.frames) continue;
  const f = join(work, `${s.name}.mp4`);
  run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', join(frames, s.name, 'list.txt'),
    '-loop', '1', '-i', join(work, 'bg.png'), '-loop', '1', '-i', join(work, 'mask.png'),
    '-filter_complex', `[0:v]fps=30,scale=${SW}:${SH}:flags=lanczos,format=rgba[s];[2:v]format=gray,scale=${SW}:${SH}[m];[s][m]alphamerge[sm];[1:v][sm]overlay=${X}:${Y}:shortest=1,setsar=1,format=yuv420p[v]`,
    '-map', '[v]', '-t', s.seconds.toFixed(3), ...enc, f]);
  clips.push(f);
}
card('outro', 3.5);

const fade = 0.4;
const dur = clips.map((f) => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])));
let graph = '', prev = '[0:v]', at = 0;
for (let i = 1; i < clips.length; i++) {
  at += dur[i - 1] - fade;
  const label = i === clips.length - 1 ? '[v]' : `[x${i}]`;
  graph += `${prev}[${i}:v]xfade=transition=fade:duration=${fade}:offset=${at.toFixed(3)}${label};`;
  prev = label;
}
const total = dur.reduce((a, b) => a + b, 0) - fade * (clips.length - 1);
graph += `[v]fade=t=out:st=${(total - 0.6).toFixed(3)}:d=0.6[vo]`;
run('ffmpeg', ['-y', ...clips.flatMap((f) => ['-i', f]), '-f', 'lavfi', '-t', total.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo',
  '-filter_complex', graph, '-map', '[vo]', '-map', `${clips.length}:a`,
  '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30', '-crf', '16',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-t', total.toFixed(3), out]);
rmSync(work, { recursive: true, force: true });
console.log(`trailer: ${out} (${total.toFixed(1)} s)`);
