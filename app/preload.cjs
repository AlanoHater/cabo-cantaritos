// Puente seguro entre la UI y el proceso principal: solo estas llamadas.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pos', {
  version: '0.2.0',
  boot: () => ipcRenderer.invoke('pos:boot'),
  state: () => ipcRenderer.invoke('pos:state'),
  execute: (cmd) => ipcRenderer.invoke('pos:execute', cmd),
  retry: (jobId) => ipcRenderer.invoke('pos:retry', jobId),
  openTurno: () => ipcRenderer.invoke('pos:openTurno')
});
