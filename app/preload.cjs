// Puente seguro entre la UI y el proceso principal. Vacío hasta la fase 3.
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('pos', { version: '0.1.0' });
