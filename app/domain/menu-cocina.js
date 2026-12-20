// Comida, cerveza, "otros" y promociones de Cabo Cantaritos (menú impreso, 2026-12-19). Precios en pesos.
// Cada producto lleva su ID FIJO escrito aquí. Nunca se recalcula por posición: quitar,
// insertar o reordenar productos no cambia la identidad de lo ya vendido.
// Un producto nuevo recibe el siguiente ID libre; un ID retirado no se reutiliza.
// Conservan su ID los que son el mismo producto que en el menú anterior (P-001 Guacamole, P-006
// Nachos [ahora "naturales", con variantes aparte], P-023 Refrescos, P-036 Carajillo); el resto del
// menú viejo se retiró. P-026 (Limonada) se retiró: "Limonada / Naranjada" es otro producto (P-086).
// Siguiente ID libre: P-087.
// ⚠ Sin precio en el menú (solo "desde"), por eso NO están: Litros (AMF, Long Island, Palomas,
//   Margaritas, Cubas; desde $160) y Micheladas de litro (desde $135). Pedir precios al dueño.
// `dest` explícito solo donde difiere del destino por categoría (barCats → barra, resto → cocina).
export const KITCHEN = {
  barCats: ['Cerveza', 'Otros', 'Promos'],
  items: [
    // Comida / snacks
    { id: 'P-046', cat: 'Comida', name: 'Quesadillas', price: 160 },
    { id: 'P-047', cat: 'Comida', name: 'Quesadillas de pollo', price: 200 },
    { id: 'P-048', cat: 'Comida', name: 'Quesadillas de carne', price: 200 },
    { id: 'P-049', cat: 'Comida', name: 'Burrito bites de carne asada', price: 195 },
    { id: 'P-006', cat: 'Comida', name: 'Nachos naturales', price: 160 },
    { id: 'P-050', cat: 'Comida', name: 'Nachos de pollo', price: 200 },
    { id: 'P-051', cat: 'Comida', name: 'Nachos de carne', price: 200 },
    { id: 'P-052', cat: 'Comida', name: 'Cecina (beef jerky)', price: 245 },
    { id: 'P-053', cat: 'Comida', name: 'Salchichas', price: 70 },
    { id: 'P-054', cat: 'Comida', name: 'Papas', price: 75 },
    { id: 'P-055', cat: 'Comida', name: 'Coctel salchipapas', price: 145 },
    { id: 'P-056', cat: 'Comida', name: 'Coctel salchipapas con cecina', price: 340 },
    { id: 'P-057', cat: 'Comida', name: 'Totopos con salsa', price: 100 },
    { id: 'P-001', cat: 'Comida', name: 'Guacamole con totopos', price: 120 },
    // Cerveza
    { id: 'P-058', cat: 'Cerveza', name: 'Corona', price: 50 },
    { id: 'P-059', cat: 'Cerveza', name: 'Pacífico', price: 50 },
    { id: 'P-060', cat: 'Cerveza', name: 'Pacífico Light', price: 50 },
    { id: 'P-061', cat: 'Cerveza', name: 'Pacífico Suave', price: 55 },
    { id: 'P-062', cat: 'Cerveza', name: 'Victoria', price: 55 },
    { id: 'P-063', cat: 'Cerveza', name: 'Modelo Especial', price: 60 },
    { id: 'P-064', cat: 'Cerveza', name: 'Negra Modelo', price: 60 },
    { id: 'P-065', cat: 'Cerveza', name: 'Michelob Ultra', price: 55 },
    // Otros (como en el menú: sin alcohol, vasos preparados y carajillo)
    { id: 'P-066', cat: 'Otros', name: 'Cantarito sin alcohol', price: 95 },
    { id: 'P-067', cat: 'Otros', name: 'Agua', price: 35 },
    { id: 'P-023', cat: 'Otros', name: 'Refrescos', price: 45 },
    { id: 'P-068', cat: 'Otros', name: 'Boost', price: 60 },
    { id: 'P-069', cat: 'Otros', name: 'Volt', price: 60 },
    { id: 'P-070', cat: 'Otros', name: 'Red Bull', price: 90 },
    { id: 'P-071', cat: 'Otros', name: 'Vaso michelado', price: 15 },
    { id: 'P-072', cat: 'Otros', name: 'Vaso cubano', price: 20 },
    { id: 'P-073', cat: 'Otros', name: 'Vaso michelado con clamato', price: 35 },
    { id: 'P-086', cat: 'Otros', name: 'Limonada / Naranjada', price: 55 },
    { id: 'P-074', cat: 'Otros', name: 'Clamato preparado sin alcohol', price: 65 },
    { id: 'P-036', cat: 'Otros', name: 'Carajillo', price: 135 },
    // Promos de shots: cada paquete es un producto con su precio cerrado.
    { id: 'P-075', cat: 'Promos', name: 'Azulitos ×4', price: 120 },
    { id: 'P-076', cat: 'Promos', name: 'Azulitos ×8', price: 200 },
    { id: 'P-077', cat: 'Promos', name: 'Azulitos con Boost ×8', price: 240 },
    { id: 'P-078', cat: 'Promos', name: 'Naranjitos ×4', price: 160 },
    { id: 'P-079', cat: 'Promos', name: 'Naranjitos ×8', price: 300 },
    { id: 'P-080', cat: 'Promos', name: 'Jagerbombs ×3', price: 265 },
    { id: 'P-081', cat: 'Promos', name: 'Jagerbombs ×6', price: 495 },
    { id: 'P-082', cat: 'Promos', name: 'Touchdowns ×3', price: 240 },
    { id: 'P-083', cat: 'Promos', name: 'Touchdowns ×6', price: 450 },
    { id: 'P-084', cat: 'Promos', name: 'Cola de diablo', price: 110 },
    { id: 'P-085', cat: 'Promos', name: 'Cola de diablo ×2', price: 170 }
  ]
};
