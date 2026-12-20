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
- **Subfamilias**: tarjetas grandes que llenan el área (4 → 2×2; 5–6 → 3×2) con cuántas opciones
  hay y cuántas ya van en la comanda; sin productos, punteada y deshabilitada. Ya elegida, una
  miga "‹ Cantaritos MED" arriba de la rejilla regresa a las tarjetas; tocar la familia abierta
  también. Se descartó el desplegable bajo la familia: con 6 subfamilias a ≥52 px no cabe en la
  columna sin scroll.
- **Productos**: rejilla de botones; marca grande, precio chico; ×N si ya está en la comanda;
  agotado punteado como hoy.
- **Ubicación de productos** (supuestos provisionales en `ui-config.js`):
  - Cantaritos CH/MED/GDE → Tequila · Mezcal · Ron, Vodka y Gin · Sabores (Whisky no tiene cantarito).
  - Shots → Licores y cerveza, con las mismas subfamilias + Whisky; Cerveza y Cócteles también ahí.
  - Alimentos y sin alcohol → Entradas · Platos fuertes · Postres · Bebidas sin alcohol.
  - Promociones → vacía hasta tener datos.
- **Repetir último**: dice qué va a repetir; apagado si no hay nada que repetir.
- **×Cantidad**: elige N y el siguiente producto que toques entra N veces.
- Se quita la matriz marca × tamaño y la franja de favoritos (el flujo nuevo las reemplaza;
  siguen en el historial de git y en `fase3-ui-produccion`).

## Queda para quien construye

- Medidas finas de la rejilla, textos de ayuda, estados vacíos.
- Contraste medido sobre lo renderizado en ambos temas (≥4.5:1 texto, ≥3:1 bordes de controles).

## Preguntas abiertas para el cliente

- ¿Qué son los "Sabores" (productos o una nota del cantarito)? ¿Qué hay en Promociones?
- ¿Los shots y la cerveza van en "Licores y cerveza"? ¿Y los cócteles?
- ¿Usan comensales para dividir la cuenta? ¿Qué hace "Modificador" en su operación?
