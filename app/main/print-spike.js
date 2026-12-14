// Spike de impresión: `npm run spike` (opcional: npm run spike -- --impresora="EPSON TM-T20II Receipt").
// Lista las impresoras, imprime un ticket de barra y uno de cocina, y muestra los tiempos.
import { app, BrowserWindow } from 'electron';
import { printTickets } from './printer.js';

const arg = process.argv.find((a) => a.startsWith('--impresora='));
const hora = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
const header = { label: 'Mesa 5', folio: '0000', mesero: 'Prueba', time: hora, extra: 'ticket de prueba' };
const TICKETS = [
  { dest: 'barra', header, items: [{ qty: 2, name: 'Cantarito MED · Don Julio 70', notes: ['sin sal'] }, { qty: 1, name: 'Shot · Macallan 12', notes: [] }] },
  { dest: 'cocina', header, items: [{ qty: 1, name: 'Arrachera', notes: ['término medio'] }, { qty: 1, name: 'Guacamole', notes: [] }] }
];

app.whenReady().then(async function () {
  const w = new BrowserWindow({ show: false });
  const impresoras = await w.webContents.getPrintersAsync();
  w.close();
  console.log('Impresoras:'); impresoras.forEach((p) => console.log(' -', p.name, p.isDefault ? '(predeterminada)' : ''));
  const elegida = arg ? arg.split('=')[1] : (impresoras.find((p) => /TM-?T20/i.test(p.name)) || {}).name;
  if (!elegida) { console.log('No encontré una TM-T20. Usa --impresora="nombre exacto".'); app.quit(); return; }
  console.log('Imprimiendo en:', elegida);
  const r = await printTickets(TICKETS, { deviceName: elegida });
  console.log(JSON.stringify(r, null, 2));
  console.log(`ms hasta aceptar el primer ticket: ${r.ms} (meta ≤ 2000 hasta que empieza a salir papel)`);
  app.quit();
});
