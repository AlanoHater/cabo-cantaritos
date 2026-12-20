// Puente seguro entre la UI y el proceso principal: solo estas llamadas.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pos', {
  version: '0.3.0',
  receipt: folio => ipcRenderer.invoke('pos:receipt', folio),
  history: (from, to) => ipcRenderer.invoke('pos:history', from, to),
  csv: csv => ipcRenderer.invoke('pos:csv', csv),
  mail: body => ipcRenderer.invoke('pos:mail', body),
  saveLayout: (tables, revision) => ipcRenderer.invoke('pos:saveLayout', tables, revision),
  boot: () => ipcRenderer.invoke('pos:boot'),
  state: () => ipcRenderer.invoke('pos:state'),
  execute: (cmd) => ipcRenderer.invoke('pos:execute', cmd),
  retry: (jobId) => ipcRenderer.invoke('pos:retry', jobId),
  resolve: (jobId) => ipcRenderer.invoke('pos:resolve', jobId),
  openTurno: () => ipcRenderer.invoke('pos:openTurno')
});
