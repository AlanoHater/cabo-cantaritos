import { test } from 'node:test'; import assert from 'node:assert/strict';
import { buildCatalog, byId, slug } from './catalog.js';
import { KITCHEN } from './fixtures/menu-cocina-prueba.js';
import { BAR_MENU } from './fixtures/menu-cantaritos-prueba.js';

const cat = buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }); const m = byId(cat);

test('slug sin acentos ni símbolos', () => {
  assert.equal(slug('José Cuervo Trad. Reposado'), 'jose-cuervo-trad-reposado');
  assert.equal(slug("Tito's"), 'tito-s');
});
test('cantaritos: id por marca, nombre con tamaño primero, a barra', () => {
  assert.equal(m.get('C-tequila-don-julio-70-med').priceCents, 53500);
  assert.equal(m.get('C-tequila-don-julio-70-med').name, 'Cantarito MED · Don Julio 70');
  assert.equal(m.get('C-whisky-macallan-12-shot').name, 'Shot · Macallan 12');
  assert.equal(m.has('C-whisky-macallan-12-ch'), false);           // celda null = no existe
  assert.ok(cat.filter((p) => p.cat === 'Cantaritos').every((p) => p.dest === 'barra'));
});
test('cocina conserva P-0xx y el destino por producto', () => {
  assert.equal(m.get('P-011').name, 'Arrachera'); assert.equal(m.get('P-011').priceCents, 28500);
  assert.equal(m.get('P-014').available, false);                   // Pescado a la talla
  assert.equal(m.get('P-021').name, 'Agua de horchata'); assert.equal(m.get('P-021').dest, 'cocina');
  assert.equal(m.get('P-023').dest, 'barra');                      // Refresco
});
// Review Focus 1: insertar una marca no cambia los IDs existentes
test('insertar una marca no cambia los IDs existentes', () => {
  const bar2 = structuredClone(BAR_MENU); bar2.groups[0].items.unshift({ name: 'Nueva', ch: 100, med: null, gde: null, shot: null });
  assert.equal(byId(buildCatalog({ kitchen: KITCHEN, bar: bar2 })).get('C-tequila-don-julio-70-med').priceCents, 53500);
});
test('IDs únicos; una marca duplicada es un error', () => {
  assert.equal(new Set(cat.map((p) => p.id)).size, cat.length);
  const dup = structuredClone(BAR_MENU); dup.groups[0].items.push({ ...dup.groups[0].items[0] });
  assert.throws(() => buildCatalog({ kitchen: KITCHEN, bar: dup }), /duplicado/);
});

// Revisión final, Important 1: los IDs de cocina tampoco dependen de la posición
test('quitar o insertar un platillo no cambia los IDs de cocina', () => {
  const k2 = structuredClone(KITCHEN);
  k2.items = k2.items.filter((p) => p.name !== 'Ceviche');
  k2.items.unshift({ id: 'P-100', name: 'Nuevo', price: 50, cat: 'Entradas' });
  const m2 = byId(buildCatalog({ kitchen: k2, bar: BAR_MENU }));
  assert.equal(m2.get('P-011').name, 'Arrachera'); assert.equal(m2.get('P-005').name, 'Tostadas de tinga');
  assert.equal(m2.has('P-004'), false);
});
