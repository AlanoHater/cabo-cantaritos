// Datos de la interfaz que decide el restaurante. TODO lo de aquí es PROVISIONAL hasta que el
// dueño responda la fase 0 (docs/PLAN-MAESTRO.md): cambiar un supuesto es editar este archivo.
import { EXCL_PLATOS } from '../domain/draft.js';

// Orden del riel de categorías. Cantaritos primero: es la especialidad y abre por defecto.
export const CATS = ['Cantaritos', 'Entradas', 'Platos fuertes', 'Bebidas', 'Cócteles', 'Postres'];

// 4 favoritos fijos (los define el dueño; nunca se reordenan solos). IDs por slug de marca.
export const FAVS = [
  'C-tequila-jose-cuervo-especial-ch',
  'C-tequila-jose-cuervo-especial-med',
  'C-tequila-jose-cuervo-especial-gde',
  'C-tequila-don-julio-70-med'
];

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
// Supuesto: cuentas por mesa (1–15) o Para llevar con nombre opcional.

// La propina con tarjeta se registra por separado.
export const METODOS = [
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'tarjeta', label: 'Tarjeta' },
  { id: 'transferencia', label: 'Transferencia' }
];
export const OPCIONES_PAGO = [...METODOS, { id: 'mixto', label: 'Pago mixto' }];
// Tema noche automático entre estas horas (el dueño fija la hora real).
export const NOCHE = { desde: 19, hasta: 8 };
export const RESTAURANTE = 'Cabo Cantaritos';
