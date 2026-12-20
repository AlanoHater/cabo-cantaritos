// Catálogo: une cocina y cantaritos en una lista de Product con IDs estables.
import { toCents } from './money.js';

export function slug(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// El ID viene escrito en los datos (menu-cocina.js), nunca de la posición.
function productosCocina(k) {
  return k.items.map((it) => ({
    id: it.id, name: it.name, priceCents: toCents(it.price), cat: it.cat,
    dest: it.dest || (k.barCats.includes(it.cat) ? 'barra' : 'cocina'),
    available: it.available !== false
  }));
}

// Un producto por celda (marca × tamaño). El ID usa el slug de la marca, no su fila:
// insertar una marca nueva no cambia la identidad de lo ya vendido.
function productosBarra(bar) {
  const out = [];
  bar.groups.forEach((g) => g.items.forEach((it) => bar.sizes.forEach((sz) => {
    if (it[sz.key] == null) return;
    out.push({
      id: `C-${g.key}-${slug(it.name)}-${sz.key}`,
      name: (sz.key === 'shot' ? 'Shot' : sz.key === 'botella' ? 'Botella' : 'Cantarito ' + sz.label) + ' · ' + it.name,
      priceCents: toCents(it[sz.key]), cat: 'Cantaritos', dest: 'barra', available: true,
      group: g.key, brand: it.name, size: sz.key
    });
  })));
  return out;
}

export function buildCatalog({ kitchen, bar }) {
  const cat = [...productosBarra(bar), ...productosCocina(kitchen)];
  const vistos = new Set();
  for (const p of cat) {
    if (vistos.has(p.id)) throw new Error(`ID duplicado en el catálogo: ${p.id}`);
    vistos.add(p.id);
  }
  return cat;
}

export function byId(catalog) {
  return new Map(catalog.map((p) => [p.id, p]));
}
