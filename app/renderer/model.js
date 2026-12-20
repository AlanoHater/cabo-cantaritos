// Lógica de pantalla pura (sin DOM): se prueba con node:test.
import { accountTotal } from '../domain/ledger.js';

// Mesa → folio de su cuenta abierta. Solo las etiquetas "Mesa N".
export function mesasOcupadas(accounts) {
  const m = new Map();
  for (const a of accounts) {
    const r = /^Mesa (\d+)$/.exec(a.label);
    if (a.estado === 'abierta' && r) m.set(Number(r[1]), a.folio);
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
  const porMetodo = {};
  const prods = new Map();
  let totalCents = 0;
  for (const a of pagadas) {
    const t = accountTotal(a);
    totalCents += t;
    porMetodo[a.method] = (porMetodo[a.method] || 0) + t;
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

// Navegación de la comanda: familia → subfamilia → productos, en el orden de `familias` y, dentro
// de cada subfamilia, en el del catálogo (que sigue el del menú). `sinLugar` junta los IDs que
// `ubicar` no supo acomodar: así un producto nunca desaparece en silencio.
export function armarFamilias(productos, familias, ubicar, nombres) {
  const out = familias.map((f) => ({ ...f, subs: f.subs.map((key) => ({ key, label: nombres[key] || key, items: [] })) }));
  const sinLugar = [];
  for (const p of productos) {
    const u = ubicar(p);
    const f = u && out.find((x) => x.id === u.fam);
    const s = f && f.subs.find((x) => x.key === u.sub);
    if (s) s.items.push(p); else sinLugar.push(p.id);
  }
  return { familias: out, sinLugar };
}

// Al cambiar de familia se conserva la subfamilia (CH · Tequila → MED · Tequila). Si la nueva
// familia no la tiene, null: se ven sus tarjetas y las botellas esperan a que se elija el licor.
export function subAlCambiar(fam, subActual) {
  return fam.subs.some((s) => s.key === subActual) ? subActual : null;
}

// Forma del bento de tarjetas de tipo (rejilla de 3 columnas). La forma depende solo de cuántos
// tipos hay y del orden del menú, nunca de ventas: así cada licor queda siempre en el mismo lugar.
// Con 2 tipos no hay a quién darle prioridad: mitad y mitad (decisión de Alan, 2026-12-19).
// El primero es héroe (2×2), los dos siguientes llenan la columna derecha y el resto va en
// renglones de 3; si el último renglón queda corto, su última tarjeta se estira.
export function formaBento(n) {
  if (n <= 2) return Array(n).fill('mitad');
  const forma = ['heroe', ...Array(n - 1).fill('')];
  const sobran = (n - 3) % 3;
  if (sobran === 1) forma[n - 1] = 'franja';
  if (sobran === 2) forma[n - 1] = 'doble';
  return forma;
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
