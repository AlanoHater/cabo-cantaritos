// Comanda en borrador (lo que el mesero arma antes de Enviar). Todas las funciones son
// inmutables: devuelven un objeto nuevo y nunca tocan el anterior. Así un Deshacer de la UI
// puede volver a un borrador previo sin que otra acción lo haya alterado por referencia.

// Grupos de notas que se excluyen entre sí (QA #11: un solo término de cocción).
export const EXCL_PLATOS = [['término rojo', 'término medio', 'tres cuartos', 'bien cocido']];

export function emptyDraft(mesero) {
  return { target: null, mesero, lines: [], nextId: 1 };
}

export function setTarget(d, target) {
  return { ...d, target };
}

// Suma a la línea del mismo producto SIN notas; si todas tienen notas, abre una línea nueva
// (la pieza nueva no hereda "sin cebolla" ni un término de otra).
export function addItem(d, pid, catalogMap) {
  const p = catalogMap.get(pid);
  if (!p) return { error: 'desconocido' };
  if (!p.available) return { error: 'agotado' };
  const i = d.lines.findIndex((l) => l.pid === pid && l.notes.length === 0);
  if (i >= 0) {
    const lines = d.lines.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
    return { ...d, lines };
  }
  return { ...d, lines: [...d.lines, { id: d.nextId, pid, qty: 1, notes: [] }], nextId: d.nextId + 1 };
}

// qty ≤ 0 elimina la línea.
export function changeQty(d, lineId, delta) {
  const lines = d.lines
    .map((l) => (l.id === lineId ? { ...l, qty: l.qty + delta } : l))
    .filter((l) => l.qty > 0);
  return { ...d, lines };
}

// Segundo toque quita la nota. Si la nota está en un grupo excluyente, quita las demás del grupo.
export function toggleNote(d, lineId, note, exclusive) {
  const grupo = exclusive.find((g) => g.includes(note)) || [];
  const lines = d.lines.map((l) => {
    if (l.id !== lineId) return l;
    if (l.notes.includes(note)) return { ...l, notes: l.notes.filter((n) => n !== note) };
    return { ...l, notes: [...l.notes.filter((n) => !grupo.includes(n)), note] };
  });
  return { ...d, lines };
}

export function draftTotal(d, catalogMap) {
  return d.lines.reduce((s, l) => s + catalogMap.get(l.pid).priceCents * l.qty, 0);
}
