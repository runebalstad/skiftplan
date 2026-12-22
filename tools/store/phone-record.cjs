// Records the phone (web) build of Skiftplan offscreen in Electron, scene by scene,
// as JPEG frames plus an ffmpeg concat list per scene. Used by phone-trailer.mjs.
//   electron tools/store/phone-record.cjs <out-dir> <www-url>
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const [out, url] = process.argv.slice(-2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const W = 432, H = 768, ZOOM = 560 / 432; // painted at 560x996

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({
      width: Math.round(W * ZOOM), height: Math.round(H * ZOOM), show: false, useContentSize: true,
      webPreferences: { offscreen: true, zoomFactor: ZOOM, partition: 'phone-trailer' },
    });
    const js = (code) => win.webContents.executeJavaScript(code, true);
    await win.loadURL(url);
    await wait(2000);
    await js(`(async () => {
      const { defaultData } = await import('../lib/store.js');
      const d = defaultData();
      d.configured = true; d.myTeam = 'C'; d.settings.showSchool = true;
      d.friends = [{ id: 'f1', name: 'Kari', team: 'A' }, { id: 'f2', name: 'Ola', team: 'C' }, { id: 'f3', name: 'Frode', team: 'E' }];
      d.countdowns = [{ id: 'c1', name: 'Julaften', date: '2026-12-24', repeat: true, show: true }, { id: 'c2', name: 'Sommerferie', date: '2027-07-05', repeat: false, show: true }];
      d.notes = { '2026-12-23': 'Tannlege kl 10' };
      const m = await import('./state.js');
      m.replaceData(d);
      await m.flush();
    })()`);
    await win.loadURL(url);
    await wait(2500);
    await js(`${fs.readFileSync(path.join(__dirname, 'trailer-player.js'), 'utf8')};
      window.skiftplan.web = false;
      const ns = document.createElement('style'); ns.textContent = '::-webkit-scrollbar{display:none} html{scrollbar-width:none}'; document.head.append(ns);
      const c = [...document.body.children].find((e) => e.style && e.style.zIndex === '99999');
      c.innerHTML = '<span class="ring"></span><span style="display:block;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(27,40,54,.28);border:2px solid rgba(255,255,255,.9)"></span>';
      true`);

    const scenes = [];
    const scene = async (name, body, tail = 400) => {
      const dir = path.join(out, name);
      fs.mkdirSync(dir, { recursive: true });
      const frames = [];
      const t0 = Date.now();
      const onPaint = (_e, _d, img) => frames.push({ t: Date.now() - t0, jpg: img.toJPEG(92) });
      win.webContents.setFrameRate(30);
      win.webContents.on('paint', onPaint);
      win.webContents.invalidate();
      await js(`(async () => { const t = window.__t; ${body} })()`).catch((e) => console.error(name, e));
      await wait(tail);
      win.webContents.off('paint', onPaint);
      const end = Date.now() - t0;
      let list = '';
      frames.forEach((f, i) => {
        const file = `${String(i).padStart(5, '0')}.jpg`;
        fs.writeFileSync(path.join(dir, file), f.jpg);
        list += `file '${file}'\nduration ${(((frames[i + 1]?.t ?? end) - f.t) / 1000).toFixed(3)}\n`;
      });
      if (frames.length) list += `file '${String(frames.length - 1).padStart(5, '0')}.jpg'\n`;
      fs.writeFileSync(path.join(dir, 'list.txt'), list);
      scenes.push({ name, frames: frames.length, seconds: (end - (frames[0]?.t ?? 0)) / 1000 });
    };

    await scene('month', `await t.wait(700);
      await t.click('.nav button', 'Neste måned'); await t.wait(1300);
      await t.click('.nav button', 'Neste måned'); await t.wait(1300);
      await t.click('.nav button', 'I dag'); await t.wait(600);`);
    await scene('teams', `
      await t.click('.teams .team-chip', 'A'); await t.wait(1200);
      await t.click('.teams .team-chip', 'E'); await t.wait(1200);
      await t.click('.teams .team-chip', 'C'); await t.wait(500);`);
    await scene('today', `t.hide();
      window.scrollTo({ top: document.getElementById('left').offsetTop - 70, behavior: 'smooth' });
      await t.wait(2800);
      window.scrollTo({ top: 0, behavior: 'smooth' }); await t.wait(1200);`);
    await scene('alerts', `
      await t.click('.actions button', 'Oppsett'); await t.wait(900);
      await t.click('[role=tab]', 'Varsler'); await t.wait(2800);
      t.hide(); document.getElementById('dlg').close(); await t.wait(400);`);
    await scene('dark', `await t.wait(500);
      const m = await import('./state.js'); m.state.data.settings.theme = 'skiftplan-natt'; m.commit();
      await t.wait(2400);`);
    fs.writeFileSync(path.join(out, 'scenes.json'), JSON.stringify(scenes));
    console.log(scenes.map((s) => `${s.name} ${s.frames} ${s.seconds.toFixed(1)}s`).join('\n'));
  } catch (e) {
    console.error('FEIL', e && (e.stack || e));
  }
  app.quit();
});
