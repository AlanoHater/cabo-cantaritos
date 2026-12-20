# Comanda por familias · Plan de implementación

> **Cambio 2026-12-19 (cliente):** las pestañas de subfamilia se reemplazan por tarjetas; las botellas no se ven hasta elegir el licor; familias solo con texto. Ver el diseño.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar la columna de categorías y la matriz marca × tamaño por la navegación familia → subfamilia → producto del POS del cliente, más Repetir último y ×Cantidad.

**Architecture:** Solo capa visual de `app/renderer`. La ubicación de cada producto es un supuesto en `ui-config.js`; `model.js` arma la navegación como función pura (probada con node:test); `views.js` la dibuja; `app.js` guarda familia, subfamilia, multiplicador y última línea.

**Tech Stack:** Electron 45, JS ESM sin build, node:test, Playwright sobre Electron.

**Spec:** `docs/superpowers/specs/2026-12-19-comanda-familias-design.md`

## Global Constraints

- Sin cambios en `app/domain/`, `app/service/`, `app/store/`, `app/main/`.
- Escenario fijo 1366×768; riel 104 px y hoja 440 px no cambian.
- Solo tokens de `styles.css` (`var(--…)`); los mismos tokens en día y noche.
- Un solo rosa por vista (Enviar). Seleccionado = verde botella. Sin colores nuevos.
- Objetivos táctiles ≥ 52 px de alto. Contraste ≥ 4.5:1 texto, ≥ 3:1 bordes, medido en ambos temas.
- Textos y comentarios en español; `function` en manejadores de eventos.

## Review Focus

1. Cambiar a una familia que no tiene la subfamilia actual (Licores · Whisky → CH): cae en la primera, sin pantalla vacía.
2. Familia o subfamilia sin productos (Sabores, Promociones): estado vacío con texto, no un hueco ni un error.
3. Repetir último tras Enviar o Descartar: no agrega nada a la comanda nueva (los IDs de línea reinician en 1).
4. ×N sobre un GDE: un solo Deshacer revierte las N piezas.
5. La rejilla vuelve arriba al cambiar de subfamilia, pero no al agregar un producto.

---

### Task 1: Navegación como datos y función pura

**Files:**
- Modify: `app/renderer/ui-config.js` (quitar `CATS` y `FAVS`; agregar `FAMILIAS`, `SUBFAMILIAS`, `ubicar`)
- Modify: `app/renderer/model.js`
- Test: `app/renderer/model.test.js`

**Interfaces:**
- Produces: `FAMILIAS: Array<{ id: 'ch'|'med'|'gde'|'licores'|'alimentos'|'promos', label: string, tam?: 'CH'|'MED'|'GDE', subs: string[] }>`
- Produces: `SUBFAMILIAS: Record<string, string>` (clave → nombre visible)
- Produces: `ubicar(p: Product) => { fam: string, sub: string } | null`
- Produces: `armarFamilias(productos: Product[], familias, ubicar) => { familias: Array<{ id, label, tam, subs: Array<{ key, label, items: Product[] }> }>, sinLugar: string[] }`
- Produces: `subAlCambiar(fam: { subs: Array<{ key }> }, subActual: string|null) => string|null`

- [ ] **Step 1: Pruebas que fallan** en `model.test.js`:
  - `armarFamilias: cada producto del catálogo tiene lugar` → `sinLugar` es `[]` con el catálogo real.
  - `armarFamilias: CH · Tequila trae solo cantaritos chicos de tequila` → todos con `size === 'ch'` y `group === 'tequila'`; incluye `C-tequila-patron-reposado-ch`.
  - `armarFamilias: Whisky solo existe en Licores` → ninguna familia de cantaritos tiene sub `whisky`.
  - `armarFamilias: el orden de familias es el del POS` → ids `['ch','med','gde','licores','alimentos','promos']`.
  - `subAlCambiar: conserva la subfamilia si existe; si no, la primera; null si no hay`.
  - Quitar las aserciones sobre `FAVS` y `CATS`; conservar la de `NOTAS_POR_CAT` sobre las categorías reales.
- [ ] **Step 2:** `cd app && npm test` → FAIL (`armarFamilias` no existe).
- [ ] **Step 3:** Implementar. Subfamilias de cantaritos: `tequila, mezcal, rvg ('Ron Vodka Gin'), sabores`; Licores: las mismas sin `sabores` más `whisky, cocteles, cerveza`; Alimentos: `entradas, platos, postres, bebidas ('Bebidas sin alcohol')`; Promos: `[]`. `ubicar` de cantaritos: `fam = size` (o `'licores'` si `size === 'shot'`), `sub` por grupo (`ron` y `vodka` → `rvg`).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat(ui): familias y subfamilias como datos`.

### Task 2: Vista de familias, subfamilias y rejilla

**Files:**
- Modify: `app/renderer/views.js` (quitar `matriz()`; nuevo `viewComanda(S, CAT, NAV)`)
- Modify: `app/renderer/app.js` (estado `fam`, `sub`, `resetGrid`; acciones `fam`, `sub`; quitar `mxJump`, `marcarGrupo`, el listener de scroll de la matriz, `nombresGrupo`)
- Modify: `app/renderer/styles.css` (quitar `.cats`, `.cat`, `.mx-*`, `.fav`; agregar `.fams`, `.fam`, `.catalogo`, `.subs`, `.prod` ajustado)
- Modify: `app/renderer/icons.js` (pictograma `cantarito`, `repeat`)
- Modify: `app/tests/e2e/helpers.js`, `comanda.spec.js`, `revision.spec.js`, `cuentas.spec.js`, `corte.spec.js`

**Interfaces:**
- Consumes: `armarFamilias`, `subAlCambiar`, `ubicar` (Task 1).
- Produces: botones de familia con `aria-label` = `"Cantaritos CH"` / `"Licores y cerveza"` / …; subfamilia con su nombre; producto de cantarito con `aria-label` = `"<TAM> <marca>"` (p. ej. `"MED Don Julio 70"`); `enviar(w, mesa, [familia, subfamilia], producto)` en helpers.

- [ ] **Step 1: Pruebas e2e** (nuevo `app/tests/e2e/familias.spec.js`):
  - `cambiar de familia conserva la subfamilia`: CH → Mezcal → MED → la pestaña Mezcal está `aria-pressed="true"`.
  - `familia sin productos muestra estado vacío`: Promociones → texto `Aún no hay promociones`.
  - `la rejilla vuelve arriba solo al cambiar de subfamilia`.
  - Actualizar las pruebas existentes al nuevo recorrido (familia → subfamilia → producto).
- [ ] **Step 2:** `npm run e2e` → FAIL.
- [ ] **Step 3:** Implementar vista y estilos. Familias a la izquierda (cantaritos con pictograma en 3 tamaños, separador tras GDE, contador por familia); pestañas de subfamilia arriba; rejilla de 3 columnas, botones de 80 px (marca 2 líneas máx., precio sin `.00` si es entero, ×N, agotado punteado).
- [ ] **Step 4:** `npm test && npm run e2e` → PASS.
- [ ] **Step 5:** Commit `feat(ui): comanda por familias, subfamilias y productos`.

### Task 3: Repetir último y ×Cantidad

**Files:**
- Modify: `app/renderer/app.js`, `app/renderer/views.js`, `app/renderer/styles.css`
- Test: `app/tests/e2e/familias.spec.js`

**Interfaces:**
- Produces: `ultimaLinea(S) => Line|null` en `views.js` (válida solo si `S.ultimo.cmd === S.draft.commandId`); acciones `repetir`, `setMult(n)`, `multOff`; ventana `S.modal === 'cantidad'` con 2–10.

- [ ] **Step 1: Pruebas e2e:**
  - `repetir último suma uno a la última línea tocada y se apaga tras enviar`.
  - `×3 sobre un GDE: un Deshacer quita las tres`.
  - `×N se apaga después de agregar`.
- [ ] **Step 2:** `npm run e2e` → FAIL.
- [ ] **Step 3:** Implementar. `repetir` y `setMult` en `TOCAN_BORRADOR`; el GDE (también al repetir) ofrece Deshacer con `N × nombre · total`.
- [ ] **Step 4:** `npm test && npm run e2e` → PASS.
- [ ] **Step 5:** Commit `feat(ui): repetir último y cantidad`.

### Task 4: Documentación, revisión y push

- [ ] README §3: la matriz queda reemplazada por decisión del cliente (2026-12-19); quitar "pestañas que filtran grupos" de rechazadas con la nota; preguntas abiertas nuevas (Sabores, Promociones, comensales, Modificador).
- [ ] Capturas día y noche en `docs/presentacion/capturas/` (`9-familias-dia.png`, `10-familias-noche.png`).
- [ ] Revisión con varios lentes (visual, accesibilidad/contraste, regresiones, fidelidad al flujo del cliente); corregir lo confirmado.
- [ ] `git push -u origin diseno-comanda-familias`.
