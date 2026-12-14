// Impresión en la TM-T20II con el driver de Epson (método A del plan):
// una ventana oculta por ticket y webContents.print en silencio.
import { BrowserWindow } from 'electron';
import { renderTicketHtml } from '../domain/ticket.js';
import { printInSeries } from '../domain/print-series.js';

function imprimirUno(html, deviceName) {
  return new Promise(function (resolve, reject) {
    const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, javascript: false } });
    const cerrar = function () { if (!win.isDestroyed()) win.close(); };
    win.webContents.once('did-finish-load', function () {
      win.webContents.print(
        { silent: true, deviceName, printBackground: true, margins: { marginType: 'none' } },
        function (ok, motivo) {
          cerrar();
          if (ok) resolve(); else reject(new Error(motivo || 'fallo_impresion'));
        }
      );
    });
    win.webContents.once('did-fail-load', function (_e, _code, desc) { cerrar(); reject(new Error(desc || 'fallo_carga')); });
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  });
}

// Un ticket. Sin deviceName se niega: Electron mandaría a la impresora predeterminada.
export function printOneTicket(ticket, deviceName) {
  if (!deviceName) return Promise.reject(new Error('sin_impresora'));
  return imprimirUno(renderTicketHtml(ticket), deviceName);
}

// printTickets(tickets, { deviceName }) -> { results, ms }
// ms = tiempo desde la llamada hasta que el driver aceptó el PRIMER ticket.
// (El tiempo hasta que sale papel se cronometra a mano en el spike.)
export async function printTickets(tickets, { deviceName }) {
  const t0 = performance.now();
  let ms = null;
  const results = await printInSeries(tickets, async function (t) {
    await imprimirUno(renderTicketHtml(t), deviceName);
    if (ms === null) ms = Math.round(performance.now() - t0);
  });
  return { results, ms: ms === null ? Math.round(performance.now() - t0) : ms };
}
