// Dinero en centavos enteros dentro del núcleo. Solo se formatea al mostrar.

export function toCents(pesos) {
  return Math.round(pesos * 100);
}

// fmtMXN(138500) -> '$1,385.00'. Sin Intl para que no dependa del idioma del sistema.
export function fmtMXN(cents) {
  const signo = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const pesos = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${signo}$${pesos}.${String(abs % 100).padStart(2, '0')}`;
}

// Precios con IVA incluido (16 %). Aritmética entera: subtotal = round(total / 1.16).
export function ivaBreakdown(totalCents) {
  const subtotal = Math.round((totalCents * 100) / 116);
  return { subtotal, iva: totalCents - subtotal };
}
