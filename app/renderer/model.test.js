import { test } from 'node:test'; import assert from 'node:assert/strict';
import { mesasOcupadas, hace, resumenCorte, pendientesPorFolio, crearDeshacer } from './model.js';
import { FAVS, CATS, NOTAS_POR_CAT, METODOS } from './ui-config.js';
import { buildCatalog, byId } from '../domain/catalog.js';
import { KITCHEN } from '../domain/menu-cocina.js';
import { BAR_MENU } from '../domain/menu-cantaritos.js';

const linea = (name, qty, priceCents) => ({ id: name, pid: name, name, qty, priceCents, notes: [] });
const cuenta = (folio, label, estado, lines, extra = {}) => ({ folio, label, estado, mesero: 'Ana', openedAt: '2026-12-14T19:00:00-06:00', lines, ...extra });
const CUENTAS = [
  cuenta('0001', 'Mesa 5', 'pagada', [linea('Arrachera', 2, 28500)], { method: 'efectivo' }),
  cuenta('0002', 'Para llevar · Jorge', 'pagada', [linea('Guacamole', 1, 12000), linea('Arrachera', 1, 28500)], { method: 'tarjeta' }),
  cuenta('0003', 'Mesa 7', 'abierta', [linea('Flan', 3, 7500)])
];

test('mesasOcupadas: solo cuentas abiertas de mesa', () => {
  const m = mesasOcupadas([...CUENTAS, cuenta('0004', 'Para llevar', 'abierta', [])]);
  assert.deepEqual([...m], [[7, '0003']]);
});

test('hace: minutos y horas', () => {
  const desde = '2026-12-14T19:00:00-06:00';
  const t = Date.parse(desde);
  assert.equal(hace(desde, t + 12 * 60000), '12 min');
  assert.equal(hace(desde, t + 65 * 60000), '1 h 5 min');
  assert.equal(hace(desde, t - 5000), '0 min');   // reloj desfasado: nunca negativo
});

test('resumenCorte: solo lo pagado es venta, por método y lo más vendido', () => {
  const r = resumenCorte(CUENTAS);
  assert.equal(r.totalCents, 57000 + 40500);
  assert.equal(r.cuentas, 2);
  assert.equal(r.promedioCents, 48750);
  assert.deepEqual(r.porMetodo, { efectivo: 57000, tarjeta: 40500 });
  assert.deepEqual(r.top.map((p) => [p.name, p.qty, p.cents]), [['Arrachera', 3, 85500], ['Guacamole', 1, 12000]]);
  assert.equal(r.abiertas, 1);
  assert.deepEqual(resumenCorte([]), { totalCents: 0, cuentas: 0, promedioCents: 0, porMetodo: {}, top: [], abiertas: 0 });
});

test('pendientesPorFolio agrupa los tickets que faltan', () => {
  const m = pendientesPorFolio([{ id: 'a:barra', folio: '0001' }, { id: 'a:cocina', folio: '0001' }, { id: 'b:cocina', folio: '0002' }]);
  assert.deepEqual(m.get('0001').map((j) => j.id), ['a:barra', 'a:cocina']);
  assert.equal(m.get('0002').length, 1);
});

test('crearDeshacer: vale solo si nada cambió desde la acción (QA 1 y 2)', () => {
  const u = crearDeshacer();
  const antes = { n: 1 }, despues = { n: 2 }, otro = { n: 2 };
  u.ofrecer(antes, despues, 'Se quitó Flan');
  assert.equal(u.mensaje(), 'Se quitó Flan');
  assert.equal(u.vigente(otro), false);      // igual en valor, pero ya es otro estado
  assert.equal(u.vigente(despues), true);
  assert.equal(u.tomar(despues), antes);
  assert.equal(u.tomar(despues), null);      // se usa una sola vez
  u.ofrecer(antes, despues, 'x');
  assert.equal(u.tomar(otro), null);         // caducado: no devuelve nada y se limpia
  assert.equal(u.mensaje(), null);
});

test('ui-config: favoritos existen y cada categoría tiene notas', () => {
  const M = byId(buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }));
  for (const id of FAVS) assert.ok(M.get(id), `favorito inexistente: ${id}`);
  assert.equal(CATS[0], 'Cantaritos');
  const catsReales = new Set([...M.values()].map((p) => p.cat));
  for (const c of CATS) { assert.ok(catsReales.has(c), `categoría sin productos: ${c}`); assert.ok(NOTAS_POR_CAT[c]); }
  assert.deepEqual(METODOS.map((m) => m.id), ['efectivo', 'tarjeta', 'transferencia']);
});
