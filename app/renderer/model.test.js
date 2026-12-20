import { test } from 'node:test'; import assert from 'node:assert/strict';
import { mesasOcupadas, hace, resumenCorte, pendientesPorFolio, crearDeshacer, armarFamilias, subAlCambiar, formaBento } from './model.js';
import { NOTAS_POR_CAT, METODOS, FAMILIAS, SUBFAMILIAS, EXCLUYENTES, notasPara, ubicar } from './ui-config.js';
import { toggleNote } from '../domain/draft.js';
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

test('ui-config: cada categoría real tiene notas y los métodos de pago', () => {
  const M = byId(buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }));
  for (const c of new Set([...M.values()].map((p) => p.cat))) assert.ok(NOTAS_POR_CAT[c], `categoría sin notas: ${c}`);
  assert.deepEqual(METODOS.map((m) => m.id), ['efectivo', 'tarjeta', 'transferencia']);
});

// ============ Navegación: familia → subfamilia → producto (POS del cliente) ============
const CATALOGO = buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU });
const NAV = armarFamilias(CATALOGO, FAMILIAS, ubicar, SUBFAMILIAS);
const fam = (id) => NAV.familias.find((f) => f.id === id);
const sub = (f, k) => fam(f).subs.find((s) => s.key === k);

test('armarFamilias: cada producto del catálogo tiene lugar', () => {
  assert.deepEqual(NAV.sinLugar, []);
  const total = NAV.familias.reduce((a, f) => a + f.subs.reduce((b, s) => b + s.items.length, 0), 0);
  assert.equal(total, CATALOGO.length);   // ninguno aparece dos veces
});

test('armarFamilias: el orden de familias es el del POS', () => {
  assert.deepEqual(NAV.familias.map((f) => f.id), ['ch', 'med', 'gde', 'licores', 'alimentos', 'promos']);
  assert.deepEqual(fam('ch').subs.map((s) => s.label), ['Tequila', 'Mezcal', 'Ron Vodka Gin', 'Sabores']);
});

test('armarFamilias: CH · Tequila trae solo cantaritos chicos de tequila, en el orden del menú', () => {
  const items = sub('ch', 'tequila').items;
  assert.ok(items.length > 20);
  assert.ok(items.every((p) => p.size === 'ch' && p.group === 'tequila'));
  assert.equal(items[0].id, 'C-tequila-jose-cuervo-especial-ch');
  assert.ok(items.some((p) => p.id === 'C-tequila-patron-reposado-ch'));
});

test('armarFamilias: whisky solo en Licores, en shot y botella; Licores no tiene cantaritos', () => {
  assert.ok(sub('med', 'rvg').items.some((p) => p.brand === "Hendrick's"));
  for (const f of ['ch', 'med', 'gde']) assert.ok(!fam(f).subs.some((s) => s.key === 'whisky'));
  const w = sub('licores', 'whisky').items;
  assert.deepEqual([...new Set(w.map((p) => p.size))].sort(), ['botella', 'shot']);
  assert.ok(sub('licores', 'tequila').items.every((p) => p.size === 'shot'));
  assert.ok(sub('licores', 'cerveza').items.some((p) => p.name === 'Corona'));
});

// Cotejo contra la foto del menú impreso (2026-12-19): si un precio cambia, cambia aquí a propósito.
test('menú real: precios cotejados con la foto', () => {
  const M = byId(CATALOGO);
  const pesos = (id) => M.get(id).priceCents / 100;
  assert.deepEqual(['ch', 'med', 'gde', 'shot'].map((s) => pesos('C-tequila-jose-cuervo-especial-' + s)), [135, 325, 1390, 80]);
  assert.deepEqual(['ch', 'med', 'gde', 'shot'].map((s) => pesos('C-mezcal-400-conejos-joven-' + s)), [185, 465, 1890, 130]);
  assert.equal(pesos('C-whisky-macallan-12-botella'), 4490);
  assert.deepEqual(['ch', 'med', 'gde', 'shot'].map((s) => pesos('C-tequila-antiguo-herradura-' + s)), [165, 420, 1790, 100]);
  assert.equal(sub('ch', 'tequila').items.length, 48);
  assert.equal(M.get('C-whisky-macallan-12-botella').name, 'Botella · Macallan 12');
  assert.equal(pesos('P-081'), 495);   // Jagerbombs ×6
  assert.ok(CATALOGO.every((p) => p.priceCents > 0));
});

test('ui-config: el hielo es excluyente y la botella no ofrece notas de cantarito', () => {
  const d = { target: null, mesero: 'Ana', lines: [{ id: 1, pid: 'P-067', qty: 1, notes: [] }], nextId: 2 };
  const d2 = toggleNote(toggleNote(d, 1, 'sin hielo', EXCLUYENTES), 1, 'poco hielo', EXCLUYENTES);
  assert.deepEqual(d2.lines[0].notes, ['poco hielo']);
  const M = byId(CATALOGO);
  assert.deepEqual(notasPara(M.get('C-whisky-macallan-12-botella')), []);
  assert.ok(notasPara(M.get('C-whisky-macallan-12-shot')).length > 0);
});

test('formaBento: héroe 2×2, columna derecha y renglones de 3 sin huecos; con 2, mitad y mitad', () => {
  assert.deepEqual(formaBento(2), ['mitad', 'mitad']);
  assert.deepEqual(formaBento(3), ['heroe', '', '']);
  assert.deepEqual(formaBento(4), ['heroe', '', '', 'franja']);
  assert.deepEqual(formaBento(5), ['heroe', '', '', '', 'doble']);
  assert.deepEqual(formaBento(6), ['heroe', '', '', '', '', '']);
  assert.deepEqual(formaBento(7), ['heroe', '', '', '', '', '', 'franja']);
  // Celdas ocupadas = 3 columnas × renglones completos (nunca queda un hueco).
  const area = { heroe: 4, franja: 3, doble: 2, '': 1 };
  for (let n = 3; n <= 12; n++) assert.equal(formaBento(n).reduce((a, c) => a + area[c], 0) % 3, 0, `n=${n}`);
});

test('subAlCambiar: conserva la subfamilia si existe; si no, ninguna (se ven las tarjetas)', () => {
  assert.equal(subAlCambiar(fam('med'), 'mezcal'), 'mezcal');
  assert.equal(subAlCambiar(fam('ch'), 'whisky'), null);
  assert.equal(subAlCambiar(fam('alimentos'), null), null);
  assert.equal(subAlCambiar(fam('promos'), 'tequila'), null);
});
