// Datos de la interfaz que decide el restaurante. TODO lo de aquí es PROVISIONAL hasta que el
// dueño responda la fase 0 (docs/PLAN-MAESTRO.md): cambiar un supuesto es editar este archivo.
import { EXCL_PLATOS } from '../domain/draft.js';

// Familias → subfamilias, con los nombres y el orden del POS que ya usa el restaurante (fotos del
// 2026-12-19) y las secciones de su menú impreso. La talla del cantarito es la familia: primero
// CH/MED/GDE, luego el licor, luego la marca.
const SUBS_CANTARITO = ['tequila', 'mezcal', 'rvg', 'sabores'];
export const FAMILIAS = [
  { id: 'ch', label: 'Cantaritos', tam: 'CH', subs: SUBS_CANTARITO },
  { id: 'med', label: 'Cantaritos', tam: 'MED', subs: SUBS_CANTARITO },
  { id: 'gde', label: 'Cantaritos', tam: 'GDE', subs: SUBS_CANTARITO },
  { id: 'licores', label: 'Licores y cerveza', subs: ['tequila', 'mezcal', 'rvg', 'sabores', 'whisky', 'cerveza'] },
  { id: 'alimentos', label: 'Alimentos y sin alcohol', subs: ['comida', 'otros'] },
  // Una sola subfamilia: la comanda va directo a los productos, sin tarjetas. Litros y Micheladas LT
  // no se venden por aquí (decisión del dueño, 2026-12-19: se ignora lo que dice "desde").
  { id: 'promos', label: 'Promociones', subs: ['shots'] }
];
export const SUBFAMILIAS = {
  tequila: 'Tequila', mezcal: 'Mezcal', rvg: 'Ron Vodka Gin', sabores: 'Sabores', whisky: 'Whisky',
  cerveza: 'Cerveza', comida: 'Comida y snacks', otros: 'Otros',
  shots: 'Shots'
};

// Dónde aparece cada producto en la comanda: { fam, sub } con claves de FAMILIAS / SUBFAMILIAS.
// Un producto sin lugar no se muestra (la prueba de model.test.js exige que no quede ninguno).
const DE_CATEGORIA = {
  Comida: { fam: 'alimentos', sub: 'comida' },
  Otros: { fam: 'alimentos', sub: 'otros' },
  Cerveza: { fam: 'licores', sub: 'cerveza' },
  Promos: { fam: 'promos', sub: 'shots' }
};
export function ubicar(p) {
  // Licores: el grupo del menú es la subfamilia; la talla del cantarito es la familia, y los
  // shots y las botellas van a Licores.
  if (p.cat === 'Cantaritos') return { fam: p.size === 'shot' || p.size === 'botella' ? 'licores' : p.size, sub: p.group };
  return DE_CATEGORIA[p.cat] || null;
}

// Notas rápidas por categoría (QA: no "término medio" en una bebida).
export const NOTAS_POR_CAT = {
  'Cantaritos': ['sin sal', 'sin chile', 'poco hielo'],
  'Comida': ['sin chile', 'sin cebolla', 'salsa aparte', 'sin queso'],
  'Cerveza': ['bien fría', 'sin vaso'],
  'Otros': ['sin hielo', 'poco hielo', 'sin azúcar'],
  'Promos': ['sin sal', 'sin chile']
};
// Grupos de notas que se excluyen entre sí: marcar una quita las otras del grupo (QA 11).
export const EXCLUYENTES = [...EXCL_PLATOS, ['sin hielo', 'poco hielo']];
// Notas que se ofrecen para un producto. La botella comparte categoría con el cantarito, pero
// "sin sal" o "sin chile" no aplican a una botella cerrada.
export function notasPara(p) {
  return p.size === 'botella' ? [] : NOTAS_POR_CAT[p.cat] || [];
}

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
