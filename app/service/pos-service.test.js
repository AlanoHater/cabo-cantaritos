import { renderTicketHtml } from '../domain/ticket.js';
import { test } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createPosService } from './pos-service.js';
import { openStore } from '../store/event-store.js';
import { emptyDraft, setTarget, addItem } from '../domain/draft.js';
import { buildCatalog, byId } from '../domain/catalog.js';
import { KITCHEN } from '../domain/menu-cocina.js';
import { BAR_MENU } from '../domain/menu-cantaritos.js';

const M = byId(buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }));
const clock = () => '2026-12-14T19:05:00-06:00';
const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cabo-svc-')), 'cabo.sqlite');
const D5 = addItem(addItem(setTarget(emptyDraft('Carlos'), { kind: 'mesa', n: 5 }), 'P-011', M), 'C-tequila-don-julio-70-med', M);
const send = (commandId, draft = D5, extra = {}) => ({ type: 'SendDraft', commandId, draft, ...extra });

// Armador falso: no depende de splitByDest (TODO de Alan). Siempre barra y luego cocina.
const fakeBuild = ({ label, folio, mesero, time, order }) =>
  order.map((dest) => ({ dest, header: { label, folio, mesero, time }, items: [{ qty: 1, name: 'X', notes: [] }] }));

// Impresora falsa: registra destinos; `fallar` es un Set de destinos que fallan; `colgar` nunca responde.
function impresora() {
  const p = { log: [], fallar: new Set(), colgar: false, alLlamar: null };
  p.printOne = async (t) => {
    if (p.alLlamar) p.alLlamar(t);
    p.log.push(t.dest);
    if (p.colgar) return new Promise(() => {});
    if (p.fallar.has(t.dest)) throw new Error('sin_papel');
  };
  return p;
}
function servicio(file, imp, extra = {}) {
  const store = openStore(file);
  const svc = createPosService({ store, catalogMap: M, printOne: (t) => imp.printOne(t), clock, buildTickets: fakeBuild, ...extra });
  return { store, svc };
}

test('enviar guarda antes de imprimir', async () => {
  const imp = impresora(); const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  const vistos = [];
  imp.alLlamar = () => vistos.push(store.loadTurno(store.currentTurno().id).length);
  const r = await svc.execute(send('c1'));
  assert.equal(r.ok, true);
  assert.deepEqual(vistos, [2, 2]);                      // AccountOpened + ItemsSent ya en disco
  assert.deepEqual(r.jobs.map((j) => [j.id, j.estado]), [['c1:barra', 'impreso'], ['c1:cocina', 'impreso']]);
  assert.equal(svc.state().accounts.get('0001').label, 'Mesa 5');
  assert.equal(r.jobs[0].ticket.header.time, '19:05');
  store.close();
});

test('doble toque: un solo juego de tickets', async () => {
  const imp = impresora(); const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  await svc.execute(send('c1')); const r2 = await svc.execute(send('c1'));
  assert.deepEqual(imp.log, ['barra', 'cocina']);
  assert.deepEqual(r2.events, []);
  store.close();
});

// Review Focus 2: papel agotado después del ticket de barra
test('sin papel tras barra: solo se reimprime cocina', async () => {
  const imp = impresora(); imp.fallar.add('cocina');
  const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  const r = await svc.execute(send('c1'));
  assert.deepEqual(r.jobs.map((j) => j.estado), ['impreso', 'fallido']);
  assert.equal(r.jobs[1].error, 'sin_papel');
  imp.fallar.clear();
  const j = await svc.retryJob('c1:cocina');
  assert.equal(j.estado, 'impreso'); assert.equal(j.intentos, 2);
  assert.deepEqual(imp.log, ['barra', 'cocina', 'cocina']);
  store.close();
});

test('si falla el primero, el segundo queda no_intentado', async () => {
  const imp = impresora(); imp.fallar.add('barra');
  const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  const r = await svc.execute(send('c1'));
  assert.deepEqual(r.jobs.map((j) => j.estado), ['fallido', 'no_intentado']);
  store.close();
});

// Review Focus 1: se va la luz entre guardar e imprimir
test('apagón a mitad de imprimir: al arrancar el ticket queda incierto y no se imprime solo', async () => {
  const file = tmpFile();
  const imp1 = impresora(); imp1.colgar = true;
  const a = servicio(file, imp1, { printTimeoutMs: 60000 }); a.svc.boot();
  a.svc.execute(send('c1'));                              // nunca termina: la "luz" se va aquí
  await new Promise((r) => setTimeout(r, 50));
  const imp2 = impresora();
  const b = servicio(file, imp2);
  const { state, pendientes } = b.svc.boot();
  assert.equal(state.accounts.get('0001').label, 'Mesa 5');
  assert.deepEqual(pendientes.map((j) => [j.id, j.estado]), [['c1:barra', 'incierto'], ['c1:cocina', 'pendiente']]);
  assert.deepEqual(imp2.log, []);                          // boot no imprime nada solo
  b.store.close();
});

test('corte cerrado: openTurno abre un turno nuevo con el folio que sigue', async () => {
  const file = tmpFile(); const imp = impresora(); const { store, svc } = servicio(file, imp); svc.boot();
  await svc.execute(send('c1'));
  assert.deepEqual(svc.openTurno(), { error: 'corte_abierto' });
  await svc.execute({ type: 'PayAccount', commandId: 'p1', folio: '0001', method: 'efectivo' });
  await svc.execute({ type: 'CloseCorte', commandId: 'k1' });
  assert.deepEqual((await svc.execute(send('c2'))).error, 'corte_cerrado');
  assert.deepEqual(svc.openTurno(), { ok: true });
  await svc.execute(send('c3'));
  assert.ok(svc.state().accounts.has('0002'));
  assert.equal(svc.state().accounts.has('0001'), false);  // el turno nuevo empieza limpio
  store.close();
  // tras reiniciar, sigue en el turno nuevo
  const b = servicio(file, impresora()); assert.ok(b.svc.boot().state.accounts.has('0002')); b.store.close();
});

test('un error de decide no guarda ni imprime nada', async () => {
  const imp = impresora(); const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  assert.deepEqual(await svc.execute(send('x', emptyDraft('Ana'))), { error: 'sin_productos' });
  assert.deepEqual(store.loadTurno(store.currentTurno().id), []);
  assert.deepEqual(imp.log, []);
  store.close();
});

test('un pago se puede deshacer por el servicio', async () => {
  const imp = impresora(); const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  await svc.execute(send('c1'));
  const p = await svc.execute({ type: 'PayAccount', commandId: 'p1', folio: '0001', method: 'efectivo' });
  await svc.execute({ type: 'Undo', commandId: 'u1', token: p.undo });
  assert.equal(svc.state().accounts.get('0001').estado, 'abierta');
  store.close();
});

// Revisión final, Important 4: lo que ya salió queda impreso aunque se vaya la luz con el siguiente
test('apagón mientras sale cocina: barra queda impreso, solo cocina incierto', async () => {
  const file = tmpFile();
  const imp1 = impresora();
  imp1.printOne = async (t) => { imp1.log.push(t.dest); if (t.dest === 'cocina') return new Promise(() => {}); };
  const a = servicio(file, imp1, { printTimeoutMs: 60000 }); a.svc.boot();
  a.svc.execute(send('c1'));
  await new Promise((r) => setTimeout(r, 50));
  const b = servicio(file, impresora());
  const { pendientes } = b.svc.boot();
  assert.deepEqual(pendientes.map((j) => [j.id, j.estado]), [['c1:cocina', 'incierto']]);
  b.store.close();
});

// Revisión final, Important 7: una sola impresora → una sola fila de impresión
test('dos envíos a la vez no intercalan tickets', async () => {
  const imp = impresora(); const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  const lento = imp.printOne; imp.printOne = async (t) => { await new Promise((r) => setTimeout(r, 10)); return lento(t); };
  const D3 = addItem(setTarget(emptyDraft('Ana'), { kind: 'mesa', n: 3 }), 'P-001', M);
  await Promise.all([svc.execute(send('c1')), svc.execute(send('c2', D3))]);
  assert.deepEqual(imp.log, ['barra', 'cocina', 'barra', 'cocina']);
  store.close();
});
test('reimprimir mientras el envío sigue imprimiendo no duplica', async () => {
  const imp = impresora(); const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  const base = imp.printOne; imp.printOne = async (t) => { await new Promise((r) => setTimeout(r, 10)); return base(t); };
  const p = svc.execute(send('c1'));
  const r = svc.retryJob('c1:cocina');
  await Promise.all([p, r]);
  assert.deepEqual(imp.log, ['barra', 'cocina']);
  assert.equal((await r).estado, 'impreso');
  store.close();
});

// Revisión final, Important 3: los pendientes se calculan al momento, no al arrancar
test('pendientes() refleja lo que falló después del arranque', async () => {
  const imp = impresora(); imp.fallar.add('cocina');
  const { store, svc } = servicio(tmpFile(), imp);
  assert.deepEqual(svc.boot().pendientes, []);
  await svc.execute(send('c1'));
  assert.deepEqual(svc.pendientes().map((j) => [j.id, j.estado]), [['c1:cocina', 'fallido']]);
  store.close();
});

test('resolveJob saca el ticket de pendientes', async () => {
  const imp = impresora(); imp.fallar.add('cocina');
  const { store, svc } = servicio(tmpFile(), imp); svc.boot();
  await svc.execute(send('c1'));
  assert.deepEqual(svc.pendientes().map((j) => j.id), ['c1:cocina']);
  const j = svc.resolveJob('c1:cocina');
  assert.equal(j.estado, 'resuelto');
  assert.deepEqual(svc.pendientes(), []);
  assert.deepEqual(svc.resolveJob('nada'), { error: 'ticket_inexistente' });
  store.close();
});

test('cierre suma solo propinas de tarjeta y mixto, sin duplicar al reintentar', async () => {
  const imp = impresora();
  const file = tmpFile();
  const { store, svc } = servicio(file, imp);
  svc.boot();
  await svc.execute(send('uno'));
  const mixed = { type: 'PayAccount', folio: '0001', method: 'mixto', commandId: 'pago', cashCents: 32000, tipBasisPoints: 1500 };
  for (const cashCents of [0, -1, 82000, 82001, 0.5]) {
    assert.equal((await svc.execute({ ...mixed, cashCents })).error, 'reparto_invalido');
  }
  const payment = await svc.execute(mixed);
  assert.equal(payment.events[0].tipCents, 7500);
  await svc.execute({ type: 'Undo', commandId: 'undo', token: payment.undo });
  assert.equal(svc.state().accounts.get('0001').cashCents, undefined);
  await svc.execute({ ...mixed, commandId: 'otra' });
  await svc.execute(send('dos'));
  await svc.execute({ type: 'PayAccount', folio: '0002', method: 'tarjeta', tipBasisPoints: 1000, commandId: 'p2' });
  imp.fallar.add('propinas');
  const close = { type: 'CloseCorte', commandId: 'cerrar' };
  const result = await svc.execute(close);
  assert.equal(result.jobs[0].estado, 'fallido');
  const ticket = result.jobs[0].ticket;
  assert.equal(ticket.tips, 15700);
  assert.deepEqual(renderTicketHtml(ticket).match(/\$[\d,.]+/g), ['$157.00']);
  await svc.execute(close);
  assert.equal(imp.log.filter(d => d === 'propinas').length, 1);
  store.close();
  const next = servicio(file, imp);
  assert.equal(next.svc.boot().pendientes[0].ticket.tips, 15700);
  imp.fallar.clear();
  assert.equal((await next.svc.retryJob(result.jobs[0].id)).estado, 'impreso');
  assert.deepEqual(next.svc.pendientes(), []);
  next.store.close();
});

test('una cuenta pendiente sobrevive al reinicio antes y después del cambio de turno', async () => {
  const file = tmpFile();
  const imp = impresora();
  const first = servicio(file, imp);
  first.svc.boot();
  await first.svc.execute(send('pedido'));
  const before = first.svc.state();
  const close = { type: 'CloseCorte', commandId: 'cierre', confirmedVersion: before.version };
  await first.svc.execute({ type: 'NameAccount', commandId: 'nombre', folio: '0001', name: 'Pedro' });
  assert.equal((await first.svc.execute(close)).error,'cuentas_abiertas');
  const account = first.svc.state().accounts.get('0001');
  await first.svc.execute({ ...close, confirmedVersion: first.svc.state().version });
  first.store.close();
  const second = servicio(file, imp);
  second.svc.boot();
  const pay = { type: 'PayAccount', commandId: 'pago', folio: '0001', method: 'efectivo' };
  assert.equal((await second.svc.execute(pay)).error,'corte_cerrado');
  assert.equal(second.svc.openTurno().ok,true);
  second.store.close();
  const third = servicio(file, imp);
  const { state } = third.svc.boot();
  assert.deepEqual(state.accounts.get('0001'), { ...account, carried: true });
  assert.equal(state.nextFolio,2);
  assert.deepEqual(imp.log,['barra','cocina','propinas']);
  await third.svc.execute(send('extra', D5, { addTo:'0001' }));
  assert.equal(third.svc.state().accounts.get('0001').lines.length,4);
  assert.equal((await third.svc.execute(pay)).ok,true);
  third.store.close();
});
