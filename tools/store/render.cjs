// Play Store feature graphic (1024x500) with the app's fonts:
//   npx electron tools/store/render.cjs <out-dir> <unused> <art.png>
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const [out, url, art] = process.argv.slice(-3);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => { try {
  fs.mkdirSync(out, { recursive: true });

  // Feature graphic
  const fw = new BrowserWindow({ width: 1024, height: 500, show: false, useContentSize: true, webPreferences: { offscreen: true } });
  const html = fs.readFileSync(path.join(__dirname, 'feature.html'), 'utf8').replace('ART', 'file://' + path.resolve(art));
  const tmp = path.join(__dirname, '.feature.tmp.html');
  fs.writeFileSync(tmp, html);
  await fw.loadFile(tmp);
  await wait(800);
  fs.writeFileSync(path.join(out, 'feature-1024x500.png'), (await fw.webContents.capturePage()).resize({ width: 1024, height: 500, quality: 'best' }).toPNG());
  fs.rmSync(tmp);

  console.log('ferdig');
  } catch (e) { console.error('FEIL', e && (e.stack || e.message || e)); }
  app.quit();
});
