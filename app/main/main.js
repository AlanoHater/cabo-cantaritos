// Proceso principal: solo envuelve el núcleo de dominio e imprime.
import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const t0 = performance.now();
const dir = path.dirname(fileURLToPath(import.meta.url));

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

app.whenReady().then(crearVentana);
app.on('window-all-closed', function () { app.quit(); });
