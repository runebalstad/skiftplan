// Assembles www/ for Capacitor from the desktop app's shared interface code.
import { build } from 'esbuild';
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src');
const www = join(here, 'www');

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
console.log('www/ klar');
