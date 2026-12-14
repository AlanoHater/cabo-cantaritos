// Puente seguro entre la UI y el proceso principal: solo estas llamadas.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pos', {
  version: '0.3.0',
  boot: () => ipcRenderer.invoke('pos:boot'),
  state: () => ipcRenderer.invoke('pos:state'),
  execute: (cmd) => ipcRenderer.invoke('pos:execute', cmd),
  retry: (jobId) => ipcRenderer.invoke('pos:retry', jobId),
  resolve: (jobId) => ipcRenderer.invoke('pos:resolve', jobId),
  openTurno: () => ipcRenderer.invoke('pos:openTurno')
});
