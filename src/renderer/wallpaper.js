import { h, toast } from './ui.js';
import { state, teamById } from './state.js';
import { openDialog } from './dialogs.js';
import { MONTHS, day, addDays, weekdayIndex, daysInMonth, sameDay, today, capitalize, WEEKDAYS_SHORT } from '../lib/dates.js';
import { shiftFor } from '../lib/shifts.js';
import { isRedDay } from '../lib/holidays.js';

const opts = { image: null, imageName: '', fit: 'fill', side: 'right', months: 2, team: null };

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bildet kunne ikke leses.'));
    img.src = url;
  });
}

function drawBackground(ctx, W, H, img, fit) {
  ctx.fillStyle = '#1B2836';
  ctx.fillRect(0, 0, W, H);
  if (!img) return;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (fit === 'stretch') return ctx.drawImage(img, 0, 0, W, H);
  if (fit === 'tile') {
    ctx.fillStyle = ctx.createPattern(img, 'repeat');
    return ctx.fillRect(0, 0, W, H);
  }
  if (fit === 'center') return ctx.drawImage(img, (W - iw) / 2, (H - ih) / 2);
  const s = Math.max(W / iw, H / ih); // fill
  ctx.drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s);
}

function roundRect(ctx, x, y, w, hgt, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, hgt, r);
}

/** Draws the calendar panel. All sizes scale with the screen height. */
function drawCalendar(ctx, W, H, { side, months, team }) {
  const u = H / 1080; // design unit: 1080p
  const cell = 46 * u;
  const gridW = cell * 7;
  const padX = 28 * u;
  const monthH = 52 * u + cell * 0.7 + cell * 6;
  const panelW = gridW + padX * 2;
  const panelH = 36 * u + monthH * months + 56 * u;
  const x0 = side === 'right' ? W - panelW - 64 * u : 64 * u;
  const y0 = Math.max(40 * u, (H - panelH) / 2);

  ctx.save();
  ctx.fillStyle = 'rgba(27, 40, 54, 0.82)';
  roundRect(ctx, x0, y0, panelW, panelH, 14 * u);
  ctx.fill();

  const now = today();
  let y = y0 + 36 * u;
  const start = day(now.getFullYear(), now.getMonth(), 1);
  for (let k = 0; k < months; k++) {
    const first = day(start.getFullYear(), start.getMonth() + k, 1);
    const m = first.getMonth();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 ${30 * u}px "Barlow Condensed"`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText(`${capitalize(MONTHS[m])} ${first.getFullYear()}`, x0 + padX, y + 26 * u);
    y += 52 * u;

    ctx.font = `500 ${15 * u}px Barlow`;
    ctx.textAlign = 'center';
    WEEKDAYS_SHORT.forEach((w, i) => {
      ctx.fillStyle = i === 6 ? '#F0928E' : 'rgba(255,255,255,0.6)';
      ctx.fillText(w, x0 + padX + cell * i + cell / 2, y + 12 * u);
    });
    y += cell * 0.7;

    const gridStart = addDays(first, -weekdayIndex(first));
    const weeks = Math.ceil((weekdayIndex(first) + daysInMonth(first.getFullYear(), m)) / 7);
    for (let w = 0; w < weeks; w++) {
      for (let i = 0; i < 7; i++) {
        const d = addDays(gridStart, w * 7 + i);
        if (d.getMonth() !== m) continue;
        const cx = x0 + padX + cell * i;
        const cy = y + cell * w;
        const s = shiftFor(state.data, team, d);
        if (s) {
          ctx.fillStyle = s.color;
          const joinL = i > 0 && shiftFor(state.data, team, addDays(d, -1))?.code === s.code && d.getDate() > 1;
          const joinR = i < 6 && shiftFor(state.data, team, addDays(d, 1))?.code === s.code && d.getDate() < daysInMonth(first.getFullYear(), m);
          const bx = cx + (joinL ? 0 : 3 * u);
          const bw = cell - (joinL ? 0 : 3 * u) - (joinR ? 0 : 3 * u);
          roundRect(ctx, bx, cy + cell - 12 * u, bw, 7 * u, [joinL ? 0 : 3.5 * u, joinR ? 0 : 3.5 * u, joinR ? 0 : 3.5 * u, joinL ? 0 : 3.5 * u]);
          ctx.fill();
        }
        if (sameDay(d, now)) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2 * u;
          roundRect(ctx, cx + 4 * u, cy + 2 * u, cell - 8 * u, cell - 6 * u, 6 * u);
          ctx.stroke();
        }
        ctx.fillStyle = isRedDay(d) ? '#F0928E' : '#FFFFFF';
        ctx.font = `600 ${21 * u}px "Barlow Condensed"`;
        ctx.fillText(String(d.getDate()), cx + cell / 2, cy + cell * 0.55);
      }
    }
    y += cell * 6;
  }

  // Legend
  ctx.textAlign = 'left';
  ctx.font = `500 ${15 * u}px Barlow`;
  let lx = x0 + padX;
  const ly = y0 + panelH - 28 * u;
  const t = teamById(team);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(t ? t.name : '', lx, ly);
  lx += ctx.measureText(t ? t.name : '').width + 18 * u;
  for (const s of state.data.shifts) {
    ctx.fillStyle = s.color;
    roundRect(ctx, lx, ly - 11 * u, 12 * u, 12 * u, 3 * u);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(s.name, lx + 18 * u, ly);
    lx += ctx.measureText(s.name).width + 36 * u;
  }
  ctx.restore();
}

async function render(canvas, size) {
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  await Promise.all([document.fonts.load('600 20px "Barlow Condensed"'), document.fonts.load('500 20px Barlow')]);
  const img = opts.image ? await loadImage(opts.image) : null;
  drawBackground(ctx, size.width, size.height, img, opts.fit);
  drawCalendar(ctx, size.width, size.height, opts);
}

export async function openWallpaper() {
  opts.team = opts.team && teamById(opts.team) ? opts.team : state.data.myTeam;
  const size = await window.skiftplan.screenSize();
  const preview = h('canvas', { class: 'wp-preview' });
  const full = document.createElement('canvas');
  const fileLabel = h('span', { class: 'muted' }, opts.imageName || 'Ingen bilde valgt, bruker ensfarget bakgrunn');

  const refresh = () => render(preview, { width: Math.round(size.width / 3), height: Math.round(size.height / 3) }).catch((e) => toast(e.message, 'error'));

  const select = (label, key, choices, cast = String) =>
    h('label', { class: 'field' }, h('span', null, label),
      h('select', { onchange: (e) => { opts[key] = cast(e.target.value); refresh(); } },
        choices.map(([v, t]) => h('option', { value: v, selected: String(opts[key]) === String(v) }, t))));

  const produce = async () => {
    await render(full, size);
    return full.toDataURL('image/png');
  };

  openDialog({
    title: 'Bakgrunnsbilde',
    wide: true,
    body: h('div', { class: 'wp' },
      preview,
      h('div', { class: 'wp-controls' },
        h('div', { class: 'field' }, h('span', null, 'Bilde'),
          h('button', { type: 'button', class: 'btn', onclick: async () => {
            try {
              const picked = await window.skiftplan.pickImage();
              if (!picked) return;
              opts.image = picked.url;
              opts.imageName = picked.name;
              fileLabel.textContent = picked.name;
              refresh();
            } catch (err) {
              toast(err.message, 'error');
            }
          } }, 'Velg bilde …'),
          fileLabel),
        select('Plassering', 'fit', [['fill', 'Fyll skjermen'], ['stretch', 'Strekk'], ['center', 'Senter'], ['tile', 'Flislegg']]),
        select('Kalenderen til', 'side', [['right', 'Høyre'], ['left', 'Venstre']]),
        select('Måneder', 'months', [[1, '1'], [2, '2']], Number),
        select('Lag', 'team', state.data.teams.map((t) => [t.id, t.name])),
        h('p', { class: 'muted small' }, `${size.width} × ${size.height} piksler. Originalbildet endres ikke.`))),
    actions: [
      h('span', { class: 'grow' }),
      h('button', { type: 'button', class: 'btn', onclick: async () => {
        const file = await window.skiftplan.saveWallpaper(await produce());
        if (file) toast(window.skiftplan.mobile ? 'Bildet er klart. Velg det som låseskjerm i Bilder.' : `Lagret ${file}`);
      } }, window.skiftplan.mobile ? 'Del bildet …' : 'Lagre som PNG …'),
      window.skiftplan.mobile || state.sandbox === 'flatpak' ? null : h('button', { type: 'button', class: 'btn primary', onclick: async () => {
        const r = await window.skiftplan.applyWallpaper(await produce());
        if (r.ok) toast('Bakgrunnsbildet er byttet.');
        else toast(`Fant ingen måte å bytte bakgrunn på her. Bildet er lagret i ${r.file}.`, 'error');
      } }, 'Bruk som bakgrunn'),
    ],
  });
  refresh();
}
