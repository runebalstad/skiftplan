'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('skiftplan', {
  platform: process.platform,
  sandbox: call('app:sandbox'),
  load: call('data:load'),
  save: call('data:save'),
  exportData: call('data:export'),
  importData: call('data:import'),
  openDataFolder: call('data:openFolder'),
  weather: call('weather:get'),
  geoSearch: call('geo:search'),
  openExternal: call('open:external'),
  print: call('print:dialog'),
  savePdf: call('print:pdf'),
  pickImage: call('wallpaper:pickImage'),
  screenSize: call('wallpaper:screen'),
  saveWallpaper: call('wallpaper:save'),
  applyWallpaper: call('wallpaper:apply'),
  calFetch: call('cal:fetch'),
  calImport: call('cal:import'),
  calStore: call('cal:store'),
  calRead: call('cal:read'),
  calRemove: call('cal:remove'),
  namedays: call('namedays:get'),
  themes: call('themes:list'),
  currentTheme: call('themes:current'),
  setReminders: call('reminders:set'),
  testReminder: call('reminders:test'),
  exportShifts: call('ics:export'),
  setBackground: call('app:background'),
  setAutostart: call('app:autostart'),
  setAppIcon: call('app:icon'),
  setZoom: call('app:zoom'),
  toggleFullscreen: call('app:fullscreen'),
  onFullscreen: (fn) => ipcRenderer.on('app:fullscreen-changed', (_e, on) => fn(on)),
  onThemeChanged: (fn) => ipcRenderer.on('themes:changed', () => fn()),
});
