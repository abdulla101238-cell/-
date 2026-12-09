'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// Controls for this computer's own window only. All data goes through the HTTP API.
contextBridge.exposeInMainWorld('rasdNative', {
  isElectron: true,
  getKiosk: () => ipcRenderer.invoke('native:getKiosk'),
  setKiosk: (on) => ipcRenderer.invoke('native:setKiosk', on),
  quit: () => ipcRenderer.invoke('native:quit'),
  getDevice: () => ipcRenderer.invoke('native:getDevice'),
  setDevice: (patch) => ipcRenderer.invoke('native:setDevice', patch),
  connect: (url) => ipcRenderer.invoke('native:connect', url),
  disconnect: () => ipcRenderer.invoke('native:disconnect'),
  retry: () => ipcRenderer.invoke('native:retry'),
  openDataFolder: () => ipcRenderer.invoke('native:openDataFolder'),
  onKioskExitRequest: (cb) => {
    const h = () => cb();
    ipcRenderer.on('kiosk:exit-request', h);
    return () => ipcRenderer.removeListener('kiosk:exit-request', h);
  },
});
