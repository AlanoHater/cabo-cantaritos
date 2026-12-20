import { test } from 'node:test'; import assert from 'node:assert/strict';
import { splitByDest, buildTickets } from './routing.js';
import { buildCatalog, byId } from './catalog.js';
import { KITCHEN } from './fixtures/menu-cocina-prueba.js';
import { BAR_MENU } from './fixtures/menu-cantaritos-prueba.js';

const M = byId(buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }));
// Arrachera (cocina), Cantarito MED (barra), Agua de horchata (Bebidas, pero override → cocina)
const lines = [
  { id: 1, pid: 'P-011', qty: 2, notes: ['término medio'] },
  { id: 2, pid: 'C-tequila-jose-cuervo-especial-med', qty: 1, notes: ['sin sal'] },
  { id: 3, pid: 'P-021', qty: 1, notes: [] }
];
const cocinaOnly = { id: 9, pid: 'P-001', qty: 1, notes: [] };
const args = { label: 'Mesa 5', folio: '0048', mesero: 'Carlos', time: '18:19', lines, catalogMap: M, order: ['barra', 'cocina'] };

test('splitByDest: todo va a cocina (un solo destino), en el orden original', () => {
  const s = splitByDest(lines, M);
  assert.deepEqual(s.cocina.map((l) => l.pid), ['P-011', 'C-tequila-jose-cuervo-especial-med', 'P-021']);
  assert.deepEqual(s.barra, []);
});
test('splitByDest: vacío da dos listas vacías', () => {
  assert.deepEqual(splitByDest([], M), { cocina: [], barra: [] });
});
test('splitByDest: no muta ni copia de más (las líneas son las mismas)', () => {
  const s = splitByDest(lines, M);
  assert.equal(s.cocina[0], lines[0]); assert.equal(lines.length, 3);
});
test('splitByDest: un Refresco también va a cocina', () => {
  const s = splitByDest([{ id: 1, pid: 'P-023', qty: 1, notes: [] }], M);
  assert.equal(s.cocina.length, 1); assert.equal(s.barra.length, 0);
});

test('buildTickets: un solo ticket de cocina con todas las líneas', () => {
  const t = buildTickets(args);
  assert.deepEqual(t.map((x) => x.dest), ['cocina']);
  assert.deepEqual(t[0].items[1], { qty: 1, name: 'Cantarito MED · José Cuervo Especial', notes: ['sin sal'] });
  assert.deepEqual(t[0].header, { label: 'Mesa 5', folio: '0048', mesero: 'Carlos', time: '18:19' });
  assert.deepEqual(buildTickets({ ...args, order: ['cocina', 'barra'] }).map((x) => x.dest), ['cocina']);
});
test('buildTickets: extra va en el encabezado', () => {
  const t = buildTickets({ ...args, lines: [cocinaOnly], extra: 'AGREGADO' });
  assert.equal(t.length, 1); assert.equal(t[0].dest, 'cocina'); assert.equal(t[0].header.extra, 'AGREGADO');
});
