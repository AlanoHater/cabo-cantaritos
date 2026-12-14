// Proceso principal: arranca el servicio del POS (SQLite + impresora) y lo expone por IPC.
import { app, BrowserWindow, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configurar, relojLocal, hoyLocal } from './config.js';
import { printOneTicket } from './printer.js';
import { openStore } from '../store/event-store.js';
import { backupDaily } from '../store/backup.js';
import { createPosService } from '../service/pos-service.js';
import { buildCatalog, byId } from '../domain/catalog.js';
import { KITCHEN } from '../domain/menu-cocina.js';
import { BAR_MENU } from '../domain/menu-cantaritos.js';

const t0 = performance.now();
const dir = path.dirname(fileURLToPath(import.meta.url));
const cfg = configurar(app);
let impresora = cfg.printer;   // se completa al arrancar si no vino en la configuración

function crearVentana() {
  const win = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 600,
    show: false,
    backgroundColor: '#e0ded5', // nunca blanco al arrancar (README §3)
    title: 'Cabo Cantaritos',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(dir, '..', 'preload.cjs')
    }
  });
  win.once('ready-to-show', function () {
    // Meta del plan maestro: arranque ≤ 5 s.
    console.log(`[arranque] ready-to-show en ${Math.round(performance.now() - t0)} ms`);
    win.show();
  });
  win.loadFile(path.join(dir, '..', 'renderer', 'index.html'));
  return win;
}

function respaldar(store) {
  try {
    const r = backupDaily(store, cfg.backupDir, hoyLocal());
    if (r.created) console.log(`[respaldo] ${r.file}`);
  } catch (e) {
    console.error('[respaldo] falló:', e.message);   // un respaldo fallido no detiene el servicio
  }
}

// El estado tiene Map y Set; a la UI le llegan arreglos.
function estadoParaUI(s) {
  return { version: s.version, nextFolio: s.nextFolio, corteCerrado: s.corteCerrado, accounts: [...s.accounts.values()] };
}

function printOne(ticket) {
  if (impresora === 'fake') { console.log(`[impresora falsa] ticket de ${ticket.dest} · ${ticket.header.label}`); return Promise.resolve(); }
  return printOneTicket(ticket, impresora);
}

app.whenReady().then(async function () {
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  const store = openStore(path.join(cfg.dataDir, 'cabo.sqlite'));
  const svc = createPosService({
    store, printOne, clock: () => relojLocal(),
    catalogMap: byId(buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }))
  });
  let arranque = svc.boot();
  respaldar(store);

  ipcMain.handle('pos:boot', function () {
    return { state: estadoParaUI(arranque.state), pendientes: arranque.pendientes };
  });
  ipcMain.handle('pos:state', function () { return estadoParaUI(svc.state()); });
  ipcMain.handle('pos:execute', async function (_e, cmd) {
    const r = await svc.execute(cmd);
    if (r.ok && cmd.type === 'CloseCorte' && r.events.length) respaldar(store);
    return r;
  });
  ipcMain.handle('pos:retry', function (_e, jobId) { return svc.retryJob(jobId); });

  const win = crearVentana();
  if (!impresora) {
    const lista = await win.webContents.getPrintersAsync();
    impresora = (lista.find((p) => /TM-?T20/i.test(p.name)) || {}).name || null;
    console.log(`[impresora] ${impresora || 'no encontré la TM-T20II'}`);
  }
  app.on('before-quit', function () { store.close(); });
});
app.on('window-all-closed', function () { app.quit(); });
