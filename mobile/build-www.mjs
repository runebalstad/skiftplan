// Assembles www/ for Capacitor from the desktop app's shared interface code.
import { build } from 'esbuild';
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src');
// `node build-www.mjs --web <dir>` builds the installable web app (PWA) instead.
const webIndex = process.argv.indexOf('--web');
const WEB = webIndex > 0;
const www = WEB ? process.argv[webIndex + 1] : join(here, 'www');

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
cpSync(join(src, 'renderer'), join(www, 'renderer'), { recursive: true });
cpSync(join(src, 'lib'), join(www, 'lib'), { recursive: true });

await build({
  entryPoints: [join(here, 'bridge.js')],
  bundle: true,
  format: 'esm',
  target: ['chrome110', 'safari16'],
  outfile: join(www, 'renderer', 'bridge.js'),
  minify: true,
  logLevel: 'warning',
});

// The bridge must define window.skiftplan before app.js runs (module scripts run in order).
const indexPath = join(www, 'renderer', 'index.html');
let html = readFileSync(indexPath, 'utf8');
html = html
  .replace('<script type="module" src="app.js"></script>', '<script type="module" src="bridge.js"></script>\n  <script type="module" src="app.js"></script>')
  .replace('width=device-width, initial-scale=1', 'width=device-width, initial-scale=1, viewport-fit=cover')
  .replace("connect-src 'self'", "connect-src 'self' https: capacitor: http://localhost https://localhost")
  .replace('<html lang="nb">', '<html lang="nb" class="mobile">');
writeFileSync(indexPath, html);

writeFileSync(join(www, 'index.html'), '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=renderer/index.html"><title>Skiftplan</title>\n');

if (WEB) {
  const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
  writeFileSync(join(www, 'renderer', 'manifest.webmanifest'), JSON.stringify({
    name: 'Skiftplan',
    short_name: 'Skiftplan',
    description: 'Turnus og varsel før vakt for skiftarbeidere',
    lang: 'nb',
    start_url: 'index.html',
    scope: './',
    display: 'standalone',
    background_color: '#E9EDF0',
    theme_color: '#E9EDF0',
    icons: [
      { src: 'icons/white-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      { src: 'icons/white-256.png', sizes: '256x256', type: 'image/png' },
      { src: 'icons/clear-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  }, null, 2));
  // Offline support: keep the app's own files, fetch the rest from the network.
  const files = [];
  const walk = (dir, base = '') => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, `${base}${name}/`);
      else files.push(`${base}${name}`);
    }
  };
  walk(join(www, 'renderer'));
  walk(join(www, 'lib'), '../lib/');
  writeFileSync(join(www, 'renderer', 'sw.js'), `const CACHE = 'skiftplan-${pkg.version}-${Date.now()}';
const FILES = ${JSON.stringify(['./', ...files.filter((f) => f !== 'sw.js')])};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/kalender')) return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
`);
  writeFileSync(join(www, 'renderer', 'sw-register.js'), "if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');\n");
  html = readFileSync(indexPath, 'utf8')
    .replace('<html lang="nb" class="mobile">', '<html lang="nb" class="mobile web">')
    .replace('<link rel="stylesheet" href="styles.css">', `<link rel="stylesheet" href="styles.css">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="apple-touch-icon" href="icons/white-256.png">
  <link rel="icon" href="icons/clear-64.png">
  <meta name="theme-color" content="#E9EDF0">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Skiftplan">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <script src="sw-register.js" defer></script>`);
  writeFileSync(indexPath, html);
}
console.log(WEB ? `nettapp klar i ${www}` : 'www/ klar');
