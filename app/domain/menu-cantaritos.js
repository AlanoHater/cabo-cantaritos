// Menú de licores / cantaritos de Cabo Cantaritos.
// Transcrito de las fotos del menú impreso (2026-12-19) por tres lecturas independientes que
// coincidieron en todos los precios; los desacuerdos se revisaron a mano.
// Revisado a mano (2026-12-19) donde la foto se leía mal:
//   - Herradura Plata/Rep/Ultra: renglones inclinados al pie. Se asignan contando en orden desde
//     arriba (nombre n ↔ fila de precios n; en José Cuervo Especial van alineados).
//   - Reserva Familia Añejo Cristalino, shot $310: la marca es un rayón sobre el "$"; las cifras se leen.
//   - Bushmills 10, shot $150: el último dígito está velado. Se lee "$15_"; todos los precios terminan
//     en 0 o 5 y el shot de los demás whiskies es ~6.5 % de la botella ($2,290 → $150).
// Cotejado (2026-12-19) con fotos completas de Tequila y de Mezcal / Ron-Vodka-Gin / Sabores: tres
//   lecturas independientes coinciden en todo. Antiguo Herradura cierra Tequila (48 renglones).
// Columnas: CH, MED, GDE (cantarito), SHOT, y BOTELLA solo en whisky. null = no se ofrece.
// Los nombres se abrevian solo para caber en el botón ("Trad.", "Reserva Familia", sin "Tequila").
export const BAR_MENU = (function () {
  const T = (name, ch, med, gde, shot, extra = {}) => ({ name, ch, med, gde, shot, ...extra });
  return {
    sizes: [
      { key: 'ch', label: 'CH', long: 'Chico' },
      { key: 'med', label: 'MED', long: 'Mediano' },
      { key: 'gde', label: 'GDE', long: 'Grande' },
      { key: 'shot', label: 'SHOT', long: 'Shot' },
      { key: 'botella', label: 'BOTELLA', long: 'Botella' }
    ],
    groups: [
      { key: 'tequila', name: 'Tequila', items: [
        T('José Cuervo Especial', 135, 325, 1390, 80),
        T('José Cuervo Trad. Reposado', 155, 375, 1690, 100),
        T('José Cuervo Trad. Plata', 155, 375, 1690, 100),
        T('José Cuervo Trad. Cristalino', 185, 465, 1890, 125),
        T('Azul Centenario', 145, 360, 1450, 90),
        T('Gran Centenario Plata', 145, 360, 1450, 90),
        T('Gran Centenario Reposado', 145, 360, 1450, 90),
        T('Gran Centenario Añejo', 205, 515, 1990, 140),
        T('Gran Centenario Añejo Cristalino', 380, 950, 4590, 280),
        T('Gran Centenario Leyenda', 540, 1350, 6440, 390),
        T('Maestro Dobel Blanco', 190, 480, 1990, 140),
        T('Maestro Dobel Reposado', 195, 495, 2040, 145),
        T('Maestro Dobel Añejo', 260, 665, 2590, 190),
        T('Maestro Dobel Diamante', 225, 590, 2190, 165),
        T('Maestro Dobel Humito', 190, 480, 1990, 140),
        T('Maestro Dobel Pavito', 285, 785, 2820, 190),
        T('Maestro Dobel 50', 540, 1350, 6440, 395),
        T('Maestro Atelier', 860, 2150, 9290, 660),
        T('1800 Blanco', 180, 460, 1740, 130),
        T('1800 Reposado', 190, 480, 1840, 140),
        T('1800 Añejo', 220, 570, 2090, 160),
        T('1800 Añejo Cristalino', 260, 665, 2450, 190),
        T('1800 Milenio', 590, 1475, 6990, 430),
        T('Reserva Familia Platino', 285, 755, 2720, 185),
        T('Reserva Familia Reposado', 305, 810, 3150, 200),
        T('Reserva Familia Extra Añejo', 590, 1475, 6990, 430),
        T('Reserva Familia Añejo Cristalino', 420, 1050, 4990, 310),
        T('Patrón Silver', 220, 570, 2270, 160),
        T('Patrón Reposado', 240, 605, 2420, 170),
        T('Clase Azul Blanco', 560, 1400, 6990, 400),
        T('Clase Azul Reposado', 680, 1700, 7690, 480),
        T('Casa Dragones Blanco', 400, 990, 4690, 295),
        T('Don Julio Blanco', 210, 540, 1990, 145),
        T('Don Julio Reposado', 220, 570, 2290, 155),
        T('Don Julio Añejo', 295, 795, 2990, 195),
        T('Don Julio 70', 295, 795, 2990, 195),
        T('Don Julio 1942', 670, 1675, 7240, 470),
        T('Casamigos Blanco', 220, 570, 2290, 155),
        T('Casamigos Reposado', 240, 605, 2420, 170),
        T('Casamigos Añejo', 305, 815, 3090, 205),
        T('7 Leguas Blanco', 210, 540, 2290, 150),
        T('7 Leguas Reposado', 240, 605, 2420, 170),
        T('Hornitos Plata', 150, 365, 1590, 95),
        T('Hornitos Reposado', 155, 385, 1690, 100),
        T('Herradura Plata', 205, 515, 2290, 140),
        T('Herradura Reposado', 215, 555, 2490, 145),
        T('Herradura Ultra', 285, 785, 2920, 190),
        T('Antiguo Herradura', 165, 420, 1790, 100)
      ] },
      { key: 'mezcal', name: 'Mezcal', items: [
        T('400 Conejos Joven', 185, 465, 1890, 130),
        T('400 Conejos Reposado', 195, 495, 2040, 135),
        T('400 Conejos Añejo', 260, 665, 2490, 180),
        T('400 Conejos Tobalá', 215, 555, 2190, 145),
        T('400 Conejos Cuishe', 215, 555, 2190, 145),
        T('Creyente Espadín', 215, 555, 2190, 145),
        T('Creyente Cristalino', 225, 590, 2290, 155),
        T('Creyente Tobalá', 315, 845, 3190, 210),
        T('Creyente Cuishe', 315, 845, 3190, 210),
        T('Montelobos Espadín', 215, 555, 2190, 145),
        T('Montelobos Pechuga', 460, 1150, 5590, 340),
        T('Los Danzantes Joven', 320, 865, 3290, 220),
        T('Los Danzantes Reposado', 380, 950, 4590, 280),
        T('Alipús San Andrés', 315, 845, 3190, 210),
        T('Alipús San Juan', 315, 845, 3190, 210),
        T('Alipús San Baltazar', 315, 845, 3190, 210),
        T('Alipús San Miguel', 400, 990, 4690, 295),
        T('Mitre Espadín Artesanal', 225, 590, 2390, 155)
      ] },
      { key: 'rvg', name: 'Ron Vodka Gin', items: [
        T('Ron Matusalem Platino', 140, 360, 1420, 85),
        T('Ron Matusalem Clásico', 150, 375, 1490, 95),
        T('Capitán Morgan', 135, 325, 1390, 80),
        T('Bacardí Blanco', 140, 360, 1420, 85),
        T('Zacapa Solera 23', 325, 865, 3290, 220),
        T('Absolut', 140, 360, 1420, 85),
        T('Stolichnaya', 140, 360, 1420, 85),
        T('Tito\'s', 205, 515, 2290, 135),
        T('Grey Goose', 235, 615, 2490, 160),
        T('Boodles', 175, 440, 1740, 105),
        T('Bombay Sapphire', 205, 515, 2290, 130),
        T('Hendrick\'s', 265, 680, 2740, 170)
      ] },
      { key: 'sabores', name: 'Sabores', items: [
        T('José Cuervo Especial Fresa Picosa', 140, 360, 1420, 80),
        T('Azul Baby Mango', 140, 360, 1420, 80),
        T('Gran Malo', 140, 360, 1420, 80),
        T('Smirnoff Tamarindo / Guava', 135, 325, 1350, 75),
        T('Absolut Sabores', 140, 360, 1420, 85),
        T('Bacardí Sabores', 135, 325, 1350, 80)
      ] },
      { key: 'whisky', name: 'Whisky', items: [
        T('Johnnie Walker Red Label', null, null, null, 90, { botella: 1390 }),
        T('Johnnie Walker Black Label', null, null, null, 195, { botella: 2990 }),
        T('Macallan 12', null, null, null, 290, { botella: 4490 }),
        T('Glenfiddich 12', null, null, null, 210, { botella: 3190 }),
        T('Bushmills Black Bush', null, null, null, 125, { botella: 1890 }),
        T('Bushmills 10', null, null, null, 150, { botella: 2290 }),
        T('Jack Daniel\'s', null, null, null, 110, { botella: 1690 }),
        T('Jack Daniel\'s Honey', null, null, null, 110, { botella: 1690 }),
        T('Jack Daniel\'s Apple', null, null, null, 110, { botella: 1690 }),
        T('Maker\'s Mark', null, null, null, 120, { botella: 1820 })
      ] }
    ]
  };
})();
