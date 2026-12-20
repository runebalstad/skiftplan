'use strict';

const { app, BrowserWindow, ipcMain, dialog, net, protocol, shell, Menu, screen, Notification, Tray, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { execFile } = require('node:child_process');

const ROOT = __dirname; // src/
// Sandboxed builds behave a little differently: Flatpak (Flathub) and the
// Microsoft Store (MSIX) each provide their own autostart, and Flatpak cannot
// change the desktop wallpaper or the host's icon theme.
const SANDBOX = process.env.FLATPAK_ID ? 'flatpak' : process.windowsStore ? 'store' : '';
const USER_AGENT = `Skiftplan/${app.getVersion()} (desktop shift calendar)`;

// --- Where data lives -------------------------------------------------------
// --portable (or the Windows portable build) keeps everything next to the
// program, which is handy on a USB stick.
function dataDirectory() {
  if (process.env.SKIFTPLAN_DATA_DIR) return process.env.SKIFTPLAN_DATA_DIR;
  const portableWin = process.env.PORTABLE_EXECUTABLE_DIR;
  const portableFlag = process.argv.includes('--portable');
  if (portableWin) return path.join(portableWin, 'Skiftplan-data');
  if (portableFlag) {
    const base = process.env.APPIMAGE ? path.dirname(process.env.APPIMAGE) : path.dirname(process.execPath);
    return path.join(base, 'Skiftplan-data');
  }
  return app.getPath('userData');
}

let DATA_DIR;
const dataFile = () => path.join(DATA_DIR, 'skiftplan.json');
const windowFile = () => path.join(DATA_DIR, 'window.json');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

// Norwegian date and time formats in inputs, whatever the system language is.
app.commandLine.appendSwitch('lang', 'nb');

// --- Serving the interface --------------------------------------------------
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } },
]);

function serveApp(req) {
  const { pathname } = new URL(req.url);
  const target = path.resolve(ROOT, '.' + decodeURIComponent(pathname));
  const rel = path.relative(ROOT, target);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.startsWith('main.cjs')) {
    return new Response('Not found', { status: 404 });
  }
  return net.fetch(pathToFileURL(target).toString());
}

// --- Development screenshots ---------------------------------------------------
// SKIFTPLAN_SHOTS='{"dir":"/tmp/x","steps":[{"name":"month","js":"..."}]}' renders
// offscreen, runs each step's JavaScript, saves a PNG and quits. A step with
// "record": ms saves every frame while its JavaScript runs (store trailer).
const SHOTS = (() => {
  try {
    return process.env.SKIFTPLAN_SHOTS ? JSON.parse(process.env.SKIFTPLAN_SHOTS) : null;
  } catch {
    return null;
  }
})();

async function takeShots(w) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1200);
  for (const step of SHOTS.steps || []) {
    if (step.record) {
      // Video: every painted frame as JPEG plus an ffmpeg concat list with its duration.
      const dir = path.join(SHOTS.dir, step.name);
      fs.mkdirSync(dir, { recursive: true });
      const frames = [];
      const t0 = Date.now();
      const onPaint = (_e, _dirty, img) => frames.push({ t: Date.now() - t0, jpg: img.toJPEG(94) });
      w.webContents.setFrameRate(30);
      w.webContents.on('paint', onPaint);
      w.webContents.invalidate();
      if (step.js) await w.webContents.executeJavaScript(step.js, true).catch((e) => console.error(step.name, e));
      await wait(step.record);
      w.webContents.off('paint', onPaint);
      const end = Date.now() - t0;
      let list = '';
      frames.forEach((f, i) => {
        const file = `${String(i).padStart(5, '0')}.jpg`;
        fs.writeFileSync(path.join(dir, file), f.jpg);
        list += `file '${file}'\nduration ${(((frames[i + 1]?.t ?? end) - f.t) / 1000).toFixed(3)}\n`;
      });
      if (frames.length) list += `file '${String(frames.length - 1).padStart(5, '0')}.jpg'\n`;
      fs.writeFileSync(path.join(dir, 'list.txt'), list);
      continue;
    }
    if (step.js) await w.webContents.executeJavaScript(step.js, true).catch((e) => console.error(step.name, e));
    await wait(step.wait || 700);
    if (step.pdf) {
      const pdf = await w.webContents.printToPDF({ landscape: true, pageSize: 'A4', printBackground: true });
      fs.writeFileSync(path.join(SHOTS.dir, `${step.name}.pdf`), pdf);
      continue;
    }
    const img = await w.webContents.capturePage();
    fs.writeFileSync(path.join(SHOTS.dir, `${step.name}.png`), img.toPNG());
  }
}

// --- Window -----------------------------------------------------------------
let win;

function createWindow() {
  const saved = readJson(windowFile()) || {};
  const area = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(saved.width || 1320, area.width),
    height: Math.min(saved.height || 840, area.height),
    x: saved.x,
    y: saved.y,
    minWidth: 980,
    minHeight: 640,
    show: false,
    ...(SHOTS ? { width: SHOTS.width || 1400, height: SHOTS.height || 880, x: undefined, y: undefined } : {}),
    backgroundColor: '#E9EDF0',
    title: 'Skiftplan',
    icon: ICON(),
    webPreferences: {
      preload: path.join(ROOT, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      offscreen: !!SHOTS,
    },
  });
  if (saved.maximized) win.maximize();
  const hidden = process.argv.includes('--hidden');
  if (SHOTS) {
    win.webContents.on('console-message', (e) => {
      if (e.level === 'error' || e.level === 'warning') console.log(`[renderer ${e.level}] ${e.message}`);
    });
    win.webContents.once('did-finish-load', () => takeShots(win).finally(() => app.quit()));
  } else {
    win.once('ready-to-show', () => {
      if (!(hidden && background)) win.show();
    });
  }

  win.on('enter-full-screen', () => win.webContents.send('app:fullscreen-changed', true));
  win.on('leave-full-screen', () => win.webContents.send('app:fullscreen-changed', false));
  // No pinch/visual zoom: size is handled by Ctrl+Plus/Minus.
  win.webContents.on('did-finish-load', () => win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {}));

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) e.preventDefault();
  });

  win.on('close', (e) => {
    if (SHOTS) return;
    if (background && !quitting) {
      // Keep running in the tray so shift reminders still arrive.
      e.preventDefault();
      win.hide();
      return;
    }
    try {
      writeAtomic(windowFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }));
    } catch {
      /* window position is a convenience only */
    }
  });

  win.loadURL('app://skiftplan/renderer/index.html');
}

// --- IPC: data --------------------------------------------------------------
ipcMain.handle('data:load', () => ({ data: readJson(dataFile()), dir: DATA_DIR }));

ipcMain.handle('data:save', (_e, data) => {
  const text = JSON.stringify(data, null, 2);
  if (fs.existsSync(dataFile())) fs.copyFileSync(dataFile(), `${dataFile()}.bak`);
  writeAtomic(dataFile(), text);
  return true;
});

ipcMain.handle('data:export', async (_e, data) => {
  const stamp = new Date().toISOString().slice(0, 10);
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Eksporter',
    defaultPath: path.join(app.getPath('documents'), `skiftplan-${stamp}.json`),
    filters: [{ name: 'Skiftplan', extensions: ['json'] }],
  });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  return filePath;
});

ipcMain.handle('data:import', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Importer',
    properties: ['openFile'],
    filters: [{ name: 'Skiftplan', extensions: ['json'] }],
  });
  if (canceled || !filePaths[0]) return null;
  const stat = fs.statSync(filePaths[0]);
  if (stat.size > 5 * 1024 * 1024) throw new Error('Filen er for stor til å være en Skiftplan-eksport.');
  return JSON.parse(fs.readFileSync(filePaths[0], 'utf8'));
});

ipcMain.handle('data:openFolder', () => shell.openPath(DATA_DIR));

// --- IPC: network -----------------------------------------------------------
const weatherCache = new Map();

ipcMain.handle('weather:get', async (_e, lat, lon) => {
  const la = Number(lat).toFixed(4);
  const lo = Number(lon).toFixed(4);
  const key = `${la},${lo}`;
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.body;
  const res = await net.fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${la}&lon=${lo}`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Meteorologisk institutt svarte ${res.status}`);
  const body = await res.json();
  weatherCache.set(key, { at: Date.now(), body });
  return body;
});

ipcMain.handle('geo:search', async (_e, query) => {
  const q = String(query || '').trim().slice(0, 120);
  if (!q) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=nb&q=${encodeURIComponent(q)}`;
  const res = await net.fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`Stedssøket svarte ${res.status}`);
  const list = await res.json();
  return list.map((p) => ({ name: p.display_name, lat: Number(p.lat), lon: Number(p.lon) }));
});

ipcMain.handle('open:external', (_e, url) => {
  if (typeof url === 'string' && /^https:\/\//.test(url)) shell.openExternal(url);
});

// --- IPC: print and PDF -----------------------------------------------------
ipcMain.handle('print:dialog', () =>
  new Promise((resolve) => win.webContents.print({ printBackground: true }, (ok, reason) => resolve({ ok, reason }))),
);

ipcMain.handle('print:pdf', async (_e, opts = {}) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Lagre som PDF',
    defaultPath: path.join(app.getPath('documents'), `${opts.name || 'skiftplan'}.pdf`),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return null;
  const pdf = await win.webContents.printToPDF({
    landscape: !!opts.landscape,
    pageSize: 'A4',
    printBackground: true,
    margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
  });
  fs.writeFileSync(filePath, pdf);
  return filePath;
});

// --- IPC: wallpaper ---------------------------------------------------------
ipcMain.handle('wallpaper:pickImage', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Velg bilde',
    properties: ['openFile'],
    filters: [{ name: 'Bilder', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] }],
  });
  if (canceled || !filePaths[0]) return null;
  const file = filePaths[0];
  if (fs.statSync(file).size > 60 * 1024 * 1024) throw new Error('Bildet er større enn 60 MB.');
  const ext = path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg');
  return { name: path.basename(file), url: `data:image/${ext};base64,${fs.readFileSync(file).toString('base64')}` };
});

ipcMain.handle('wallpaper:screen', () => {
  const d = screen.getPrimaryDisplay();
  return { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
});

function pngFromDataUrl(dataUrl) {
  const m = /^data:image\/png;base64,(.+)$/.exec(String(dataUrl));
  if (!m) throw new Error('Ugyldig bilde.');
  return Buffer.from(m[1], 'base64');
}

ipcMain.handle('wallpaper:save', async (_e, dataUrl) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Lagre bakgrunnsbilde',
    defaultPath: path.join(app.getPath('pictures'), 'skiftplan-bakgrunn.png'),
    filters: [{ name: 'PNG', extensions: ['png'] }],
  });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, pngFromDataUrl(dataUrl));
  return filePath;
});

function run(cmd, args, env) {
  return new Promise((resolve) => {
    execFile(cmd, args, { env: { ...process.env, ...env }, timeout: 15000, windowsHide: true }, (err) => resolve(!err));
  });
}

function which(cmd) {
  const dirs = (process.env.PATH || '').split(path.delimiter);
  return dirs.some((d) => {
    try {
      fs.accessSync(path.join(d, cmd), fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

async function applyWallpaper(file) {
  if (SANDBOX === 'flatpak') return false; // the sandbox cannot touch the host's wallpaper
  if (process.platform === 'win32') {
    const script =
      'Add-Type -TypeDefinition \'using System.Runtime.InteropServices; public class W { [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int SystemParametersInfo(int a, int b, string c, int d); }\';' +
      '[W]::SystemParametersInfo(20, 0, $env:SKIFTPLAN_WALLPAPER, 3) | Out-Null';
    return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { SKIFTPLAN_WALLPAPER: file });
  }
  if (process.platform === 'linux') {
    const desktop = (process.env.XDG_CURRENT_DESKTOP || '').toLowerCase();
    const uri = pathToFileURL(file).toString();
    if (desktop.includes('kde') && which('plasma-apply-wallpaperimage')) return run('plasma-apply-wallpaperimage', [file]);
    if ((desktop.includes('gnome') || desktop.includes('unity') || desktop.includes('budgie')) && which('gsettings')) {
      const a = await run('gsettings', ['set', 'org.gnome.desktop.background', 'picture-uri', uri]);
      await run('gsettings', ['set', 'org.gnome.desktop.background', 'picture-uri-dark', uri]);
      return a;
    }
    if (desktop.includes('xfce') && which('xfconf-query')) {
      return run('xfconf-query', ['-c', 'xfce4-desktop', '-p', '/backdrop/screen0/monitor0/workspace0/last-image', '-s', file]);
    }
    if (which('swww')) return run('swww', ['img', file]);
    if (which('swaybg')) {
      await run('pkill', ['-x', 'swaybg']);
      const { spawn } = require('node:child_process');
      const child = spawn('swaybg', ['-i', file, '-m', 'fill'], { detached: true, stdio: 'ignore' });
      child.unref();
      return true;
    }
    if (which('feh')) return run('feh', ['--bg-fill', file]);
  }
  return false;
}

ipcMain.handle('wallpaper:apply', async (_e, dataUrl) => {
  const file = path.join(DATA_DIR, 'skiftplan-bakgrunn.png');
  writeAtomic(file, pngFromDataUrl(dataUrl));
  const ok = await applyWallpaper(file);
  return { ok, file };
});

// --- IPC: subscribed and imported calendars --------------------------------------
const calDir = () => path.join(DATA_DIR, 'calendars');
const calFile = (id) => {
  if (!/^[a-z0-9]{4,40}$/.test(String(id))) throw new Error('Ugyldig kalender.');
  return path.join(calDir(), `${id}.ics`);
};
const MAX_ICS = 25 * 1024 * 1024;

function checkIcs(text) {
  if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw new Error('Adressen ga ikke en kalender (iCal/ICS).');
  return text;
}

ipcMain.handle('cal:fetch', async (_e, id, url) => {
  const u = new URL(String(url));
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Bare https:// og webcal:// støttes.');
  const res = await net.fetch(u.toString(), { headers: { 'User-Agent': USER_AGENT, Accept: 'text/calendar, */*' } });
  if (res.status === 401 || res.status === 403) throw new Error('Kalenderen er ikke delt. Bruk den hemmelige eller offentlige iCal-adressen.');
  if (res.status === 404) throw new Error('Fant ikke kalenderen på adressen.');
  if (!res.ok) throw new Error(`Serveren svarte ${res.status}.`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_ICS) throw new Error('Kalenderen er større enn 25 MB.');
  const text = checkIcs(buf.toString('utf8'));
  writeAtomic(calFile(id), text);
  return text;
});

ipcMain.handle('cal:import', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Importer kalender',
    properties: ['openFile'],
    filters: [{ name: 'Kalender (iCal)', extensions: ['ics', 'ical', 'ifb', 'icalendar'] }],
  });
  if (canceled || !filePaths[0]) return null;
  if (fs.statSync(filePaths[0]).size > MAX_ICS) throw new Error('Filen er større enn 25 MB.');
  return { name: path.basename(filePaths[0]), text: checkIcs(fs.readFileSync(filePaths[0], 'utf8')) };
});

ipcMain.handle('cal:store', (_e, id, text) => writeAtomic(calFile(id), checkIcs(String(text))));
ipcMain.handle('cal:read', (_e, id) => (fs.existsSync(calFile(id)) ? fs.readFileSync(calFile(id), 'utf8') : null));
ipcMain.handle('cal:remove', (_e, id) => fs.rmSync(calFile(id), { force: true }));

// --- IPC: name days ----------------------------------------------------------------
// Fetched from webapi.no on first use, cached for half a year in the data folder.
const NAMEDAYS_MAX_AGE = 182 * 24 * 3600 * 1000;
ipcMain.handle('namedays:get', async () => {
  const file = path.join(DATA_DIR, 'namedays.json');
  const cached = readJson(file);
  let fresh = false;
  try { fresh = Date.now() - fs.statSync(file).mtimeMs < NAMEDAYS_MAX_AGE; } catch { /* no cache yet */ }
  if (cached && fresh) return cached;
  try {
    const res = await net.fetch('https://webapi.no/api/v1/namedays', { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    const body = await res.json();
    writeAtomic(file, JSON.stringify(body));
    return body;
  } catch {
    return cached; // offline: keep using what we have
  }
});

// --- IPC: themes -------------------------------------------------------------------
// Omarchy keeps themes in two places and the active one under ~/.local/state.
const os = require('node:os');
const THEME_DIRS = [path.join(os.homedir(), '.config/omarchy/themes'), '/usr/share/omarchy/themes', path.join(os.homedir(), '.local/share/omarchy/themes')];
const CURRENT_THEME = path.join(os.homedir(), '.local/state/omarchy/current');

function readThemeDir(dir) {
  for (const [file, kind] of [['colors.toml', 'colors'], ['alacritty.toml', 'alacritty']]) {
    const f = path.join(dir, file);
    try {
      if (fs.statSync(f).size < 200000) return { kind, text: fs.readFileSync(f, 'utf8') };
    } catch {
      /* try next */
    }
  }
  return null;
}

ipcMain.handle('themes:list', () => {
  const seen = new Set();
  const out = [];
  for (const base of THEME_DIRS) {
    let names = [];
    try {
      names = fs.readdirSync(base);
    } catch {
      continue;
    }
    for (const name of names) {
      if (seen.has(name) || !/^[A-Za-z0-9._-]{1,60}$/.test(name)) continue;
      const t = readThemeDir(path.join(base, name));
      if (!t) continue;
      seen.add(name);
      out.push({ id: name, ...t });
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
});

ipcMain.handle('themes:current', () => {
  try {
    const name = fs.readFileSync(path.join(CURRENT_THEME, 'theme.name'), 'utf8').trim();
    const t = readThemeDir(path.join(CURRENT_THEME, 'theme'));
    return t ? { id: name, ...t } : null;
  } catch {
    return null;
  }
});

function watchOmarchyTheme() {
  if (process.platform !== 'linux' || !fs.existsSync(CURRENT_THEME)) return;
  let timer;
  try {
    fs.watch(CURRENT_THEME, () => {
      clearTimeout(timer);
      timer = setTimeout(() => win && !win.isDestroyed() && win.webContents.send('themes:changed'), 400);
    });
  } catch {
    /* watching is a convenience */
  }
}

// --- Reminders, tray and autostart --------------------------------------------------
let background = false;
let quitting = false;
let tray = null;
let reminderTimers = [];
let iconVariant = 'clear';
const ICON = (size = 256) => path.join(ROOT, 'renderer', 'icons', `${iconVariant}-${size}.png`);

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function notify(title, body) {
  if (!Notification.isSupported()) return false;
  const n = new Notification({ title, body, icon: ICON(), urgency: 'normal', timeoutType: 'default' });
  n.on('click', showWindow);
  n.show();
  return true;
}

// The renderer sends the next reminders whenever the plan changes; timers
// longer than ~24 days overflow setTimeout, so only the near ones are armed.
ipcMain.handle('reminders:set', (_e, list) => {
  for (const t of reminderTimers) clearTimeout(t);
  reminderTimers = [];
  const now = Date.now();
  for (const r of Array.isArray(list) ? list.slice(0, 100) : []) {
    const delay = new Date(r.at).getTime() - now;
    if (!(delay > 0 && delay < 2 ** 31 - 1)) continue;
    reminderTimers.push(setTimeout(() => notify(String(r.title), String(r.body)), delay));
  }
  return { scheduled: reminderTimers.length };
});

ipcMain.handle('reminders:test', () => notify('Skiftplan', 'Varsler fungerer. Slik ser påminnelsen før vakt ut.'));

function setTray(on) {
  if (on && !tray) {
    tray = new Tray(nativeImage.createFromPath(ICON(process.platform === 'win32' ? 32 : 22)));
    tray.setToolTip('Skiftplan');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Åpne Skiftplan', click: showWindow },
      { type: 'separator' },
      { label: 'Avslutt', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('click', showWindow);
  } else if (!on && tray) {
    tray.destroy();
    tray = null;
  }
}

/** Switches window, tray and (Linux) menu icon between the transparent and white variants. */
ipcMain.handle('app:icon', (_e, variant) => {
  iconVariant = variant === 'white' ? 'white' : 'clear';
  if (win) win.setIcon(nativeImage.createFromPath(ICON()));
  if (tray) tray.setImage(nativeImage.createFromPath(ICON(process.platform === 'win32' ? 32 : 22)));
  if (process.platform === 'linux' && !SANDBOX) {
    // A user icon with the app's name takes precedence over the installed one.
    const base = path.join(app.getPath('home'), '.local/share/icons/hicolor');
    for (const s of [16, 24, 32, 48, 64, 128, 256, 512]) {
      try {
        const dir = path.join(base, `${s}x${s}`, 'apps');
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(ICON(s), path.join(dir, 'skiftplan.png'));
      } catch {
        /* the icon theme is a convenience */
      }
    }
  }
});

// Size (Ctrl+Plus/Minus): Chromium's zoom keeps text sharp at any factor.
ipcMain.handle('app:zoom', (_e, factor) => {
  const f = Number(factor);
  if (win && f >= 0.5 && f <= 3) win.webContents.setZoomFactor(f);
});

ipcMain.handle('app:fullscreen', () => {
  if (!win) return false;
  win.setFullScreen(!win.isFullScreen());
  return win.isFullScreen();
});

ipcMain.handle('app:background', (_e, on) => {
  background = !!on;
  setTray(background);
});

/** Start at login, hidden in the tray. Linux uses an XDG autostart entry. */
ipcMain.handle('app:sandbox', () => SANDBOX);

/** Flatpak: ask the Background portal to (not) start Skiftplan at login. */
function portalAutostart(on) {
  const opts = `{'reason': <'Varsel før vakt'>, 'autostart': <${on ? 'true' : 'false'}>, 'commandline': <['skiftplan', '--hidden']>, 'dbus-activatable': <false>}`;
  return run('gdbus', ['call', '--session', '--dest', 'org.freedesktop.portal.Desktop', '--object-path', '/org/freedesktop/portal/desktop',
    '--method', 'org.freedesktop.portal.Background.RequestBackground', '', opts]);
}

ipcMain.handle('app:autostart', (_e, on) => {
  if (SANDBOX === 'flatpak') return portalAutostart(!!on);
  if (SANDBOX === 'store') return; // MSIX apps are started by Windows' own startup settings
  if (process.platform === 'linux') {
    const file = path.join(app.getPath('appData'), 'autostart', 'skiftplan.desktop');
    if (!on) return fs.rmSync(file, { force: true });
    const exe = process.env.APPIMAGE || process.execPath;
    const args = app.isPackaged ? '--hidden' : `"${app.getAppPath()}" --hidden`;
    writeAtomic(file, `[Desktop Entry]\nType=Application\nName=Skiftplan\nExec="${exe}" ${args}\nIcon=skiftplan\nX-GNOME-Autostart-enabled=true\nNoDisplay=true\n`);
    return;
  }
  app.setLoginItemSettings({ openAtLogin: !!on, args: ['--hidden'] });
});

ipcMain.handle('ics:export', async (_e, text, name) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Eksporter turnus',
    defaultPath: path.join(app.getPath('documents'), String(name || 'skiftplan.ics').replace(/[\\/]/g, '-')),
    filters: [{ name: 'Kalender (iCal)', extensions: ['ics'] }],
  });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, String(text), 'utf8');
  return filePath;
});

app.on('before-quit', () => { quitting = true; });

// --- Lifecycle --------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showWindow);
  if (process.platform === 'win32') app.setAppUserModelId('no.runeball.skiftplan');

  app.whenReady().then(() => {
    DATA_DIR = dataDirectory();
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.accessSync(DATA_DIR, fs.constants.W_OK);
    } catch {
      // Portable mode next to a read-only install (e.g. /opt, /nix/store): use the normal place.
      DATA_DIR = app.getPath('userData');
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    Menu.setApplicationMenu(null);
    protocol.handle('app', serveApp);
    const saved = readJson(dataFile())?.settings;
    background = !SHOTS && !!saved?.background;
    iconVariant = saved?.appIcon === 'white' ? 'white' : 'clear';
    createWindow();
    setTray(background);
    watchOmarchyTheme();
  });

  app.on('window-all-closed', () => {
    if (!background) app.quit();
  });
}
