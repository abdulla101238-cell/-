'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// Results are returned as plain objects ({ ok, data, code }) because custom
// Error properties do not survive the context bridge. The renderer unwraps them.
contextBridge.exposeInMainWorld('rasd', {
  call: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
  onKioskExitRequest: (cb) => {
    const h = () => cb();
    ipcRenderer.on('kiosk:exit-request', h);
    return () => ipcRenderer.removeListener('kiosk:exit-request', h);
  },
});
