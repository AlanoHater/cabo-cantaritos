import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import electronPath from 'electron';
import { abrir, enviar, estado } from '../tests/e2e/helpers.js';
import { renderTicketHtml } from '../domain/ticket.js';

delete process.env.ELECTRON_RUN_AS_NODE;
const cases = [
  ['Entradas','Guacamole'], ['Platos fuertes','Arrachera'],
  ['Bebidas','Agua de horchata'], ['Postres','Flan'], ['Entradas','Nachos'],
  ['Platos fuertes','Enchiladas verdes'], ['Bebidas','Agua mineral'],
  ['Entradas','Sopa de tortilla'], ['Platos fuertes','Mole poblano'], ['Entradas','Queso fundido']
];
const paper = process.argv.includes('--papel');
const {app,w} = await abrir({CABO_PRINTER_FALLA:'',CABO_PRINTER_LENTO:''},'map');
let dir;
try {
  dir = await app.evaluate(({app})=>app.getPath('userData'));
  console.log('Base aislada:',dir);
  w.setDefaultTimeout(8000);
  await w.setViewportSize({width:1366,height:768});
  for (const [i,[cat,name]] of cases.entries()) {
    await enviar(w,i+1,cat,name);
    const {accounts} = await estado(w);
    assert.equal(accounts.length,i+1);
    console.log((i+1)+'/10 · '+name);
  }
} finally { await app.close(); }

const db = new DatabaseSync(path.join(dir,'cabo.sqlite'),{readOnly:true});
const jobs = db.prepare('SELECT * FROM print_jobs ORDER BY rowid').all();
db.close();
assert.equal(jobs.length,10,'Deben existir diez trabajos de impresión');
const tickets = jobs.map((job,i)=>{
  const t = JSON.parse(job.ticket_json);
  const folio = String(i+1).padStart(4,'0');
  assert.equal(job.folio,folio);
  assert.equal(job.estado,'impreso');
  assert.equal(job.intentos,1);
  assert.equal(t.header.folio,folio);
  assert.equal(t.header.label,'Mesa '+(i+1));
  assert.equal(t.dest,'cocina');
  assert.deepEqual(t.items.map(x=>[x.name,x.qty]),[[cases[i][1],1]]);
  t.header.extra='PRUEBA '+(i+1)+'/10 - NO PREPARAR';
  return t;
});
const html = tickets.map(t=>renderTicketHtml(t));
const report = '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prueba de comandas</title><style>body{background:#eaf1ee;color:#143f35;font:16px Segoe UI,sans-serif;margin:4%}main{display:flex;gap:14px;flex-wrap:wrap}iframe{background:white;border:none;width:305px;height:236px;max-width:100%;border-radius:10px}</style><h1>Cabo Cantaritos · 10/10</h1><p>Simulación verificada · 10 folios únicos · 1 intento por pedido · Sin ventas reales</p><p>'+new Date().toLocaleString('es-MX')+' · La vista previa no confirma la salida de papel.</p><main>'+html.map((s,i)=>'<iframe title="Comanda '+(i+1)+'" srcdoc="'+s.replaceAll('&','&amp;').replaceAll('"','&quot;')+'"></iframe>').join('')+'</main></html>';
writeFileSync(process.env.CABO_TEST_REPORT || path.join(dir,'resultado.html'),report);
console.log('OK: 10/10 comandas simuladas verificadas en SQLite.');
if(paper){
  const input=path.join(dir,'prueba.json');
  writeFileSync(input,JSON.stringify(tickets));
  const result=spawnSync(electronPath,['scripts/print-ten.js',input],{stdio:'inherit',timeout:120000,windowsHide:true});
  if(result.error || result.status!==0) throw Error('Impresión incompleta. Revisa la cola y el papel antes de repetir.');
  console.log(readFileSync(input+'.log','utf8'));
  console.log('Controlador aceptó 10 trabajos. Comprueba en papel los folios 0001 a 0010 y sus cortes.');
}
