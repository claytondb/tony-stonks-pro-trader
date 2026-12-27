/** The few things the game may ask of the window it runs in. Absent on the website. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tspDesktop', {
  quit: () => ipcRenderer.invoke('quit'),
  isFullscreen: () => ipcRenderer.invoke('fullscreen:get'),
  setFullscreen: (on) => ipcRenderer.invoke('fullscreen:set', on),
  onFullscreen: (cb) => ipcRenderer.on('fullscreen', (_e, on) => cb(on)),
});
