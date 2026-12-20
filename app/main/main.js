// Proceso principal: arranca el servicio del POS (SQLite + impresora) y lo expone por IPC.
import { traceTest } from './test-log.js';
import { defaultLayout, displayAccount, tableId, layoutError, newTable } from '../domain/layout.js';
import { replay } from '../domain/ledger.js';
import { dialog, shell, app, BrowserWindow, ipcMain } from 'electron';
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
function estadoParaUI(s, layout) {
  return { version: s.version, nextFolio: s.nextFolio, corteCerrado: s.corteCerrado, accounts: [...s.accounts.values()].map(a => displayAccount(a, layout)) };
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
  store.db.exec('CREATE TABLE IF NOT EXISTS floor_plan (id INTEGER PRIMARY KEY, json TEXT NOT NULL)');
  const saved = store.db.prepare('SELECT json FROM floor_plan WHERE id = 1').get();
  let plan = saved ? JSON.parse(saved.json) : { tables: [...defaultLayout], revision: 0, nextId: 16 };
  const svc = createPosService({ store, getLayout: () => plan.tables, printOne, clock: () => relojLocal(), catalogMap: byId(catalogo) });
  svc.boot();
  const occupied = () => [...svc.state().accounts.values()].filter(a => a.estado === 'abierta').map(a => tableId(a.label)).filter(Boolean);
  // Recupera también la mesa 16 de instalaciones anteriores al mapa.
  for (const id of occupied()) {
    if (plan.tables.some(t => t.id === id)) continue;
    const table = newTable(plan.tables, id);
    if (table) plan.tables.push(table);
    plan.nextId = Math.max(plan.nextId, id + 1);
  }
  ipcMain.handle('pos:saveLayout', (_, tables, revision) => {
    if (revision !== plan.revision) return { error: 'El mapa cambió. Vuelve a abrir el editor.' };
    const error = layoutError(tables);
    if (error) return { error };
    if (occupied().some(id => !tables.some(t => t.id === id))) return { error: 'No se puede quitar una mesa ocupada.' };
    const next = { tables: tables.map(t => ({ ...t, name: t.name.trim() })), revision: revision + 1,
      nextId: Math.max(plan.nextId, ...tables.map(t => t.id + 1)) };
    store.db.prepare('INSERT OR REPLACE INTO floor_plan (id,json) VALUES (1,?)').run(JSON.stringify(next));
    plan = next;
    return { plan, state: estadoParaUI(svc.state(), plan.tables) };
  });
  respaldar(store);

  ipcMain.handle('pos:receipt', (_, folio) => svc.receipt(folio));
  ipcMain.handle('pos:csv', async (_, csv) => {
    const result = await dialog.showSaveDialog(ventana, {
      defaultPath: 'Cabo-' + hoyLocal() + '.csv', filters: [{ name: 'CSV', extensions: ['csv'] }]
    });
    if (result.canceled) return false;
    await fs.promises.writeFile(result.filePath, '\ufeff' + csv, 'utf8');
    return true;
  });
  ipcMain.handle('pos:mail', (_, body) => shell.openExternal('mailto:?subject=Cabo%20Cantaritos&body=' + encodeURIComponent(body)));
  ipcMain.handle('pos:history', (_, from, to) => {
    const accounts = [], cancellations = [];
    const shifts = store.db.prepare('SELECT DISTINCT turno_id FROM events WHERE substr(at,1,10) BETWEEN ? AND ?').all(from, to);
    for (const { turno_id } of shifts) {
      const events = store.loadTurno(turno_id);
      const inRange = at => at.slice(0, 10) >= from && at.slice(0, 10) <= to;
      const closed = events.find(e => e.type === 'CorteClosed')?.at;
      for (const a of replay(events, 1).accounts.values()) {
        if (a.estado === 'pagada' && inRange(closed || a.paidAt)) {
          accounts.push({ ...displayAccount(a, plan.tables), date: (closed || a.paidAt).slice(0, 10), closed: !!closed });
        }
      }
      for (const e of events) {
        if (e.cancellation && inRange(e.at)) cancellations.push({ ...e.cancellation, at: e.at, folio: e.folio });
      }
    }
    return { accounts, cancellations };
  });
  ipcMain.handle('pos:boot', function () {
    return { plan, state: estadoParaUI(svc.state(), plan.tables), pendientes: svc.pendientes(), catalog: catalogo };
  });
  ipcMain.handle('pos:state', function () { return estadoParaUI(svc.state(), plan.tables); });
  ipcMain.handle('pos:execute', async function (_e, cmd) {
    const r = await svc.execute(cmd);
    traceTest('Operación', [cmd.type, r.error || (r.ok ? 'OK' : 'error'), ...(r.jobs || []).map(j => j.estado + ' ' + (j.error || ''))].join(' '));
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
