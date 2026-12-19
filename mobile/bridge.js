// The desktop app talks to Electron through window.skiftplan. On phones the
// same calls are served by Capacitor plugins, so the interface code is shared.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { Browser } from '@capacitor/browser';

const USER_AGENT = 'Skiftplan/1.0 (mobile shift calendar)';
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
  platform: Capacitor.getPlatform(), // 'android' | 'ios'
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
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'text/calendar, */*' } });
    if (res.status === 401 || res.status === 403) throw new Error('Kalenderen er ikke delt. Bruk den hemmelige eller offentlige iCal-adressen.');
    if (res.status === 404) throw new Error('Fant ikke kalenderen på adressen.');
    if (!res.ok) throw new Error(`Serveren svarte ${res.status}.`);
    const text = checkIcs(await res.text());
    await writeText(calPath(id), text);
    return text;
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
