// Centro de cada mesa en el plano. Las letras indican dónde se sitúan las sillas.
const positions = [
  [171, 121, 'lr'], [171, 235, 'lrb'], [119, 353, 'lbbb'],
  [601, 109, 'lrtb'], [601, 230, 'lrtb'], [601, 351, 'lrtb'],
  [88, 478, 'lb'], [228, 478, 'rb'], [239, 590, 'lr'], [518, 590, 'lr'],
  [870, 174, 'trrrb', 'bar'], [763, 282, 'lll', 'bar'],
  [758, 388, 'lt', 'box'], [871, 388, 'rt', 'box'], [1110, 259, 'llllll', 'long']
];

export const defaultLayout = positions.map(([x,y,sides,shape = 'round'],i) =>
  ({ id: i + 1, name: 'Mesa ' + (i + 1), x, y, sides, shape }));

// Las cuentas antiguas usan "Mesa N" como clave interna. El nombre visible puede variar.
export function tableId(label) {
  const match = /^Mesa (\d+)$/.exec(label);
  return match ? Number(match[1]) : null;
}
export function tableName(layout, id) {
  return layout.find(t => t.id === id)?.name ?? 'Mesa ' + id;
}
export function displayAccount(a, layout) {
  const id = tableId(a.label);
  if (!id) return a;
  return { ...a, tableId: id, label: a.estado === 'abierta' ? tableName(layout, id) : a.paidLabel || a.label };
}

const heights = { round: 87, bar: 114, box: 60, long: 332 };
export function boundedPosition(table, x, y) {
  const margin = Math.ceil(heights[table.shape] / 2) + 12;
  return {
    x: Math.max(57, Math.min(1141, Math.round(x))),
    y: Math.max(margin, Math.min(648 - margin, Math.round(y)))
  };
}
export function overlaps(table, tables) {
  return tables.some(other => other.id !== table.id && Math.abs(other.x - table.x) < 91 &&
    Math.abs(other.y - table.y) < (heights[table.shape] + heights[other.shape]) / 2 + 4);
}
export function newTable(tables, id) {
  while (tables.some(t => t.name.trim().toLowerCase() === 'mesa ' + id)) id++;
  const table = { id, name: 'Mesa ' + id, shape: 'round', sides: 'lr' };
  for (const x of [380, ...Array.from({ length: 54 }, (_,i) => 60 + i * 20)]) {
    for (let y = 100; y <= 590; y += 20) {
      const candidate = { ...table, x, y };
      if (!overlaps(candidate, tables)) return candidate;
    }
  }
  return null;
}
export function layoutError(tables) {
  if (!Array.isArray(tables) || !tables.length) return 'Conserva al menos una mesa.';
  const names = new Set(), ids = new Set();
  for (const t of tables) {
    if (!Number.isSafeInteger(t.id) || t.id < 1 || ids.has(t.id) || !Object.hasOwn(heights,t.shape) ||
        !/^[lrtb]{1,8}$/.test(t.sides) || typeof t.name !== 'string') return 'Mesa inválida.';
    const name = t.name.trim().normalize().toLowerCase();
    if (!name || name.length > 24) return 'Usa nombres de 1 a 24 caracteres.';
    if (names.has(name)) return 'Usa un nombre diferente para cada mesa.';
    names.add(name);
    ids.add(t.id);
    const pos = boundedPosition(t,t.x,t.y);
    if (pos.x !== t.x || pos.y !== t.y) return 'Hay una mesa fuera del plano.';
    if (overlaps(t,tables)) return 'Separa las mesas que se superponen.';
  }
  return null;
}
