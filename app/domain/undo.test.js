import { test } from 'node:test'; import assert from 'node:assert/strict';
import { initialState, decide as decideRaw, apply, replay } from './ledger.js';
import { emptyDraft, setTarget, addItem } from './draft.js';
import { buildCatalog, byId } from './catalog.js';
import { KITCHEN } from './fixtures/menu-cocina-prueba.js';
import { BAR_MENU } from './fixtures/menu-cantaritos-prueba.js';

const M = byId(buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }));
// Las pruebas de la fase 1 usan este atajo con el catálogo; las de la fase 2 llaman a decideRaw.
const decide = (s, cmd) => decideRaw(s, cmd, { catalogMap: M });
const T = '2026-12-13T20:00:00-06:00';
const D5 = addItem(setTarget(emptyDraft('Carlos'), { kind: 'mesa', n: 5 }), 'P-011', M);
const D3 = addItem(setTarget(emptyDraft('Ana'), { kind: 'mesa', n: 3 }), 'P-001', M);
const applyAll = (s, evs) => evs.reduce(apply, s);

// Guarda cada evento aplicado para comprobar el replay.
function conLog() {
  const log = [];
  return { log, ap: (s, evs) => { evs.forEach((e) => log.push(e)); return applyAll(s, evs); } };
}

test('deshacer el pago inmediato vuelve la cuenta a abierta, y replay coincide', () => {
  const { log, ap } = conLog();
  let s = ap(initialState(48), decide(initialState(48), { type: 'SendDraft', commandId: 'c1', draft: D5, at: T }).events);
  const p = decide(s, { type: 'PayAccount', commandId: 'p1', folio: '0048', method: 'efectivo', at: T });
  s = ap(s, p.events);
  const u = decide(s, { type: 'Undo', commandId: 'u1', token: p.undo, at: T });
  assert.deepEqual(u.events.map((e) => e.type), ['Undone']);
  s = ap(s, u.events);
  assert.equal(s.accounts.get('0048').estado, 'abierta');
  assert.equal(s.accounts.get('0048').method, undefined);
  // replay con Undone reproduce el mismo estado
  assert.deepEqual(replay(log, 48), s);
  // ya se puede volver a pagar
  assert.ok(decide(s, { type: 'PayAccount', commandId: 'p1b', folio: '0048', method: 'tarjeta', at: T }).events.length);
});

// Review Focus 3 (QA #1, #2, #12): algo pasó en medio → rechazado, el estado no cambia
test('deshacer después de otro envío se rechaza con stale_undo', () => {
  let s = applyAll(initialState(48), decide(initialState(48), { type: 'SendDraft', commandId: 'c1', draft: D5, at: T }).events);
  const p2 = decide(s, { type: 'PayAccount', commandId: 'p2', folio: '0048', method: 'efectivo', at: T }); s = apply(s, p2.events[0]);
  s = applyAll(s, decide(s, { type: 'SendDraft', commandId: 's9', draft: D3, at: T }).events);
  const before = s;
  assert.deepEqual(decide(s, { type: 'Undo', commandId: 'u2', token: p2.undo, at: T }), { error: 'stale_undo' });
  assert.equal(s, before);
  assert.equal(s.accounts.get('0048').estado, 'pagada');
});

test('un envío no es deshacible (ya salió papel)', () => {
  const r = decide(initialState(48), { type: 'SendDraft', commandId: 'c1', draft: D5, at: T });
  const s = applyAll(initialState(48), r.events);
  const token = { eventIds: r.events.map((e) => e.id), version: s.version };
  assert.deepEqual(decide(s, { type: 'Undo', commandId: 'u3', token, at: T }), { error: 'no_deshacible' });
});

test('un deshacer no se deshace dos veces ni se deshace a sí mismo', () => {
  let s = applyAll(initialState(48), decide(initialState(48), { type: 'SendDraft', commandId: 'c1', draft: D5, at: T }).events);
  const p = decide(s, { type: 'PayAccount', commandId: 'p1', folio: '0048', method: 'efectivo', at: T }); s = applyAll(s, p.events);
  const u = decide(s, { type: 'Undo', commandId: 'u1', token: p.undo, at: T }); s = applyAll(s, u.events);
  // repetir el mismo comando (doble toque) es idempotente
  assert.deepEqual(decide(s, { type: 'Undo', commandId: 'u1', token: p.undo, at: T }).events, []);
  // otro comando con el mismo token ya es viejo
  assert.deepEqual(decide(s, { type: 'Undo', commandId: 'u1b', token: p.undo, at: T }), { error: 'stale_undo' });
  // el Undone mismo no es deshacible
  const tokU = { eventIds: u.events.map((e) => e.id), version: s.version };
  assert.deepEqual(decide(s, { type: 'Undo', commandId: 'u4', token: tokU, at: T }), { error: 'no_deshacible' });
});
