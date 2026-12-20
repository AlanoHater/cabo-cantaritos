// MENÚ DE PRUEBA, congelado (2026-12-19): copia del menú anterior para las pruebas del dominio.
// Las pruebas no deben romperse cuando el restaurante cambie precios o platillos: el menú real
// vive en domain/menu-*.js. No editar salvo para una prueba.
// Menú de licores / cantaritos (copiado de comandas/menu-cantaritos.js como módulo ESM).
// Transcrito a mano de una foto del menú de pared (baja resolución).
// ⚠ VERIFICAR CONTRA LA LISTA OFICIAL antes de usar en producción:
//   - Los renglones marcados con `check: true` se leían con dificultad.
//   - Al final de la columna TEQUILA hay ~6 renglones tapados/ilegibles en la foto
//     (desde "Milagro…"): NO se incluyeron.
// Columnas del menú: CH (chico), MED (mediano), GDE (grande), SHOT. null = no se ofrece.
export const BAR_MENU = (function () {
  const T = (name, ch, med, gde, shot, extra = {}) => ({ name, ch, med, gde, shot, ...extra });
  return {
    sizes: [
      { key: 'ch', label: 'CH', long: 'Chico' },
      { key: 'med', label: 'MED', long: 'Mediano' },
      { key: 'gde', label: 'GDE', long: 'Grande' },
      { key: 'shot', label: 'SHOT', long: 'Shot' }
    ],
    groups: [
      { key: 'tequila', name: 'Tequila', items: [
        T('José Cuervo Especial', 115, 265, 1100, 55),
        T('José Cuervo Trad. Reposado', 125, 290, 1290, 70),
        T('José Cuervo Trad. Plata', 125, 290, 1290, 70),
        T('José Cuervo Trad. Cristalino', 175, 440, 1710, 110),
        T('Azul Centenario', 120, 280, 1220, 65),
        T('Gran Centenario Plata', 125, 290, 1290, 70),
        T('Gran Centenario Reposado', 125, 290, 1290, 70),
        T('Gran Centenario Añejo', 180, 460, 1710, 110),
        T('Gran Centenario 40', 165, 410, 1520, 90, { check: true }),
        T('Maestro Tequil. Blanco', 160, 395, 1520, 90),
        T('Maestro Tequil. Reposado', 175, 440, 1710, 115),
        T('Maestro Tequil. Añejo', 205, 520, 2190, 140),
        T('Maestro Dobel Diamante', 195, 495, 1980, 135),
        T('Maestro Dobel 50', null, null, null, 350),
        T('1800 Blanco', 155, 375, 1420, 85),
        T('1800 Reposado', 165, 410, 1490, 100),
        T('1800 Añejo', 190, 480, 1790, 120),
        T('1800 Añejo Cristalino', 205, 515, 1970, 140),
        T('Reserva Familia Platino', 205, 515, 2090, 135),
        T('Reserva Familia Reposado', 285, 785, 3150, 180),
        T('Reserva Familia Extra Añejo', null, null, null, 295),
        T('Patrón Silver', 205, 515, 2090, 140),
        T('Patrón Reposado', 215, 555, 2270, 150),
        T('Casa Dragones Blanco', 325, 835, 3480, 195),
        T('Don Julio Blanco', 170, 425, 1640, 105),
        T('Don Julio Reposado', 185, 470, 1790, 120),
        T('Don Julio Añejo', 215, 555, 2270, 145),
        T('Don Julio 70', 210, 535, 2190, 140),
        T('Don Julio 1942', 415, 1165, 4650, 275),
        T('7 Leguas Blanco', 160, 395, 1690, 90, { check: true }),
        T('7 Leguas Reposado', 170, 425, 1840, 110, { check: true }),
        T('7 Leguas Añejo', 195, 495, 1980, 135, { check: true }),
        T('Hornitos Plata', 130, 295, 1170, 70),
        T('Hornitos Reposado', 135, 305, 1390, 75, { check: true })
      ] },
      { key: 'mezcal', name: 'Mezcal', items: [
        T('400 Conejos', 165, 410, 1640, 105),
        T('400 Conejos Reposado', 180, 460, 1890, 120),
        T('400 Conejos Tobalá', 205, 515, 1990, 125),
        T('Creyente Joven', 205, 515, 1990, 125),
        T('Montelobos Espadín', 205, 515, 1990, 125),
        T('Montelobos Pechuga', null, null, null, 250),
        T('Los Danzantes Joven', 255, 675, 2760, 160),
        T('Los Danzantes Reposado', 335, 895, 3660, 210),
        T('Alipús San Andrés', 215, 555, 2270, 140),
        T('Alipús San Juan', 210, 535, 2180, 135),
        T('Alipús San Miguel', 255, 675, 2790, 175)
      ] },
      { key: 'ron', name: 'Ron', items: [
        T('Matusalem Platino', 125, 290, 1190, 65),
        T('Matusalem Clásico', null, null, null, 70, { check: true }),
        T('Kraken Black', null, null, null, 65, { check: true }),
        T('Kraken Ghost', 125, 290, 1190, 60, { check: true }),
        T('Capitán Morgan', null, null, null, 60, { check: true }),
        T('Bacardí Blanco', 125, 290, 1190, 60, { check: true })
      ] },
      { key: 'vodka', name: 'Vodka y Gin', items: [
        T('Gotland', 120, 275, 1190, 55),
        T('Stolichnaya', 135, 315, 1390, 75),
        T("Tito's", 185, 470, 2190, 120),
        T('Grey Goose', 195, 495, 2290, 125),
        T('Smirnoff Tamarindo', 125, 290, 1150, 55),
        T('Boodles', 165, 405, null, 90, { check: true }),
        T('Bombay Sapphire', 185, 470, null, 110, { check: true }),
        T("Hendrick's", 210, 535, null, 135, { check: true })
      ] },
      { key: 'whisky', name: 'Whisky', items: [
        T('Johnnie Walker Red Label', null, null, null, 75),
        T('Johnnie Walker Black Label', null, null, null, 145),
        T('Macallan 12', null, null, null, 210),
        T('Glenfiddich 12', null, null, null, 140),
        T('Bushmills Black Bush', null, null, null, 110),
        T("Jack Daniel's", null, null, null, 90),
        T("Jack Daniel's Honey", null, null, null, 90),
        T("Maker's Mark", null, null, null, 110)
      ] }
    ]
  };
})();
