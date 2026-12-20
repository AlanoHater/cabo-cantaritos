import { test } from 'node:test'; import assert from 'node:assert/strict';
import { emptyDraft, setTarget, addItem, changeQty, toggleNote, draftTotal, EXCL_PLATOS as EXCL } from './draft.js';
import { buildCatalog, byId } from './catalog.js';
import { KITCHEN } from './fixtures/menu-cocina-prueba.js';
import { BAR_MENU } from './fixtures/menu-cantaritos-prueba.js';

const M = byId(buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }));

test('comanda en borrador con los precios del README', () => {
  let d = emptyDraft('Carlos'); d = setTarget(d, { kind: 'mesa', n: 5 });
  d = addItem(d, 'P-011', M); d = addItem(d, 'P-011', M);           // Arrachera ×2 → una línea
  assert.equal(d.lines.length, 1); assert.equal(d.lines[0].qty, 2);
  d = addItem(d, 'C-tequila-jose-cuervo-especial-med', M);
  assert.equal(draftTotal(d, M), 28500 * 2 + 26500);
  assert.deepEqual(addItem(d, 'P-014', M), { error: 'agotado' });   // Pescado a la talla
  d = toggleNote(d, d.lines[0].id, 'término medio', EXCL); d = toggleNote(d, d.lines[0].id, 'tres cuartos', EXCL);
  assert.deepEqual(d.lines[0].notes, ['tres cuartos']);              // QA #11: términos excluyentes
  const withNote = addItem(d, 'P-011', M);                             // misma pieza con nota → línea nueva sin nota
  assert.equal(withNote.lines.filter((l) => l.pid === 'P-011').length, 2);
  assert.equal(changeQty(d, d.lines[1].id, -1).lines.length, 1);     // qty 0 elimina la línea
  assert.equal(d.mesero, 'Carlos');                                   // QA #13: el dueño se fija al crear
});

test('es inmutable: el borrador anterior no cambia', () => {
  const a = addItem(emptyDraft('Ana'), 'P-001', M);
  const b = changeQty(a, a.lines[0].id, +1);
  const c = toggleNote(b, b.lines[0].id, 'sin cebolla', []);
  assert.equal(a.lines[0].qty, 1); assert.equal(b.lines[0].qty, 2);
  assert.deepEqual(b.lines[0].notes, []); assert.deepEqual(c.lines[0].notes, ['sin cebolla']);
});

test('una nota se quita con un segundo toque; las no excluyentes se suman', () => {
  let d = addItem(emptyDraft('Ana'), 'P-011', M); const id = d.lines[0].id;
  d = toggleNote(d, id, 'término medio', EXCL); d = toggleNote(d, id, 'sin cebolla', EXCL);
  assert.deepEqual(d.lines[0].notes, ['término medio', 'sin cebolla']);
  d = toggleNote(d, id, 'término medio', EXCL);
  assert.deepEqual(d.lines[0].notes, ['sin cebolla']);
});

test('producto inexistente y borrador vacío', () => {
  assert.deepEqual(addItem(emptyDraft('Ana'), 'NO-EXISTE', M), { error: 'desconocido' });
  assert.equal(draftTotal(emptyDraft('Ana'), M), 0);
  assert.equal(emptyDraft('Ana').target, null);
});
