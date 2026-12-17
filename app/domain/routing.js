// Ruteo: qué va en el ticket de cocina y qué en el de barra (misma TM-T20II, dos tickets con corte).

// splitByDest(lines, catalogMap) -> { cocina: Line[], barra: Line[] }
// Decisión de Alan (2026-12-17): un solo destino. Cocina y barra comparten la misma
// TM-T20II, así que todo sale en un solo ticket de cocina. Se conserva la clave
// `barra` (vacía) para que buildTickets y la hoja no cambien si algún día se separa.
export function splitByDest(lines, catalogMap) { // eslint-disable-line no-unused-vars
  return { cocina: [...lines], barra: [] };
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
