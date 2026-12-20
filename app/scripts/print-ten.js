import { app, BrowserWindow } from 'electron';
import { printTickets } from '../main/printer.js';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const input=process.argv[2];
const probe=input==='--detectar';
if(!probe) app.setPath('userData',path.dirname(input));
app.on('window-all-closed',()=>{}); // mantener Electron entre tickets
app.whenReady().then(async()=>{
  const w=new BrowserWindow({show:false});
  const printers=await w.webContents.getPrintersAsync();
  const thermal=printers.filter(p=>/TM[- ]?T20/i.test(p.name));
  console.log('Impresoras disponibles en Windows:',printers.map(p=>p.name).join(', '));
  if(probe) return;
  if(thermal.length!==1) throw Error('Se requiere una sola Epson TM-T20 instalada. No se imprimió.');
  const tickets=JSON.parse(readFileSync(input,'utf8'));
  if(tickets.length!==10 || !tickets.every((t,i)=>t.header.extra==='PRUEBA '+(i+1)+'/10 - NO PREPARAR')) throw Error('Lote inválido');
  const deviceName=thermal[0].name;
  const {results}=await printTickets(tickets,{deviceName});
  const report=deviceName+'\n'+results.map((r,i)=>tickets[i].header.folio+' '+(r.ok?'aceptado':r.error)).join('\n');
  writeFileSync(input+'.log',report);
  if(results.some(r=>!r.ok)) throw Error(report);
}).then(()=>app.exit(0)).catch(e=>{console.error(e.message);app.exit(1)});
