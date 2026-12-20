// Only enabled by the portable test launcher. Never log order contents.
import { app, BrowserWindow } from 'electron';
import { appendFileSync } from 'node:fs';
const file = process.env.CABO_SESSION_LOG;
export function traceTest(event, detail = '') {
  if (!file) return;
  try {
    const line = String(detail).replace(/[\r\n]+/g,' ').slice(0,1800);
    appendFileSync(file, new Date().toISOString()+' '+event+' '+line+'\n');
  } catch { /* A full log disk must not interrupt the operator. */ }
}
if (file) {
  traceTest('Inicio Electron', process.versions.electron);
  process.on('uncaughtExceptionMonitor', e=>traceTest('Excepción', e.stack || e));
  process.on('unhandledRejection', e=>{traceTest('Promesa rechazada',e?.stack || e); if (!app.isReady() || !BrowserWindow.getAllWindows().some(w=>w.isVisible())) app.exit(1);});
  app.on('render-process-gone',(_,__,d)=>traceTest('Pantalla detenida',d.reason+' '+d.exitCode));
  app.on('child-process-gone',(_,d)=>traceTest('Proceso detenido',d.type+' '+d.reason));
  app.on('web-contents-created',(_,wc)=>{
    wc.on('unresponsive',()=>traceTest('Pantalla sin respuesta'));
    wc.on('did-fail-load',(_,code,msg)=>traceTest('Error de carga',code+' '+msg));
    wc.on('console-message',(_,details)=>{
      if (['warning','error'].includes(details.level)) traceTest('Pantalla '+details.level,details.message+' línea '+details.lineNumber);
    });
  });
}
