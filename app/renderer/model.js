// Lógica de pantalla pura (sin DOM): se prueba con node:test.
import { accountTotal, paymentSummary } from '../domain/ledger.js';

// Mesa → folio de su cuenta abierta. Solo las etiquetas "Mesa N".
export function mesasOcupadas(accounts) {
  const m = new Map();
  for (const a of accounts) {
    const r = /^Mesa (\d+)$/.exec(a.label);
    if (a.estado === 'abierta' && (a.tableId || r)) m.set(a.tableId || Number(r[1]), a.folio);
  }
  return m;
}

// Tiempo desde que se abrió una cuenta. Nunca negativo (reloj desfasado).
export function hace(desdeIso, ahoraMs) {
  const min = Math.max(0, Math.round((ahoraMs - Date.parse(desdeIso)) / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

// Resumen del turno. Venta = cuentas pagadas, con el precio congelado de cada línea.
export function resumenCorte(accounts) {
  const pagadas = accounts.filter((a) => a.estado === 'pagada');
  const amounts = paymentSummary(pagadas);
  const porMetodo = {};
  if (amounts.cash) porMetodo.efectivo = amounts.cash;
  if (amounts.card) porMetodo.tarjeta = amounts.card;
  if (amounts.transfer) porMetodo.transferencia = amounts.transfer;
  const prods = new Map();
  let totalCents = 0;
  for (const a of pagadas) {
    const t = accountTotal(a);
    totalCents += t;
    for (const l of a.lines) {
      const p = prods.get(l.pid) || { name: l.name, qty: 0, cents: 0 };
      p.qty += l.qty; p.cents += l.qty * l.priceCents;
      prods.set(l.pid, p);
    }
  }
  const top = [...prods.values()].sort((x, y) => y.cents - x.cents).slice(0, 8);
  return {
    totalCents, cuentas: pagadas.length,
    promedioCents: pagadas.length ? Math.round(totalCents / pagadas.length) : 0,
    porMetodo, top, abiertas: accounts.filter((a) => a.estado === 'abierta').length
  };
}

export function pendientesPorFolio(jobs) {
  const m = new Map();
  for (const j of jobs) m.set(j.folio, [...(m.get(j.folio) || []), j]);
  return m;
}

// Un Deshacer guarda el estado de ANTES y el de DESPUÉS de la acción. Solo vale mientras el
// estado actual siga siendo ese "después" (mismo objeto, o misma versión si es un número):
// si algo lo reemplazó (enviar, descartar, otra acción), el Deshacer caduca en vez de pisar
// lo nuevo. Así se cierran los bugs 1 y 2 del QA por construcción.
export function crearDeshacer() {
  let o = null;
  return {
    ofrecer(antes, despues, mensaje) { o = { antes, despues, mensaje }; },
    vigente(actual) { return o !== null && o.despues === actual; },
    mensaje() { return o ? o.mensaje : null; },
    tomar(actual) {
      const r = o && o.despues === actual ? o.antes : null;
      o = null;
      return r;
    },
    limpiar() { o = null; }
  };
}
