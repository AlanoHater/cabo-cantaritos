// Datos de la interfaz que decide el restaurante. TODO lo de aquí es PROVISIONAL hasta que el
// dueño responda la fase 0 (docs/PLAN-MAESTRO.md): cambiar un supuesto es editar este archivo.
import { EXCL_PLATOS } from '../domain/draft.js';

// Familias → subfamilias, con los nombres y el orden del POS que ya usa el restaurante (fotos del
// 2026-12-19). La talla del cantarito es la familia: primero CH/MED/GDE, luego el licor, luego la marca.
// Sabores y Promociones aún no tienen productos (el dueño debe pasar la lista).
const SUBS_CANTARITO = ['tequila', 'mezcal', 'rvg', 'sabores'];
export const FAMILIAS = [
  { id: 'ch', label: 'Cantaritos', tam: 'CH', subs: SUBS_CANTARITO },
  { id: 'med', label: 'Cantaritos', tam: 'MED', subs: SUBS_CANTARITO },
  { id: 'gde', label: 'Cantaritos', tam: 'GDE', subs: SUBS_CANTARITO },
  { id: 'licores', label: 'Licores y cerveza', subs: ['tequila', 'mezcal', 'rvg', 'whisky', 'cocteles', 'cerveza'] },
  { id: 'alimentos', label: 'Alimentos y sin alcohol', subs: ['entradas', 'platos', 'postres', 'bebidas'] },
  { id: 'promos', label: 'Promociones', subs: [] }
];
export const SUBFAMILIAS = {
  tequila: 'Tequila', mezcal: 'Mezcal', rvg: 'Ron Vodka Gin', sabores: 'Sabores', whisky: 'Whisky',
  cocteles: 'Cócteles', cerveza: 'Cerveza',
  entradas: 'Entradas', platos: 'Platos fuertes', postres: 'Postres', bebidas: 'Bebidas sin alcohol'
};

// Dónde aparece cada producto en la comanda: { fam, sub } con claves de FAMILIAS / SUBFAMILIAS.
// Un producto sin lugar no se muestra (la prueba de model.test.js exige que no quede ninguno).
const SUB_DE_GRUPO = { tequila: 'tequila', mezcal: 'mezcal', ron: 'rvg', vodka: 'rvg', whisky: 'whisky' };
export function ubicar(p) {
  // Cantaritos: la talla es la familia; los shots van a Licores con las mismas subfamilias.
  if (p.cat === 'Cantaritos') return { fam: p.size === 'shot' ? 'licores' : p.size, sub: SUB_DE_GRUPO[p.group] };
  // TODO(human): el resto del menú (p.cat: Entradas, Platos fuertes, Bebidas, Cócteles, Postres).
  return null;
}

// Notas rápidas por categoría (QA: no "término medio" en una bebida).
export const NOTAS_POR_CAT = {
  'Cantaritos': ['sin sal', 'sin chile', 'poco hielo'],
  'Entradas': ['sin cebolla', 'sin cilantro', 'sin chile', 'aparte'],
  'Platos fuertes': ['término rojo', 'término medio', 'tres cuartos', 'bien cocido', 'sin cebolla'],
  'Bebidas': ['sin hielo', 'sin azúcar', 'poco hielo'],
  'Cócteles': ['sin hielo', 'sin sal', 'sin azúcar', 'doble'],
  'Postres': ['para compartir', 'sin crema', 'aparte']
};
export const EXCLUYENTES = EXCL_PLATOS;

// Supuesto: kiosco compartido, el mesero se elige en el riel y se queda puesto.
export const MESEROS = ['Carlos', 'Ana', 'Luis', 'María'];
// Supuesto: cuentas por mesa (1–16) o Para llevar con nombre opcional.
export const MESAS = Array.from({ length: 16 }, (_, i) => i + 1);
// Supuesto: se registra el método; sin propina.
export const METODOS = [
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'tarjeta', label: 'Tarjeta' },
  { id: 'transferencia', label: 'Transferencia' }
];
// Tema noche automático entre estas horas (el dueño fija la hora real).
export const NOCHE = { desde: 19, hasta: 8 };
export const RESTAURANTE = 'Cabo Cantaritos';
