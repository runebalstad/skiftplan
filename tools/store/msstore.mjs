// Microsoft Store listing art and trailer.
//   node tools/store/msstore.mjs <out-dir> [--trailer] [--style arcs|buer]
// Writes poster (2:3), box art (1:1), super hero art (16:9) and app tile icons.
// With --trailer it also records the desktop app and builds a 1920x1080 MP4
// to the Store's trailer spec, plus its thumbnail. Needs chromium, ffmpeg, python3 (Pillow).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultData } from '../../src/lib/store.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = process.argv.slice(2);
const out = resolve(args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--style') || 'store/msstore/grafikk');
const style = args.includes('--style') ? args[args.indexOf('--style') + 1] : 'arcs';
const work = mkdtempSync(join(tmpdir(), 'skiftplan-msstore-'));
mkdirSync(out, { recursive: true });

const run = (cmd, argv, opts = {}) => {
  const r = spawnSync(cmd, argv, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${argv.join(' ')}\n${r.stderr || r.stdout}`);
  return r.stdout;
};
const resize = (src, dst, w, h) =>
  run('python3', ['-I', '-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGBA").resize((int(sys.argv[3]), int(sys.argv[4])), Image.LANCZOS).save(sys.argv[2], optimize=True)', src, dst, String(w), String(h)]);

// --- Still art ------------------------------------------------------------------
const SIZES = { hero: [3840, 2160], poster: [1440, 2160], box: [2160, 2160], intro: [1920, 1080], outro: [1920, 1080] };
function render(kind) {
  const [w, h] = SIZES[kind];
  const file = join(work, `${kind}.png`);
  run('chromium', ['--headless=new', '--allow-file-access-from-files', '--hide-scrollbars', '--virtual-time-budget=4000',
    `--screenshot=${file}`, `--window-size=${w},${h}`, `file://${join(here, 'msstore-art.html')}?kind=${kind}&style=${style}`]);
  return file;
}
const hero = render('hero');
resize(hero, join(out, 'superhero-3840x2160.png'), 3840, 2160);
resize(hero, join(out, 'superhero-1920x1080.png'), 1920, 1080);
const poster = render('poster');
resize(poster, join(out, 'poster-1440x2160.png'), 1440, 2160);
resize(poster, join(out, 'poster-720x1080.png'), 720, 1080);
const box = render('box');
resize(box, join(out, 'box-2160x2160.png'), 2160, 2160);
resize(box, join(out, 'box-1080x1080.png'), 1080, 1080);
const tile = join(root, `store/msstore/logo-300-${style}.png`);
for (const s of [300, 150, 71]) resize(tile, join(out, `tile-${s}.png`), s, s);
console.log('bilder:', out);

// --- Trailer --------------------------------------------------------------------
if (args.includes('--trailer')) {
  const data = defaultData();
  data.configured = true;
  data.myTeam = 'C';
  data.settings.showSchool = true;
  data.friends = [{ id: 'f1', name: 'Kari', team: 'A' }, { id: 'f2', name: 'Ola', team: 'C' }, { id: 'f3', name: 'Frode', team: 'E' }];
  data.countdowns = [{ id: 'c1', name: 'Julaften', date: '2026-12-24', repeat: true, show: true }, { id: 'c2', name: 'Sommerferie', date: '2027-07-05', repeat: false, show: true }];
  data.notes = { '2026-12-22': 'Tannlege kl 10' };
  const dataDir = join(work, 'data');
  mkdirSync(dataDir);
  writeFileSync(join(dataDir, 'skiftplan.json'), JSON.stringify(data));

  const go = (body) => `(async () => { const t = window.__t; ${body} })()`;
  const steps = [
    { name: 'thumb', js: readFileSync(join(here, 'trailer-player.js'), 'utf8'), wait: 2500 },
    { name: 'month', record: 700, js: go(`await t.wait(500);
      await t.click('.nav button', 'Neste måned'); await t.wait(1400);
      await t.click('.nav button', 'Neste måned'); await t.wait(1400);
      await t.click('.nav button', 'I dag'); await t.wait(300);`) },
    { name: 'teams', record: 600, js: go(`
      await t.click('.teams .team-chip', 'A'); await t.wait(1300);
      await t.click('.teams .team-chip', 'E'); await t.wait(1300);
      await t.click('.teams .team-chip', 'C'); await t.wait(300);`) },
    { name: 'year', record: 400, js: go(`await t.click('.seg button', 'År'); await t.wait(2600);`) },
    { name: 'reset1', js: go(`t.hide(); t.find('.seg button', 'Måned').click();`) },
    { name: 'alerts', record: 300, js: go(`
      await t.click('.actions button', 'Oppsett'); await t.wait(1000);
      await t.click('[role=tab]', 'Varsler'); await t.wait(2600);`) },
    { name: 'reset2', js: go(`t.hide(); document.getElementById('dlg').close();`) },
    { name: 'dark', record: 300, js: go(`await t.wait(900);
      const m = await import('./state.js'); m.state.data.settings.theme = 'skiftplan-natt'; m.commit();
      await t.wait(2600);`) },
  ];
  const shots = join(work, 'shots');
  mkdirSync(shots);
  run(join(root, 'node_modules/.bin/electron'), ['.'], {
    cwd: root,
    env: { ...process.env, SKIFTPLAN_DATA_DIR: dataDir, SKIFTPLAN_SHOTS: JSON.stringify({ dir: shots, width: 1920, height: 1080, steps }) },
    timeout: 120000,
  });

  const scale = 'scale=1920:1080:flags=lanczos,setsar=1,fps=30,format=yuv420p';
  const enc = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '10'];
  const clips = [];
  const card = (name, secs) => {
    const f = join(work, `${name}.mp4`);
    run('ffmpeg', ['-y', '-loop', '1', '-t', String(secs), '-i', render(name), '-vf', scale, ...enc, f]);
    clips.push(f);
  };
  card('intro', 3.2);
  for (const s of steps.filter((x) => x.record)) {
    const f = join(work, `${s.name}.mp4`);
    if (!existsSync(join(shots, s.name, 'list.txt'))) throw new Error(`mangler opptak: ${s.name}`);
    run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', join(shots, s.name, 'list.txt'), '-vf', scale, ...enc, f]);
    clips.push(f);
  }
  card('outro', 3.6);

  // Crossfade every clip into the next, then encode to the Store's MP4 spec:
  // H.264 High, 2 B-frames, closed GOP of half the frame rate, AAC-LC stereo 48 kHz.
  const fade = 0.5;
  const dur = clips.map((f) => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])));
  let graph = '';
  let prev = '[0:v]';
  let at = 0;
  for (let i = 1; i < clips.length; i++) {
    at += dur[i - 1] - fade;
    const label = i === clips.length - 1 ? '[v]' : `[x${i}]`;
    graph += `${prev}[${i}:v]xfade=transition=fade:duration=${fade}:offset=${at.toFixed(3)}${label};`;
    prev = label;
  }
  const total = dur.reduce((a, b) => a + b, 0) - fade * (clips.length - 1);
  graph += `[v]fade=t=out:st=${(total - 0.6).toFixed(3)}:d=0.6[vo]`;
  const mp4 = join(out, 'skiftplan-trailer-1920x1080.mp4');
  run('ffmpeg', ['-y', ...clips.flatMap((f) => ['-i', f]), '-f', 'lavfi', '-t', total.toFixed(3), '-i', 'anullsrc=r=48000:cl=stereo',
    '-filter_complex', graph, '-map', '[vo]', '-map', `${clips.length}:a`,
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30',
    '-b:v', '50M', '-maxrate', '50M', '-bufsize', '100M', '-bf', '2', '-g', '15', '-keyint_min', '15', '-sc_threshold', '0', '-flags', '+cgop', '-coder', '1',
    '-c:a', 'aac', '-b:a', '384k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', '-t', total.toFixed(3), mp4]);
  resize(join(shots, 'thumb.png'), join(out, 'trailer-thumbnail-1920x1080.png'), 1920, 1080);
  console.log(`trailer: ${mp4} (${total.toFixed(1)} s)`);
}
rmSync(work, { recursive: true, force: true });
