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
let impresora = cfg.printer;   // si no vino en la configuración, se busca al imprimir (y se reintenta)
let ventana = null;

// Dos procesos sobre la misma base tendrían estados distintos en memoria: solo una instancia.
// Con CABO_DATA_DIR (pruebas u otra instalación) el candado de instancia va con esa carpeta.
if (process.env.CABO_DATA_DIR) app.setPath('userData', cfg.dataDir);
const unica = app.requestSingleInstanceLock();
if (!unica) { console.log('[instancia] ya hay otra abierta; salgo'); app.quit(); }
app.on('second-instance', function () {
  if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); }
});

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

function respaldar(store, force = false) {
  try {
    const r = backupDaily(store, cfg.backupDir, hoyLocal(), 30, { force });
    if (r.created) console.log(`[respaldo] ${r.file}`);
  } catch (e) {
    console.error('[respaldo] falló:', e.message);   // un respaldo fallido no detiene el servicio
  }
}

// El estado tiene Map y Set; a la UI le llegan arreglos.
function estadoParaUI(s) {
  return { version: s.version, nextFolio: s.nextFolio, corteCerrado: s.corteCerrado, accounts: [...s.accounts.values()] };
}

// Si la TM-T20II no estaba al arrancar (apagada o desconectada), se vuelve a buscar en cada ticket.
async function buscarImpresora() {
  if (impresora || !ventana) return impresora;
  const lista = await ventana.webContents.getPrintersAsync();
  impresora = (lista.find((p) => /TM-?T20/i.test(p.name)) || {}).name || null;
  console.log(`[impresora] ${impresora || 'no encontré la TM-T20II'}`);
  return impresora;
}

async function printOne(ticket) {
  await buscarImpresora();
  if (impresora === 'fake') {
    // CABO_PRINTER_FALLA=cocina|barra simula papel agotado en ese destino (pruebas E2E).
    // CABO_PRINTER_LENTO=ms simula un driver lento (abre la ventana de 'enviando' en E2E).
    if (process.env.CABO_PRINTER_LENTO) await new Promise((r) => setTimeout(r, Number(process.env.CABO_PRINTER_LENTO)));
    if (process.env.CABO_PRINTER_FALLA === ticket.dest) throw new Error('sin_papel');
    console.log(`[impresora falsa] ticket de ${ticket.dest} · ${ticket.header.label}`);
    return;
  }
  return printOneTicket(ticket, impresora);
}

app.whenReady().then(async function () {
  if (!unica) return;   // la otra instancia ya tiene la base abierta
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  const store = openStore(path.join(cfg.dataDir, 'cabo.sqlite'));
  const catalogo = buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU });
  // CABO_AGOTADOS=P-052,P-001 marca esos productos como agotados (pruebas E2E: el menú real no trae ninguno).
  const agotados = new Set((process.env.CABO_AGOTADOS || '').split(',').filter(Boolean));
  for (const p of catalogo) if (agotados.has(p.id)) p.available = false;
  const svc = createPosService({ store, printOne, clock: () => relojLocal(), catalogMap: byId(catalogo) });
  svc.boot();
  respaldar(store);

  ipcMain.handle('pos:boot', function () {
    return { state: estadoParaUI(svc.state()), pendientes: svc.pendientes(), catalog: catalogo };
  });
  ipcMain.handle('pos:state', function () { return estadoParaUI(svc.state()); });
  ipcMain.handle('pos:execute', async function (_e, cmd) {
    const r = await svc.execute(cmd);
    if (r.ok && cmd.type === 'CloseCorte' && r.events.length) respaldar(store, true);   // incluye la noche
    return r;
  });
  ipcMain.handle('pos:retry', function (_e, jobId) { return svc.retryJob(jobId); });
  ipcMain.handle('pos:resolve', function (_e, jobId) { return svc.resolveJob(jobId); });
  ipcMain.handle('pos:openTurno', function () { return svc.openTurno(); });

  ventana = crearVentana();
  buscarImpresora();
  app.on('before-quit', function () { store.close(); });
});
app.on('window-all-closed', function () { app.quit(); });
