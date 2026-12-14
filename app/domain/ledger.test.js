import { test } from 'node:test'; import assert from 'node:assert/strict';
import { initialState, decide, apply, replay } from './ledger.js';
import { emptyDraft, setTarget, addItem } from './draft.js';
import { buildCatalog, byId } from './catalog.js';
import { KITCHEN } from './menu-cocina.js';
import { BAR_MENU } from './menu-cantaritos.js';

const M = byId(buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }));
const T0 = '2026-12-13T18:19:00-06:00', T1 = '2026-12-13T18:40:00-06:00', T2 = '2026-12-13T19:30:00-06:00';
const T3 = '2026-12-13T23:59:00-06:00', T4 = '2026-12-14T00:05:00-06:00';
const D5 = addItem(setTarget(emptyDraft('Carlos'), { kind: 'mesa', n: 5 }), 'P-011', M);
const D_GUAC = addItem(emptyDraft('Carlos'), 'P-001', M);

// Aplica y guarda cada evento, como hará la fase 2 en SQLite.
function run(s, cmd, log) {
  const r = decide(s, cmd);
  assert.ok(r.events, `se esperaba éxito y llegó ${JSON.stringify(r)}`);
  r.events.forEach((e) => { log.push(e); s = apply(s, e); });
  return s;
}

test('flujo del día: abrir, agregar, pagar, cerrar corte y replay', () => {
  const ALL_EVENTS = [];
  let s = initialState(48);
  s = run(s, { type: 'SendDraft', commandId: 'c1', draft: D5, at: T0 }, ALL_EVENTS);
  assert.equal(s.accounts.get('0048').label, 'Mesa 5'); assert.equal(s.nextFolio, 49);
  assert.equal(s.accounts.get('0048').mesero, 'Carlos'); assert.equal(s.accounts.get('0048').openedAt, T0);
  // Review Focus 2: doble toque
  assert.deepEqual(decide(s, { type: 'SendDraft', commandId: 'c1', draft: D5, at: T0 }).events, []);
  // agregar a cuenta abierta: no crea folio nuevo
  s = run(s, { type: 'SendDraft', commandId: 'c2', draft: D_GUAC, addTo: '0048', at: T1 }, ALL_EVENTS);
  assert.equal(s.nextFolio, 49);
  assert.deepEqual(s.accounts.get('0048').lines.map((l) => l.pid), ['P-011', 'P-001']);
  assert.equal(new Set(s.accounts.get('0048').lines.map((l) => l.id)).size, 2);   // ids de línea únicos en la cuenta
  // CloseCorte con cuentas abiertas → error
  assert.deepEqual(decide(s, { type: 'CloseCorte', commandId: 'cx', at: T2 }), { error: 'cuentas_abiertas' });
  // QA #3: corte cerrado bloquea envíos
  s = run(s, { type: 'PayAccount', commandId: 'c3', folio: '0048', method: 'efectivo', at: T2 }, ALL_EVENTS);
  assert.equal(s.accounts.get('0048').estado, 'pagada');
  s = run(s, { type: 'CloseCorte', commandId: 'c4', at: T3 }, ALL_EVENTS);
  assert.deepEqual(decide(s, { type: 'SendDraft', commandId: 'c5', draft: D5, at: T4 }), { error: 'corte_cerrado' });
  // Review Focus 5: replay determinista
  assert.deepEqual(replay(ALL_EVENTS, 48), s);
  assert.deepEqual(replay(ALL_EVENTS, 48), replay(ALL_EVENTS, 48));
});

test('eventos con id determinista, versión y hora del comando', () => {
  const r = decide(initialState(48), { type: 'SendDraft', commandId: 'c1', draft: D5, at: T0 });
  assert.deepEqual(r.events.map((e) => e.id), ['c1:0', 'c1:1']);
  assert.deepEqual(r.events.map((e) => e.type), ['AccountOpened', 'ItemsSent']);
  assert.deepEqual(r.events.map((e) => e.version), [1, 2]);
  assert.ok(r.events.every((e) => e.at === T0 && e.commandId === 'c1'));
  assert.equal(r.undo, undefined);                                   // un envío no se deshace
});

test('apply no muta el estado anterior', () => {
  const s0 = initialState(48);
  const r = decide(s0, { type: 'SendDraft', commandId: 'c1', draft: D5, at: T0 });
  const s1 = r.events.reduce(apply, s0);
  assert.equal(s0.accounts.size, 0); assert.equal(s0.seen.size, 0); assert.equal(s0.nextFolio, 48);
  assert.equal(s1.accounts.size, 1);
});

test('errores de validación', () => {
  const s0 = initialState(48);
  assert.deepEqual(decide(s0, { type: 'SendDraft', commandId: 'x', draft: emptyDraft('Ana'), at: T0 }), { error: 'sin_productos' });
  assert.deepEqual(decide(s0, { type: 'SendDraft', commandId: 'x', draft: D_GUAC, at: T0 }), { error: 'sin_destino' });
  assert.deepEqual(decide(s0, { type: 'SendDraft', commandId: 'x', draft: D_GUAC, addTo: '0099', at: T0 }), { error: 'cuenta_no_abierta' });
  assert.deepEqual(decide(s0, { type: 'PayAccount', commandId: 'x', folio: '0099', method: 'efectivo', at: T0 }), { error: 'cuenta_no_abierta' });
  assert.deepEqual(decide(s0, { type: 'Nada', commandId: 'x', at: T0 }), { error: 'comando_desconocido' });
});

test('etiquetas de nombre y para llevar', () => {
  const dn = addItem(setTarget(emptyDraft('Ana'), { kind: 'nombre', name: 'DIEGO DORI' }), 'P-001', M);
  const dl = addItem(setTarget(emptyDraft('Ana'), { kind: 'llevar', name: 'Sra. López' }), 'P-001', M);
  let s = initialState(1);
  s = decide(s, { type: 'SendDraft', commandId: 'a', draft: dn, at: T0 }).events.reduce(apply, s);
  s = decide(s, { type: 'SendDraft', commandId: 'b', draft: dl, at: T0 }).events.reduce(apply, s);
  assert.equal(s.accounts.get('0001').label, 'DIEGO DORI');
  assert.equal(s.accounts.get('0002').label, 'Para llevar · Sra. López');
});

// Revisión final, Important 2: un hueco o un duplicado en el registro se detecta en el replay
test('apply exige versiones consecutivas', () => {
  const r = decide(initialState(48), { type: 'SendDraft', commandId: 'c1', draft: D5, at: T0 });
  assert.throws(() => replay([r.events[1]], 48), /versión/);              // falta AccountOpened
  assert.throws(() => replay([r.events[0], r.events[0]], 48), /versión/); // duplicado
});
// Revisión final, Important 5: un comando mal formado no se toma como duplicado
test('comandos sin commandId, at o token se rechazan', () => {
  const s0 = initialState(48);
  assert.deepEqual(decide(s0, { type: 'SendDraft', draft: D5, at: T0 }), { error: 'comando_invalido' });
  assert.deepEqual(decide(s0, { type: 'SendDraft', commandId: 'c1', draft: D5 }), { error: 'comando_invalido' });
  assert.deepEqual(decide(s0, { type: 'Undo', commandId: 'u', at: T0 }), { error: 'comando_invalido' });
});
