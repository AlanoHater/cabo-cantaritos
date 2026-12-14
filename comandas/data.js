// Datos de ejemplo del prototipo. En Electron esto vendrá de un archivo/BD local.
// Cada producto lleva `dest`: a qué impresora va ('cocina' | 'barra').
// El destino es por PRODUCTO (como en el Catálogo 1g), no por categoría.
window.DATA = (function () {
  const CATS = ['Cantaritos', 'Entradas', 'Platos fuertes', 'Bebidas', 'Cócteles', 'Postres'];

  const raw = {
    'Entradas': [['Guacamole', 120], ['Queso fundido', 135], ['Sopa de tortilla', 95], ['Ceviche', 165], ['Tostadas de tinga', 90], ['Nachos', 140], ['Esquites', 70], ['Flautas', 110]],
    'Platos fuertes': [['Arrachera', 285], ['Enchiladas verdes', 165], ['Mole poblano', 195], ['Pescado a la talla', 260], ['Tacos al pastor (5)', 140], ['Pollo a la parrilla', 180], ['Chile relleno', 170], ['Hamburguesa', 175], ['Cochinita pibil', 160]],
    'Bebidas': [['Agua de horchata', 45], ['Agua de jamaica', 45], ['Refresco', 40], ['Agua mineral', 40], ['Café americano', 38], ['Limonada', 50], ['Cerveza', 60]],
    'Cócteles': [['Margarita', 125], ['Paloma', 115], ['Mojito', 120], ['Michelada', 85], ['Piña colada', 130], ['Carajillo', 140]],
    'Postres': [['Flan', 75], ['Pastel de chocolate', 90], ['Churros', 80], ['Arroz con leche', 65], ['Helado', 60]]
  };

  // Excepciones deliberadas para mostrar que el destino es por producto:
  // las aguas frescas se sirven desde cocina aunque estén en "Bebidas".
  const DEST_OVERRIDE = { 'Agua de horchata': 'cocina', 'Agua de jamaica': 'cocina' };
  const BAR_CATS = ['Bebidas', 'Cócteles'];

  const PRODUCTS = [];
  CATS.filter((c) => raw[c]).forEach((cat, ci) => raw[cat].forEach(([name, price], i) => {
    PRODUCTS.push({
      id: 'P-' + String(ci * 10 + i + 1).padStart(3, '0'),
      name, price, cat,
      dest: DEST_OVERRIDE[name] || (BAR_CATS.includes(cat) ? 'barra' : 'cocina'),
      available: name !== 'Pescado a la talla'
    });
  }));

  // Cantaritos: cada celda (marca × tamaño) del menú de pared es un producto con
  // su propio precio (como el PLU por tamaño de los POS de bar). Van a BARRA.
  // Nombre con el tamaño primero: es lo que define el jarro que toma el barman.
  const BAR = window.BAR_MENU;
  BAR.groups.forEach((g) => g.items.forEach((it, i) => BAR.sizes.forEach((sz) => {
    if (it[sz.key] == null) return;
    PRODUCTS.push({
      id: 'C-' + g.key + '-' + i + '-' + sz.key,
      name: (sz.key === 'shot' ? 'Shot' : 'Cantarito ' + sz.label) + ' · ' + it.name,
      price: it[sz.key], cat: 'Cantaritos', dest: 'barra', available: true,
      matrix: true, group: g.key, row: i, size: sz.key
    });
  })));
  // Favoritos fijos (los define el dueño; NO se reordenan solos). Provisionales.
  const FAVS = ['C-tequila-0-ch', 'C-tequila-0-med', 'C-tequila-0-gde', 'C-tequila-27-med'];

  // Notas rápidas por categoría: solo las que tienen sentido para ese tipo de producto.
  // (Listas provisionales: las define el restaurante.)
  const NOTES_BY_CAT = {
    'Cantaritos': ['sin sal', 'sin chile', 'poco hielo'],
    'Entradas': ['sin cebolla', 'sin cilantro', 'sin chile', 'aparte'],
    'Platos fuertes': ['término rojo', 'término medio', 'tres cuartos', 'bien cocido', 'sin cebolla'],
    'Bebidas': ['sin hielo', 'sin azúcar', 'poco hielo'],
    'Cócteles': ['sin hielo', 'sin sal', 'sin azúcar', 'doble'],
    'Postres': ['para compartir', 'sin crema', 'aparte']
  };
  const MESEROS = ['Carlos', 'Ana', 'Luis', 'María'];
  const MESAS = Array.from({ length: 16 }, (_, i) => i + 1);

  const DAY_ROWS = [
    ['#0047', '14:32', 'Mesa 12', 'Carlos', 1215, 'abierta'],
    ['#0046', '14:20', 'Para llevar · Sra. López', 'Ana', 245, 'pagada'],
    ['#0045', '14:05', 'Mesa 3', 'Luis', 860, 'abierta'],
    ['#0044', '13:51', 'Mesa 7', 'Carlos', 1420, 'pagada'],
    ['#0043', '13:40', 'Mesa 1', 'Ana', 390, 'cancelada'],
    ['#0042', '13:28', 'Mesa 9', 'Luis', 2015, 'pagada'],
    ['#0041', '13:10', 'Para llevar · Jorge', 'Carlos', 180, 'pagada'],
    ['#0040', '12:55', 'Mesa 4', 'Ana', 735, 'pagada']
  ].map(([folio, hora, mesa, mesero, total, estado]) => ({ folio, hora, mesa, mesero, total, estado }));

  const HOURS = [[12, 620], [13, 2150], [14, 3480], [15, 2890], [16, 1240], [17, 780], [18, 1100], [19, 1960], [20, 2340], [21, 1420], [22, 440], [23, 0]];

  const PROD_SALES = [['Arrachera', 18, 5130], ['Margarita', 31, 3875], ['Tacos al pastor (5)', 22, 3080], ['Enchiladas verdes', 12, 1980], ['Guacamole', 14, 1680], ['Cerveza', 26, 1560], ['Mole poblano', 7, 1365], ['Agua de horchata', 24, 1080]];

  return { CATS, PRODUCTS, BAR, FAVS, NOTES_BY_CAT, MESEROS, MESAS, DAY_ROWS, HOURS, PROD_SALES, RESTAURANT: 'Cabo Cantaritos' };
})();
