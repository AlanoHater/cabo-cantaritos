// Productos de cocina y bebidas (copiados de comandas/data.js). Precios en pesos.
// Los IDs P-0xx salen de la posición de la categoría y del producto, como en el prototipo:
// agregar productos al FINAL de una categoría no cambia los IDs existentes.
export const KITCHEN = {
  cats: ['Cantaritos', 'Entradas', 'Platos fuertes', 'Bebidas', 'Cócteles', 'Postres'],
  raw: {
    'Entradas': [['Guacamole', 120], ['Queso fundido', 135], ['Sopa de tortilla', 95], ['Ceviche', 165], ['Tostadas de tinga', 90], ['Nachos', 140], ['Esquites', 70], ['Flautas', 110]],
    'Platos fuertes': [['Arrachera', 285], ['Enchiladas verdes', 165], ['Mole poblano', 195], ['Pescado a la talla', 260], ['Tacos al pastor (5)', 140], ['Pollo a la parrilla', 180], ['Chile relleno', 170], ['Hamburguesa', 175], ['Cochinita pibil', 160]],
    'Bebidas': [['Agua de horchata', 45], ['Agua de jamaica', 45], ['Refresco', 40], ['Agua mineral', 40], ['Café americano', 38], ['Limonada', 50], ['Cerveza', 60]],
    'Cócteles': [['Margarita', 125], ['Paloma', 115], ['Mojito', 120], ['Michelada', 85], ['Piña colada', 130], ['Carajillo', 140]],
    'Postres': [['Flan', 75], ['Pastel de chocolate', 90], ['Churros', 80], ['Arroz con leche', 65], ['Helado', 60]]
  },
  // Las aguas frescas se sirven desde cocina aunque estén en "Bebidas".
  destOverride: { 'Agua de horchata': 'cocina', 'Agua de jamaica': 'cocina' },
  barCats: ['Bebidas', 'Cócteles'],
  unavailable: ['Pescado a la talla']
};
