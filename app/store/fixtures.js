// Eventos válidos sin pasar por decide, para probar el almacén sin depender del catálogo.
// sendEvents(n, version) = los dos eventos de un envío nuevo con folio n (versiones version+1 y +2).
export function sendEvents(n, version, at = '2026-12-14T19:00:00-06:00') {
  const commandId = `c${n}`;
  const folio = String(n).padStart(4, '0');
  return [
    { id: `${commandId}:0`, commandId, version: version + 1, at, type: 'AccountOpened', folio, label: `Mesa ${n % 16 + 1}`, mesero: 'Carlos' },
    { id: `${commandId}:1`, commandId, version: version + 2, at, type: 'ItemsSent', folio,
      lines: [{ draftLineId: 1, pid: 'P-011', qty: 1, notes: [], name: 'Arrachera', priceCents: 28500 }] }
  ];
}
