// The desktop app talks to Electron through window.skiftplan. On phones the
// same calls are served by Capacitor plugins, so the interface code is shared.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { Browser } from '@capacitor/browser';

const USER_AGENT = 'Skiftplan/1.0 (mobile shift calendar)';
// In a browser (the web app on skiftplan.runeball.no) there is no native file
// sharing or scheduled notifications, and calendars without CORS go through a
// small relay on the same server.
const WEB = Capacitor.getPlatform() === 'web';
const CAL_RELAY = '/kalender?url=';

/** Browser download of a text or base64 file. */
function download(name, data, base64 = false) {
  const blob = base64
    ? new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'application/octet-stream' })
    : new Blob([data], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return name;
}
const DATA = 'skiftplan.json';
const calPath = (id) => {
  if (!/^[a-z0-9]{4,40}$/.test(String(id))) throw new Error('Ugyldig kalender.');
  return `calendars/${id}.ics`;
};

async function readText(path) {
  try {
    const r = await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 });
    return typeof r.data === 'string' ? r.data : await r.data.text();
  } catch {
    return null;
  }
}

function writeText(path, data) {
  return Filesystem.writeFile({ path, data, directory: Directory.Data, encoding: Encoding.UTF8, recursive: true });
}

/** Writes a file to the cache and opens the share sheet (save to Files, Drive, mail …). */
async function shareFile(name, data, encoding = Encoding.UTF8) {
  if (WEB) return download(name, data, encoding === undefined);
  const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, encoding });
  await Share.share({ title: name, files: [uri] });
  return name;
}

/** Lets the user pick a file with the system picker. */
function pickFile(accept, as = 'text') {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const f = input.files[0];
      if (!f) return resolve(null);
      const r = new FileReader();
      r.onload = () => resolve({ name: f.name, result: r.result, size: f.size });
      r.onerror = () => reject(new Error('Filen kunne ikke leses.'));
      if (as === 'dataurl') r.readAsDataURL(f);
      else r.readAsText(f);
    };
    input.click();
  });
}

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Tjenesten svarte ${res.status}`);
  return res.json();
}

function checkIcs(text) {
  if (!/BEGIN:VCALENDAR/i.test(String(text).slice(0, 2000))) throw new Error('Adressen ga ikke en kalender (iCal/ICS).');
  return text;
}

async function finishCal(id, res) {
  if (res.status === 401 || res.status === 403) throw new Error('Kalenderen er ikke delt. Bruk den hemmelige eller offentlige iCal-adressen.');
  if (res.status === 404) throw new Error('Fant ikke kalenderen på adressen.');
  if (!res.ok) throw new Error(`Serveren svarte ${res.status}.`);
  const text = checkIcs(await res.text());
  await writeText(calPath(id), text);
  return text;
}

let notifyReady = null;
async function ensureNotifyPermission() {
  if (!notifyReady) {
    notifyReady = (async () => {
      let p = await LocalNotifications.checkPermissions();
      if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
      return p.display === 'granted';
    })();
  }
  return notifyReady;
}

window.skiftplan = {
  platform: Capacitor.getPlatform(), // 'android' | 'ios' | 'web'
  web: WEB,
  mobile: true,

  async load() {
    const text = await readText(DATA);
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    return { data, dir: 'Appens lagring' };
  },
  async save(data) {
    await writeText(DATA, JSON.stringify(data));
    return true;
  },
  exportData: (data) => shareFile(`skiftplan-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2)),
  async importData() {
    const f = await pickFile('.json,application/json');
    if (!f) return null;
    if (f.size > 5 * 1024 * 1024) throw new Error('Filen er for stor til å være en Skiftplan-eksport.');
    return JSON.parse(f.result);
  },
  openDataFolder: async () => {},

  weather: (lat, lon) => getJson(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${Number(lat).toFixed(4)}&lon=${Number(lon).toFixed(4)}`),
  async geoSearch(q) {
    const list = await getJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=nb&q=${encodeURIComponent(String(q).slice(0, 120))}`);
    return list.map((p) => ({ name: p.display_name, lat: Number(p.lat), lon: Number(p.lon) }));
  },
  openExternal: (url) => (/^https:\/\//.test(url) ? Browser.open({ url }) : undefined),

  print: async () => ({ ok: false, reason: 'Utskrift er ikke tilgjengelig på telefonen.' }),
  savePdf: async () => null,
  async pickImage() {
    const f = await pickFile('image/*', 'dataurl');
    return f ? { name: f.name, url: f.result } : null;
  },
  screenSize: async () => ({
    width: Math.round(screen.width * devicePixelRatio),
    height: Math.round(screen.height * devicePixelRatio),
  }),
  saveWallpaper: (dataUrl) => shareFile('skiftplan-bakgrunn.png', dataUrl.split(',')[1], undefined),
  applyWallpaper: async () => ({ ok: false, file: '' }),

  async calFetch(id, url) {
    let res;
    try {
      res = await fetch(url, { headers: { Accept: 'text/calendar, */*' } });
    } catch (err) {
      if (!WEB) throw err;
      // Blocked by the browser (no CORS): fetch through the relay instead.
      res = await fetch(CAL_RELAY + encodeURIComponent(url));
    }
    return finishCal(id, res);
  },
  async calImport() {
    const f = await pickFile('.ics,text/calendar');
    return f ? { name: f.name, text: checkIcs(f.result) } : null;
  },
  calStore: (id, text) => writeText(calPath(id), checkIcs(text)),
  calRead: (id) => readText(calPath(id)),
  calRemove: (id) => Filesystem.deleteFile({ path: calPath(id), directory: Directory.Data }).catch(() => {}),

  async namedays() {
    const path = 'namedays.json';
    const cached = await readText(path);
    const stat = await Filesystem.stat({ path, directory: Directory.Data }).catch(() => null);
    if (cached && stat && Date.now() - Number(stat.mtime) < 182 * 24 * 3600 * 1000) return JSON.parse(cached);
    try {
      const body = await getJson('https://webapi.no/api/v1/namedays');
      await writeText(path, JSON.stringify(body));
      return body;
    } catch {
      return cached ? JSON.parse(cached) : null;
    }
  },
  themes: async () => [],
  currentTheme: async () => null,
  onThemeChanged: () => {},

  /**
   * Replaces all scheduled shift reminders. Phones cannot run the app in the
   * background, so the OS holds the reminders (iOS keeps at most 64).
   */
  async setReminders(list) {
    if (WEB) return { scheduled: 0, web: true }; // browsers cannot schedule notifications for later
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    if (!list.length) return { scheduled: 0 };
    if (!(await ensureNotifyPermission())) return { scheduled: 0, denied: true };
    const items = list.slice(0, 60).map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      schedule: { at: new Date(r.at), allowWhileIdle: true },
    }));
    await LocalNotifications.schedule({ notifications: items });
    return { scheduled: items.length };
  },
  async testReminder() {
    if (WEB) {
      if (!('Notification' in window)) return false;
      if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return false;
      new Notification('Skiftplan', { body: 'Varsler fungerer.', icon: 'icons/clear-256.png' });
      return true;
    }
    if (!(await ensureNotifyPermission())) return false;
    await LocalNotifications.schedule({ notifications: [{ id: 1, title: 'Skiftplan', body: 'Varsler fungerer.', schedule: { at: new Date(Date.now() + 3000) } }] });
    return true;
  },
  exportShifts: (text, name) => shareFile(name, text),
  setBackground: async () => {},
  // Phones: scale the whole page; the WebView keeps text sharp.
  setZoom: async (f) => { document.documentElement.style.zoom = String(f); },
  toggleFullscreen: async () => false,
  onFullscreen: () => {},
  setAutostart: async () => {},
};
