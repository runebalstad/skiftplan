// Phone screenshots for the Play Store, 1080x2340, using headless Chromium over CDP.
//   node tools/store/screens.mjs <out-dir> <www-url>
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [out, url] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'skiftplan-shots-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(process.env.CHROMIUM || 'chromium', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--hide-scrollbars', '--window-size=432,936', 'about:blank',
], { stdio: 'ignore' });

let ws, nextId = 1;
const pending = new Map();
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'evaluate failed');
  return r.result.value;
}

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await wait(200); }
  }
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
    }
  });
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 432, height: 936, deviceScaleFactor: 2.5, mobile: true });
  await send('Page.navigate', { url });
  await wait(2500);
  await evaluate(`(async () => {
    const { defaultData } = await import('../lib/store.js');
    const d = defaultData();
    d.configured = true; d.myTeam = 'C'; d.settings.showSchool = true;
    d.friends = [{ id: 'f1', name: 'Kari', team: 'A' }, { id: 'f2', name: 'Ola', team: 'C' }, { id: 'f3', name: 'Frode', team: 'E' }];
    d.countdowns = [{ id: 'c1', name: 'Julaften', date: '2026-12-24', repeat: true, show: true }, { id: 'c2', name: 'Sommerferie', date: '2027-07-05', repeat: false, show: true }];
    d.notes = { '2026-12-22': 'Tannlege kl 10' };
    // Through the app's own state, so its save-on-close keeps this data.
    const m = await import('./state.js');
    m.replaceData(d);
    await m.flush();
    return true;
  })()`);
  await send('Page.reload');
  await wait(2500);
  const shot = async (name, js, ms = 1000) => {
    if (js) await evaluate(js);
    await wait(ms);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(out, name), Buffer.from(data, 'base64'));
  };
  await shot('1-maned.png');
  await shot('2-i-dag.png', `window.scrollTo(0, document.getElementById('left').offsetTop - 70); 1`);
  await shot('3-varsler.png', `window.scrollTo(0, 0); document.dispatchEvent(new CustomEvent('open-settings', { detail: 'alerts' })); 1`);
  await shot('4-natt.png', `document.getElementById('dlg').close(); (async () => { const m = await import('./state.js'); m.state.data.settings.theme = 'skiftplan-natt'; m.commit(); })(); 1`);
  console.log('ferdig');
} catch (e) {
  console.error('FEIL', e.stack || e.message);
  process.exitCode = 1;
} finally {
  ws?.close();
  chrome.kill();
  await wait(300);
  rmSync(profile, { recursive: true, force: true });
}
