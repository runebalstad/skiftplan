'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('skiftplan', {
  platform: process.platform,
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
});
