// MENÚ DE PRUEBA, congelado (2026-12-19): copia del menú anterior para las pruebas del dominio.
// Las pruebas no deben romperse cuando el restaurante cambie precios o platillos: el menú real
// vive en domain/menu-*.js. No editar salvo para una prueba.
// Productos de cocina y bebidas (copiados de comandas/data.js). Precios en pesos.
// Cada producto lleva su ID FIJO escrito aquí. Nunca se recalcula por posición: quitar,
// insertar o reordenar platillos no cambia la identidad de lo ya vendido.
// Un producto nuevo recibe el siguiente ID libre; un ID retirado no se reutiliza.
// `dest` explícito solo donde difiere del destino por categoría (barCats → barra, resto → cocina).
export const KITCHEN = {
  barCats: ['Bebidas', 'Cócteles'],
  items: [
    { id: 'P-001', cat: 'Entradas', name: 'Guacamole', price: 120 },
    { id: 'P-002', cat: 'Entradas', name: 'Queso fundido', price: 135 },
    { id: 'P-003', cat: 'Entradas', name: 'Sopa de tortilla', price: 95 },
    { id: 'P-004', cat: 'Entradas', name: 'Ceviche', price: 165 },
    { id: 'P-005', cat: 'Entradas', name: 'Tostadas de tinga', price: 90 },
    { id: 'P-006', cat: 'Entradas', name: 'Nachos', price: 140 },
    { id: 'P-007', cat: 'Entradas', name: 'Esquites', price: 70 },
    { id: 'P-008', cat: 'Entradas', name: 'Flautas', price: 110 },
    { id: 'P-011', cat: 'Platos fuertes', name: 'Arrachera', price: 285 },
    { id: 'P-012', cat: 'Platos fuertes', name: 'Enchiladas verdes', price: 165 },
    { id: 'P-013', cat: 'Platos fuertes', name: 'Mole poblano', price: 195 },
    { id: 'P-014', cat: 'Platos fuertes', name: 'Pescado a la talla', price: 260, available: false },
    { id: 'P-015', cat: 'Platos fuertes', name: 'Tacos al pastor (5)', price: 140 },
    { id: 'P-016', cat: 'Platos fuertes', name: 'Pollo a la parrilla', price: 180 },
    { id: 'P-017', cat: 'Platos fuertes', name: 'Chile relleno', price: 170 },
    { id: 'P-018', cat: 'Platos fuertes', name: 'Hamburguesa', price: 175 },
    { id: 'P-019', cat: 'Platos fuertes', name: 'Cochinita pibil', price: 160 },
    // Las aguas frescas se sirven desde cocina aunque estén en "Bebidas".
    { id: 'P-021', cat: 'Bebidas', name: 'Agua de horchata', price: 45, dest: 'cocina' },
    { id: 'P-022', cat: 'Bebidas', name: 'Agua de jamaica', price: 45, dest: 'cocina' },
    { id: 'P-023', cat: 'Bebidas', name: 'Refresco', price: 40 },
    { id: 'P-024', cat: 'Bebidas', name: 'Agua mineral', price: 40 },
    { id: 'P-025', cat: 'Bebidas', name: 'Café americano', price: 38 },
    { id: 'P-026', cat: 'Bebidas', name: 'Limonada', price: 50 },
    { id: 'P-027', cat: 'Bebidas', name: 'Cerveza', price: 60 },
    { id: 'P-031', cat: 'Cócteles', name: 'Margarita', price: 125 },
    { id: 'P-032', cat: 'Cócteles', name: 'Paloma', price: 115 },
    { id: 'P-033', cat: 'Cócteles', name: 'Mojito', price: 120 },
    { id: 'P-034', cat: 'Cócteles', name: 'Michelada', price: 85 },
    { id: 'P-035', cat: 'Cócteles', name: 'Piña colada', price: 130 },
    { id: 'P-036', cat: 'Cócteles', name: 'Carajillo', price: 140 },
    { id: 'P-041', cat: 'Postres', name: 'Flan', price: 75 },
    { id: 'P-042', cat: 'Postres', name: 'Pastel de chocolate', price: 90 },
    { id: 'P-043', cat: 'Postres', name: 'Churros', price: 80 },
    { id: 'P-044', cat: 'Postres', name: 'Arroz con leche', price: 65 },
    { id: 'P-045', cat: 'Postres', name: 'Helado', price: 60 }
  ]
};
