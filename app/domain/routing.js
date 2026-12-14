// Ruteo: qué va en el ticket de cocina y qué en el de barra (misma TM-T20II, dos tickets con corte).

// splitByDest(lines, catalogMap) -> { cocina: Line[], barra: Line[] }
// El destino es por PRODUCTO (catalogMap.get(l.pid).dest), no por categoría.
export function splitByDest(lines, catalogMap) {
  // TODO(human): implementa el reparto. Las pruebas de routing.test.js fijan el contrato.
  throw new Error('splitByDest sin implementar');
}

// Arma los tickets a imprimir: solo los destinos con líneas, en el orden pedido.
// El orden ['barra', 'cocina'] es provisional hasta la fase 0 (pregunta 7).
export function buildTickets({ label, folio, mesero, time, lines, catalogMap, order, extra }) {
  const partes = splitByDest(lines, catalogMap);
  const header = { label, folio, mesero, time };
  if (extra) header.extra = extra;
  return order
    .filter((dest) => partes[dest].length > 0)
    .map((dest) => ({
      dest,
      header: { ...header },
      items: partes[dest].map((l) => ({ qty: l.qty, name: catalogMap.get(l.pid).name, notes: [...l.notes] }))
    }));
}
