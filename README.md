# Cabo Cantaritos · Sistema de comandas (prototipo de diseño)

> **Empezar rápido:** ver [QUICKSTART.md](QUICKSTART.md) (instalar, correr, probar).

Kiosco táctil para tomar comandas en un restaurante-bar cuya especialidad son los
**cantaritos**. Hoy es **solo diseño de alta fidelidad** (HTML/CSS/JS sin build).
Plan: convertirlo después en **Electron + JS**.

- Abrir: servir la carpeta `comandas/` (por ejemplo `npx serve comandas` o cualquier servidor
  estático) y entrar a `index.html`. Desde `file://` también funciona (scripts clásicos, no módulos).
- Escenario fijo **1366×768** que se escala con `fit()`.
- Estado en memoria: **todo se reinicia al recargar**.

> Última actualización: 2026-12-13. Este documento es la fuente de verdad de las decisiones.
> Antes de cambiar diseño o lógica, lee "Errores a no repetir" y "Bugs conocidos".

---

## 1. Origen y decisiones de alcance

- Partió de un wireframe de Claude Design ("Comandas Wireframe", opciones 1a–1g).
- **Elegido: 1a** (riel + columna de categorías + hoja de comanda) **+ ruteo de 1c**
  (tickets separados de cocina y barra), con el destino **por producto** (campo de 1g),
  más el campo "Cliente" de 1b para llevar.
- Rev. 1 (crema + terracota + mostaza) **rechazada por el dueño del proyecto: "está horrible"**,
  por genérica. Rev. 2: auditoría UX ("calma y foco"). Rev. 3: cantaritos + paleta sin deslumbrar.

## 2. Archivos

| Archivo | Qué hay |
|---|---|
| `comandas/index.html` | `#stage > #app, #overlay, #toast`. Carga `menu-cantaritos.js` → `data.js` → `app.js` |
| `comandas/menu-cantaritos.js` | `window.BAR_MENU`: menú de pared (grupos → marcas → precios CH/MED/GDE/SHOT; `null` = no existe) |
| `comandas/data.js` | `window.DATA`: categorías, productos de cocina, **genera un producto por celda** del menú de bar, favoritos, notas por categoría, mesas, meseros, datos de ejemplo |
| `comandas/app.js` | Estado global `S`, vistas que devuelven HTML, `render()`, acciones `A.*` por delegación `data-act`/`data-arg` |
| `comandas/styles.css` | Tokens de color (día y noche) y todos los estilos |

Arquitectura: `render()` reescribe todo `#app` y `#overlay` en cada acción. Los inputs (`data-in`)
actualizan el estado sin re-render. Conserva el scroll de `.lines`, `.grid`, `.table`, `.ctable`,
`.detail .items` y, aparte, de la matriz (`S.mxScroll`).

**Tarea pendiente del usuario (TODO(human))**: `splitByDest(lines)` en `app.js` →
`{cocina: [...], barra: [...]}` según `prod(l.pid).dest`. Hoy devuelve todo a cocina, así que
**la sección Barra y el ticket de barra no aparecen** y los cantaritos salen en el de cocina.

## 3. Dirección de diseño: "libreta de comandas"

Principio rector del dueño: **el mesero está trabajando; lo último que quiere son problemas.**
Simple, centrado en lo importante, mínimo de toques, sin saturarse.

### Principios UX (revisión 2, vigentes)
1. **Deshacer en vez de confirmar.** Solo "Cerrar corte" pide confirmación.
2. **Un solo rosa por vista**: la acción siguiente.
3. **Lo normal no lleva color**; el color marca la excepción y **siempre va con glifo y palabra**.
4. **La mesa es lo más visible** de la hoja.
5. **Nada peligroso se hereda**: tras enviar, la mesa se borra ("Elige mesa").
6. **Enviar imprime directo**; la vista previa existe solo para reimprimir y para la cuenta del cliente.
7. Riel ordenado por frecuencia: Comanda y Cuentas grandes arriba; Corte y Catálogo chicos abajo.
8. Notas rápidas **por categoría** (no "término medio" en una bebida).

### Roles de color (un significado por color)
| Color | Significa |
|---|---|
| Verde botella | Estructura; "seleccionado / ya está en la comanda" |
| Rosa mexicano `#d6006f` | SOLO la acción principal (`.btn.primary`). Excepción: el folio |
| Ámbar | Pendiente: cuenta abierta, mesa ocupada, sin enviar |
| Verde azulado | Hecho: pagada, enviada |
| Bermellón | Error: no se imprimió |
| Añil | Destino Barra (cocina es lo normal: sin color) |

Máximo 6 tonos semánticos (más ya no se distinguen de un vistazo). No agregar colores por licor ni por tamaño.

### Luz y temas (revisión 3)
- **Ninguna superficie grande es `#fff` ni `#000`.** Día: superficies L(OKLCH) 0.90–0.95
  (fondo `#e0ded5`, paneles `#edebe4`, controles `#f0eee9` = lo más claro permitido).
- Ojo: un blanco roto solo quita ~17 % de la luz. Lo que de verdad cansa en el bar de noche es la
  luminancia del panel contra el entorno oscuro, por eso existe el **tema noche** (base `#111814`,
  texto `#e4e1d9`, ≈120× menos luz).
- Mismos tokens en ambos temas: `html[data-theme="night"]` los redefine.
- Cambio **automático por horario (19:00–08:00)**, pero **nunca a media tarea** (espera pantalla
  libre y 60 s sin toques) + botón Noche/Día en el riel. El manual se respeta hasta la siguiente frontera.
- De noche, sin pesos ligeros en texto secundario.
- Estados con paleta tipo Okabe-Ito: 1 de cada 13–18 meseros hombres tiene daltonismo rojo-verde.
- Contraste objetivo: ≥4.5:1 texto normal, ≥3:1 texto grande y bordes de controles.
- Hardware primero: medir el brillo real del panel (objetivo aprox. 100–250 cd/m² de día, 20–60 de noche).

Evidencia (fuerza moderada salvo que se diga): Zhou 2021 (luminancia cómoda), Buchner/Piepenbrock
(polaridad positiva, fuerte), Dobres 2017 (noche), NN/g dark mode, WCAG 1.4.1/1.4.3/1.4.11 (fuerte),
Okabe-Ito/Wong, Healey (límite de colores), Sears & Shneiderman 1994 (split menus, fuerte),
Parhi 2006 (tamaño táctil). 60-30-10 es intuición, no ciencia.

Tipografía: **Bahnschrift** (viene con Windows), usando el eje de ancho (`font-stretch: 87.5%`).

### Cantaritos: matriz marca × tamaño
- Es la **primera categoría** y abre por defecto. Copia el **menú de pared**: filas = marcas por grupo
  (Tequila, Mezcal, Ron, Vodka y Gin, Whisky), columnas = CH · MED · GDE · SHOT.
- **Un toque en un precio = un artículo** (sin ventana de tamaño). Cada celda es su propio producto
  (`C-<grupo>-<fila>-<tamaño>`), así totales, cuentas y tickets funcionan sin casos especiales.
- Franja de **4 favoritos fijos** (nunca se reordenan solos). Índice de grupos que **salta, no filtra**.
- Celda pedida: fondo verde, ×N y franja en la fila. La matriz **no vuelve arriba** al agregar.
- **GDE** ($1,100–$4,650): columna separada de MED y aviso con Deshacer 8 s (en vez de confirmar).
- Celdas inexistentes no se dibujan. Whisky = "solo shot".
- Nombre en la comanda con el tamaño primero: `Cantarito MED · Don Julio 70`, `Shot · Macallan 12`.

### Ideas evaluadas y rechazadas (no reintroducir sin motivo nuevo)
Terracota para cocina; notas tipo resaltador; retraso de 5 s antes de enviar; doble toque;
ocultar mesas ocupadas; colores por antigüedad de cuenta; auto-separar cuentas; basura roja;
quitar el rosa del folio; etiqueta "Agotado" en ámbar; ventana emergente de tamaño para cantaritos;
pestañas que filtran grupos; favoritos que se reordenan con las ventas; confirmar cada GDE.

## 4. Hardware

- Impresora: **Epson TM-T20II**, térmica, conectada **por USB a una laptop**.
- Dato del fabricante a verificar en la ficha técnica: papel de 80 mm (58 mm con guía), cortador
  automático, comandos ESC/POS (doble altura y texto invertido disponibles).
- **Confirmado (2026-12-13): hay UNA sola impresora para cocina y barra.** "Ruteo" significa
  imprimir **dos tickets seguidos con corte entre ellos** en la misma TM-T20II, no enviar a dos impresoras.
  `splitByDest` sigue siendo necesario: decide qué va en cada ticket.
  Consecuencias de diseño:
  - Alguien tiene que **llevar el ticket de barra a la barra**: ¿el mesero? Falta confirmar con el dueño.
  - El orden de impresión importa: ¿primero barra, porque las bebidas salen antes?
  - El banner de error actual ("No salió en BARRA… Cocina sí la recibió") supone dos impresoras.
    Con una sola, el caso realista es que **se acabe el papel entre los dos tickets**: el primero
    salió y el segundo no. El texto del banner debe hablar de tickets, no de impresoras.
- Para Electron (interpretación, por probar): (a) driver de Epson en Windows +
  `webContents.print({ silent: true, deviceName })` con el HTML del ticket, o (b) ESC/POS en crudo
  vía la cola de Windows. Evitar reemplazar el driver USB (p. ej. con Zadig) porque rompe la impresión normal.
- La laptop es el kiosco: resolución y tamaño de pantalla reales aún sin medir (el diseño supone 1366×768).

## 4b. Sistema actual del restaurante (foto del 2026-12-13)

POS comercial en una laptop ASUS. Pantalla "Mesas Abiertas" con fondo azul.

**Visto en la foto (hecho):**
- Menú lateral con 10 funciones: Ver información · Capturar productos · Imprimir ticket ·
  Pagar mesa · Dividir mesa · Juntar mesa · Editar mesa · Cambiar mesero · Aplicar descuento ·
  Cancelar producto. Arriba: **Cobro rápido** y **Nueva mesa**.
- Las cuentas abiertas son mosaicos con **nombre, no número de mesa**: DIEGO DORI, MERMA, MONSE3,
  MONSEC, nava 2, OMAR, RAMIREZ, RAÚL, ZACI. Los nombres largos se parten feo ("DIEG/O/DORI").
- Dos tipos de icono: **rojo con $** (DIEGO DORI, OMAR) y **naranja con cubiertos** (el resto).
- Hay un **cursor de mouse** en pantalla.

**Interpretación (sin confirmar con el dueño):**
- Rojo $ probablemente = cuenta pedida o ticket impreso, esperando pago. Naranja = consumiendo.
- **"MERMA" parece una cuenta abierta usada para registrar desperdicio**: un truco que indica una
  necesidad real que el sistema no cubre.
- Las cuentas se identifican por **cliente o mesero** ("MONSE3" = ¿tercera cuenta de Monse?), así que
  nuestra rejilla de mesas 1–16 quizá no refleja cómo trabajan.
- Si la laptop no es táctil, el diseño de objetivos grandes sigue sirviendo, pero hay que confirmar
  si se usa mouse o touchpad (cambia hover, tamaños y atajos de teclado).

**Comparación con el prototipo:**

| Función actual | En el prototipo | Nota |
|---|---|---|
| Ver información | ✓ detalle en Cuentas | |
| Capturar productos | ✓ "+ Agregar más" | |
| Imprimir ticket | ✓ "Imprimir cuenta" | |
| Pagar mesa | ✓ "Marcar pagada" | Sin método de pago |
| Nueva mesa | ✓ Comanda | Pide número de mesa; ellos usan nombres |
| Cambiar mesero | ◐ solo en la comanda sin enviar | Falta en una cuenta abierta |
| Editar mesa | ✗ | Renombrar o cambiar la mesa de una cuenta |
| Dividir mesa | ✗ | Cuentas separadas por persona o por productos |
| Juntar mesa | ✗ | Unir dos cuentas abiertas |
| Aplicar descuento | ✗ | ¿Quién autoriza? ¿%, monto, cortesía? |
| Cancelar producto | ✗ | Ya estaba en las preguntas abiertas; ¿motivo y autorización? ¿avisa a cocina? |
| Cobro rápido | ✗ | Venta sin mesa que se paga al momento (p. ej. en barra) |
| (Merma) | ✗ | Hoy se hace con una "mesa" llamada MERMA |

**Qué copiar y qué no:** las funciones sí hacen falta. Su presentación no conviene copiarla: 10 acciones
siempre visibles al mismo nivel (las frecuentes junto a las raras y las delicadas, como descuento y
cancelar) son justo lo que satura. En nuestro diseño irían en el **detalle de la cuenta**, ordenadas
por frecuencia y con las delicadas detrás de un PIN de encargado.

## 5. Bugs conocidos (QA del 2026-12-13, sin corregir)

8 testers (Haiku) + 3 verificadores. 33 hallazgos: **20 confirmados**, 7 intencionales, 6 descartados.
Las referencias son a funciones de `app.js` / reglas de `styles.css`.

### Bugs
1. **Deshacer tras un envío con falla de impresora corrompe la comanda nueva.** `send()` (rama de falla)
   no limpia el toast, y el `undoFn` pendiente sigue vivo tras `resetOrder()`. El undo de `dec()` reinserta
   la línea ya enviada; el de GDE en `add()` hace `splice(-1, 1)` y borra la última línea.
   Arreglo: limpiar toast y `undoFn` en `send()` antes de `resetOrder()`; guardar `indexOf(l) < 0`.
2. **Deshacer tras Descartar borra lo agregado después.** `cancel()` hace `Object.assign(S, snap)`.
   Arreglo: anular el undo al agregar, o fusionar las líneas.
3. **"Cerrar corte" no bloquea cuentas nuevas** aunque la ventana lo promete; además `viewCorte()`
   da prioridad a "Corte cerrado" y esconde las nuevas abiertas.
4. *(Demo)* "Ya lo resolví" (`resolved()`) no apaga `S.demoPrinterFail`.

### Accesibilidad
5. **Contadores ámbar del riel ilegibles de noche (1.31:1)**: `.rail-btn .rb` usa `color: var(--tinta)`,
   que de noche es claro, sobre un ámbar fijo. Arreglo: token de tinta fija oscura.
6. Anillo de foco invisible en el riel de día (`--focus` = color del riel). Arreglo: `.rail :focus-visible`.
7. El foco se pierde tras cada acción por teclado (`render()` reemplaza todo el DOM).
8. Input "Escribir otra…" (`.chip-input`) sin `aria-label`.

### UX
9. "Enviar · Para llevar" no muestra el nombre del cliente (usar `whereLabel()`).
10. En "Ya enviado" no se ven las notas de las líneas.
11. Términos de cocción combinables (medio + tres cuartos): hacerlos excluyentes.
12. Un toast sin Deshacer (p. ej. "agotado") borra el Deshacer pendiente.
13. Cambiar de mesero reasigna en silencio la comanda sin enviar.
14. Corte dice "Cobra o cancela las abiertas" pero no existe acción para cancelar una cuenta.
15. En Catálogo, el interruptor Disponible se aplica al instante y "Cancelar" no lo revierte.
16. Validación de Catálogo solo por toast, sin marcar el campo.
17. *(menores)* Whisky no sube hasta arriba al saltar (último grupo); importes de la cuenta del cliente
    sin `$` ni miles; el formulario de Catálogo sigue abierto si el filtro oculta el producto.

## 6. Errores a no repetir (lecciones)

- **No usar paletas genéricas de IA** (crema + terracota, mayúsculas por todos lados, texto chico).
  Ya se rechazó una vez.
- **Medir contraste sobre los elementos renderizados en ambos temas**, no solo sobre pares de tokens:
  así se escapó el bug 5 (un token que cambia de tema sobre otro que no).
- Cuando un token cambia con el tema, revisar **cada par de colores** donde aparece.
- **Deshacer guarda referencias al estado del momento**; cualquier acción que reemplace ese estado
  (enviar, descartar) debe invalidar el Deshacer pendiente (bugs 1 y 2).
- `String.prototype.replace(a, b)` interpreta `$'`, `$&`, etc. en `b`: con texto que contiene `$`
  (precios) usar `replace(a, () => b)`.
- Una clase de componente puede chocar con otra con el mismo nombre (pasó con `.seg.dest` vs `.dest`).
- `.toast { display: flex }` anula el atributo `hidden`: hace falta `.toast[hidden] { display: none }`.
- Pruebas con varios agentes en el navegador: pasar `tabId` en **cada** acción (dentro de cada item de
  un batch), o los clics caen en la pestaña del usuario.
- El menú de cantaritos se transcribió de una **foto de baja resolución**: precios marcados con
  `check: true` y ~6 tequilas ilegibles (desde "Milagro…") faltan. Pedir la lista oficial.

## 7. Preguntas abiertas para el dueño

- ¿El kiosco lo comparten varios meseros o hay uno por mesero? (pendiente de discutir)
- ¿Aceptan que Enviar imprima sin vista previa?
- ¿Cuándo piden la cuenta? ¿Se registra el método de pago?
- ¿PIN de encargado para Corte y Catálogo?
- ¿Se puede cancelar algo ya enviado a cocina? ¿Y una cuenta abierta completa?
- Notas reales por categoría; ¿se elige sabor/fruta en el cantarito?
- ¿Qué 4 favoritos? ¿Confirmar GDE o basta Deshacer?
- Una sola impresora (confirmado): ¿quién lleva el ticket de barra y en qué orden se imprimen?
- Hora de cambio día/noche y luz del local.
- ¿Los meseros llevan las bebidas de barra ellos mismos?
- Del sistema actual: ¿las cuentas se nombran por cliente o por mesa? ¿Qué significa el icono rojo $?
  ¿Cómo registran la merma hoy y la quieren separada? ¿Quién autoriza descuentos y cancelaciones?
  ¿Qué es "Cobro rápido" en su operación? ¿La laptop es táctil o se usa con mouse?
