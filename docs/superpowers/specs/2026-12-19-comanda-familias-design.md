# Comanda por familias (diseño corto) · 2026-12-19

## Intención

El cliente decidió que la captura siga el flujo de su POS actual: **familia → subfamilia → producto**
(fotos del 2026-12-19, video de Joshua). Motivo (interpretación, sin confirmar): que los meseros no
reaprendan; que el sistema nuevo se maneje con la misma memoria muscular que el viejo.
Pedido de Alan: ese flujo y esa distribución, pero que se vea bien, se integre a lo que ya tenemos y
siga siendo intuitivo. Solo diseño (capa visual), en una rama aparte (`diseno-comanda-familias`).

## Lo que se ve en su POS (hecho)

- Familias: Cantaritos CH · Cantaritos MED · Cantaritos GDE · Licores y cerveza · Alimentos y s/alcohol · Promociones.
- Subfamilias de Cantaritos CH: Tequila · Mezcal · Ron Vodka Gin · Sabores.
- Productos: botón con la marca ya en ese tamaño ("PATRON REPO CH"), sin precio.
- Barra inferior: Salir · Borrar · Comentario · Modificador · ×Cantidad · Repetir último.
- Hoja: mesa con nombre ("LED"), mesero, comensales con flechas, "último pedido hace 15 min".

## Objetivos

- Mismos nombres y mismo orden de familias y subfamilias que su POS (reconocer, no recordar).
- Familias siempre visibles a la izquierda. Al elegir una, primero se elige el tipo de licor (o la
  sección) en tarjetas; las botellas no se ven hasta entonces (decisión del cliente, 2026-12-19).
- Cambiar de familia conserva la subfamilia si existe en la nueva (CH · Tequila → MED · Tequila);
  si no existe, se ven las tarjetas de la nueva familia.
- Agregar **Repetir último** y **×Cantidad** (ahorran toques).
- Se integra: riel, hoja de comanda, temas día/noche, tokens y roles de color sin cambios.

## No objetivos (esta vuelta)

- Comensales, "último pedido hace…", Modificador como función aparte (son lógica nueva).
- Cambios en `domain/` o `service/`: el catálogo ya trae grupo, marca y tamaño de cada cantarito.
- Datos reales de Sabores y Promociones (no existen): se muestran vacíos y marcados provisionales.

## Anti-objetivos

- Que se vea como su POS (gris, mayúsculas, texto chico): se copia el flujo, no la presentación.
- Botones que se vean activos pero no hagan nada.
- Romper lo que ya funciona: notas por línea, Deshacer de GDE, enviar, foco y scroll conservados.

## Enfoques considerados

1. **En la app real, solo capa visual** (elegido): `views.js`, `styles.css`, `app.js`, `ui-config.js`,
   `model.js`. Usa el catálogo y la hoja que ya funcionan; el cliente lo puede probar de verdad.
2. Maqueta aparte (estilo `comandas/`): más libre, pero duplica datos y no se integra.
3. Copia literal de dos pantallas (familias → "Regresar a familias" → productos): un toque más en
   cada cambio de familia y pierde la subfamilia; se descartó.

## Diseño

- **Familias** (columna izquierda, donde hoy están las categorías): solo texto, con la talla
  (CH/MED/GDE) grande. Sin íconos ni colores por familia: el color ya marca estados (seleccionado,
  Enviar, pendiente). Contador de artículos de esa familia que ya están en la comanda.
- **Subfamilias**: bento de 3 columnas (`formaBento`): el primer tipo del menú es héroe 2×2, los dos
  siguientes llenan la columna derecha y el resto va en renglones de 3; un renglón corto estira su
  última tarjeta (franja 3×1, más baja). La forma depende solo del número de tipos, nunca de ventas,
  para que cada licor quede donde el mesero lo recuerda. Con 2 tipos (Alimentos), mitad y mitad
  (2026-12-19: no se sabe cuál sale más; se ajusta cuando el dueño lo diga). Con 1 tipo
  (Promociones) no hay tarjetas: se entra directo. Cada tarjeta dice cuántas opciones hay (sin
  precios ni "desde") y cuántas ya van en la comanda; sin productos, punteada y deshabilitada. Ya elegida, una
  miga "‹ Cantaritos MED" arriba de la rejilla regresa a las tarjetas; tocar la familia abierta
  también. Se descartó el desplegable bajo la familia: con 6 subfamilias a ≥52 px no cabe en la
  columna sin scroll.
- **Productos**: rejilla de botones; marca grande, precio chico; ×N si ya está en la comanda;
  agotado punteado como hoy.
- **Ubicación de productos** (`ui-config.js`, siguiendo las secciones del menú impreso real):
  - Cantaritos CH/MED/GDE → Tequila · Mezcal · Ron Vodka Gin · Sabores (Whisky no tiene cantarito).
  - Licores y cerveza → shots de esas cuatro, Whisky (shot y botella, cada botón dice cuál) y Cerveza.
  - Alimentos y sin alcohol → Comida y snacks · Otros (sin alcohol, vasos preparados, carajillo).
  - Promociones → Shots (cada paquete es un producto: "Azulitos ×4"), Litros y Micheladas LT
    (vacías: el menú solo dice "desde").
- **Repetir último**: dice qué va a repetir; apagado si no hay nada que repetir.
- **×Cantidad**: elige N y el siguiente producto que toques entra N veces.
- Se quita la matriz marca × tamaño y la franja de favoritos (el flujo nuevo las reemplaza;
  siguen en el historial de git y en `fase3-ui-produccion`).

## Identidad visual (2026-12-19, con el menú real)

Tomada del menú impreso: carbón, títulos condensados en mayúsculas, renglones rayados.
- **Carbón** (de día) / **crema** (de noche) = selección, riel y "dónde estás" (barra de la
  familia, la pantalla y la fila elegida).
- **Dorado** = marca, solo en letras: logo y títulos de noche. Nunca relleno, barra ni cifra: el
  ámbar de pendiente se le parece (1.1–1.5:1), así que los separa la forma, no el tono.
- **Rosa mexicano** solo para Enviar y Cobrar. Los estados (ámbar, verde azulado, bermellón) no cambian.
- Menú real en `domain/menu-*.js`; las pruebas del dominio usan un menú congelado en
  `domain/fixtures/` para no romperse cuando cambie un precio.

## Queda para quien construye

- Medidas finas de la rejilla, textos de ayuda, estados vacíos.
- Contraste medido sobre lo renderizado en ambos temas (≥4.5:1 texto, ≥3:1 bordes de controles).

## Preguntas abiertas para el cliente

- Precios de Litros (AMF, Long Island, Palomas, Margaritas, Cubas) y Micheladas LT.
- El renglón de Tequila debajo de Herradura Ultra ($165/$420/$1,790/$100): su nombre queda fuera
  de la foto. ¿Sigue la columna? (Herradura, Reserva Añejo Cristalino y Bushmills 10 ya se
  resolvieron con la foto; ver el encabezado de `domain/menu-cantaritos.js`.)
- ¿Los shots y la cerveza van en "Licores y cerveza"?
- ¿Usan comensales para dividir la cuenta? ¿Qué hace "Modificador" en su operación?
