# Fase 3 · UI de producción · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Portar el prototipo `comandas/` a la app Electron, sobre `window.pos` (fases 1–2), corrigiendo los hallazgos del QA que aplican a Comanda, Cuentas y Corte.

**Architecture:** La UI es delgada: el estado de verdad vive en el servicio (main) y llega por IPC. El renderer carga módulos ESM sin bundler: importa los módulos puros de `app/domain/` (borrador, dinero, ruteo) y sus propios módulos puros (`model.js`, `views.js`) que se prueban con `node:test`. `app.js` solo cablea DOM ↔ acciones ↔ `window.pos`.

**Tech Stack:** Electron 45, ESM, `node:test`, `@playwright/test` (`_electron`).

**Spec:** `README.md` (§3 diseño, §5 QA, §7 preguntas) y `docs/PLAN-MAESTRO.md` (Fase 3).

## Global Constraints

- Español es-MX en toda la interfaz, comentarios y docs.
- Sin dependencias nuevas de producción. Sin red.
- Dinero en centavos enteros; la UI solo formatea con `fmtMXN`.
- Colores solo con `var(--token)`; ninguna superficie grande `#fff`/`#000`; un solo `.btn.primary` por vista.
- La UI **no** manda `at`. El `commandId` de Enviar sale del borrador (`crypto.randomUUID()` al crearlo).
- `splitByDest` es de Alan (TODO(human)): no se implementa aquí. Las E2E que envían se verifican con un parche temporal que se revierte (nunca se comitea).
- Fuera de alcance: catálogo editable, PIN, descuento, cancelar producto, merma, cuenta del cliente impresa, reimprimir un ticket ya impreso (fases 4–5).

### Supuestos provisionales (fase 0 sin responder; aislados en `renderer/ui-config.js`)

| Pregunta | Supuesto | Dónde cambia |
|---|---|---|
| Cuentas por mesa o nombre | Mesa o Para llevar con nombre opcional (como el prototipo) | `ui-config.js` (MESAS) y la hoja de mesa |
| Kiosco compartido | Sí: mesero elegido en el riel, se queda puesto | `ui-config.js` (MESEROS) |
| Táctil o mouse | Ambos: objetivos ≥ 44 px y teclado completo | estilos |
| Métodos de pago | Efectivo, Tarjeta, Transferencia; sin propina | `ui-config.js` (METODOS) |
| Orden de impresión | barra → cocina (ya en el servicio) | `pos-service.js` |

## Review Focus

1. Doble toque en Enviar o en Cobrar: debe producir una sola cuenta / un solo pago (idempotencia por `commandId`).
2. Deshacer después de que el estado cambió (enviar, descartar, otro cobro): no debe tocar nada y debe decir que ya no se puede.
3. Un aviso informativo mientras hay un Deshacer pendiente: el Deshacer no debe desaparecer (QA 12).
4. Tras cualquier acción con teclado, el foco vuelve al mismo control o al más cercano (QA 7).
5. Un ticket que no salió debe verse al volver a abrir la app y poder reimprimirse o darse por resuelto.

---

### Task 1: Ajustes del servicio para la UI

**Files:**
- Modify: `app/domain/ledger.js` (etiqueta de Para llevar sin nombre), `app/service/pos-service.js`, `app/main/main.js`, `app/preload.cjs`
- Test: `app/domain/ledger.test.js`, `app/service/pos-service.test.js`

**Interfaces:**
- Produces: `svc.resolveJob(id) -> job | {error:'ticket_inexistente'}` (estado `resuelto`, deja de salir en `pendientes()`); IPC `pos:boot` devuelve también `catalog: Product[]`; `window.pos.resolve(jobId)`.
- Etiqueta: `{kind:'llevar', name:''}` → `'Para llevar'`; con nombre → `'Para llevar · Ana'`.

- [ ] Prueba `etiqueta: para llevar sin nombre no deja el separador` (espera label `'Para llevar'`). Verla fallar, corregir, verla pasar.
- [ ] Prueba `resolveJob saca el ticket de pendientes` (job fallido → resolveJob → `pendientes()` vacío, `getJob().estado === 'resuelto'`). Verla fallar, implementar, pasar.
- [ ] Cablear IPC `pos:resolve` y `catalog` en `pos:boot`; preload `version: '0.3.0'`.
- [ ] `npm test` con skip de routing → verde. Commit.

### Task 2: Lógica de pantalla pura

**Files:**
- Create: `app/renderer/model.js`, `app/renderer/ui-config.js`
- Test: `app/renderer/model.test.js`; `package.json` agrega `"renderer/**/*.test.js"` a `test`.

**Interfaces (model.js):**
- `mesasOcupadas(accounts) -> Map<number, folio>` (solo abiertas con label `Mesa N`).
- `hace(desdeIso, ahoraMs) -> '12 min' | '1 h 5 min'`.
- `resumenCorte(accounts) -> { totalCents, cuentas, promedioCents, porMetodo: {[m]: cents}, top: [{name, qty, cents}] (máx 8, por importe) , abiertas }` (solo pagadas cuentan en ventas).
- `pendientesPorFolio(jobs) -> Map<folio, job[]>`.
- `crearDeshacer() -> { ofrecer(antes, despues, mensaje), vigente(actual) -> bool, tomar() -> antes | null, limpiar() }`: un Deshacer es válido solo si el estado actual **es el mismo objeto** que quedó tras la acción (QA 1 y 2).
- `claveFoco(el) -> string | null` y `buscarPorClave(root, clave)` (QA 7): clave = `data-act` + `data-arg`.

**ui-config.js:** `CATS` (Cantaritos primero), `FAVS` con IDs por slug (`C-tequila-jose-cuervo-especial-ch|med|gde`, `C-tequila-don-julio-70-med`), `NOTAS_POR_CAT`, `EXCLUYENTES` (= `EXCL_PLATOS`), `MESEROS`, `MESAS` (1–16), `METODOS` (`efectivo`, `tarjeta`, `transferencia` con etiqueta), `NOCHE = {desde: 19, hasta: 8}`.

- [ ] Pruebas: ocupadas ignora pagadas y para llevar; `hace` en minutos y horas; `resumenCorte` con 2 pagadas (efectivo, tarjeta) y 1 abierta; deshacer vigente/caduco; todos los FAVS existen en el catálogo real.
- [ ] Verlas fallar, implementar, verlas pasar. Commit.

### Task 3: Esqueleto: escenario, riel, temas, avisos, foco

**Files:**
- Create: `app/renderer/styles.css` (portado de `comandas/styles.css`), `app/renderer/app.js`, `app/renderer/views.js`
- Modify: `app/renderer/index.html`
- Test: `app/tests/e2e/ui-shell.spec.js`

**Interfaces:**
- `views.js` exporta funciones puras que devuelven HTML: `rail(S)`, `toastHtml(...)`, y más adelante `viewComanda`, `viewCuentas`, `viewCorte`, `overlay`.
- `app.js`: estado `S` local de la UI, `render()` que conserva scroll y foco, delegación `data-act`, `aviso(msg)` informativo y `ofrecerDeshacer(msg, fn)` en dos ranuras separadas (QA 12).
- Correcciones de estilo: `.rail-btn .rb` con tinta fija oscura `--rb-ink` (QA 5); `.rail :focus-visible` con anillo claro (QA 6).

- [ ] E2E: la ventana muestra el riel con Comanda, Cuentas y Corte; el botón Noche cambia `html[data-theme]`; el contador ámbar del riel tiene contraste ≥ 4.5:1 de noche (calculado con `getComputedStyle`).
- [ ] Verla fallar, implementar, verla pasar. Commit.

### Task 4: Vista Comanda

**Files:** Modify `views.js`, `app.js`, `styles.css`. Test: `app/tests/e2e/comanda.spec.js`.

- Borrador con `domain/draft.js` + `commandId` y `mesero`. Agotado = aviso sin borrar el Deshacer. GDE ofrece Deshacer 8 s.
- Notas por categoría con `toggleNote(..., EXCLUYENTES)` (QA 11); input "Escribir otra…" con `aria-label` (QA 8).
- Hoja de mesa (ocupada → "Agregar a Nº…" o "Abrir cuenta aparte"); Para llevar muestra el nombre en el botón Enviar (QA 9); "Ya enviado" muestra notas (QA 10).
- Enviar: `pos.execute({type:'SendDraft', commandId, draft, addTo})`. Mientras espera, el botón queda deshabilitado; un error se muestra en palabras. Al volver: borrador nuevo (mesa vacía), Deshacer pendiente invalidado. Si algún job no quedó `impreso`, banner con "Reimprimir <dest>" y "Ya salió".
- Cambiar de mesero con comanda sin enviar avisa y ofrece Deshacer (QA 13).

- [ ] E2E: elegir Mesa 5, Arrachera + Cantarito MED, nota "término medio" y luego "bien cocido" deja solo "bien cocido"; Enviar crea la cuenta 0001 con 2 líneas y la mesa queda vacía; doble clic en Enviar crea una sola cuenta; Deshacer de un "quitar" después de enviar no revive nada.
- [ ] Verla fallar, implementar, verla pasar (con el parche temporal de `splitByDest`). Commit.

### Task 5: Vista Cuentas

**Files:** Modify `views.js`, `app.js`. Test: `app/tests/e2e/cuentas.spec.js`.

- Por cobrar (más antigua arriba) / Pagadas; detalle con notas y destino Barra; "Cobrar · $X" abre la hoja de método; pagar ofrece Deshacer con el `undo` del servicio (`stale_undo` → aviso "Ya no se puede deshacer").
- "+ Agregar más" lleva a Comanda con `addTo`. Badge "! Falta imprimir" y botones de reimprimir/resuelto en el detalle.

- [ ] E2E: enviar 2 comandas, cobrar la primera con Tarjeta, se mueve a Pagadas; Deshacer la regresa; agregar más a la abierta suma líneas a su folio.
- [ ] Fallar, implementar, pasar. Commit.

### Task 6: Vista Corte y turno nuevo

**Files:** Modify `views.js`, `app.js`. Test: `app/tests/e2e/corte.spec.js`.

- KPIs de `resumenCorte`; total por método; lo más vendido. Con abiertas: aviso ámbar y "Ver por cobrar"; "Cerrar corte…" deshabilitado (QA 3 y 14: sin cancelar cuenta, el texto dice "Cobra las abiertas").
- Confirmación (la única del sistema). Tras cerrar: "Abrir turno nuevo" (`pos.openTurno`) y el folio sigue.

- [ ] E2E: con una cuenta abierta no se puede cerrar; cobrarla, cerrar corte, el total coincide; abrir turno nuevo deja Cuentas vacío y el siguiente envío toma el folio siguiente.
- [ ] Fallar, implementar, pasar. Commit.

## Cierre

- `npm test` (con skip de routing) y `npm run e2e` (con el parche temporal, revertido después; `git diff` vacío en `routing.js`).
- Un solo revisor sobre toda la rama; hallazgos críticos/importantes con prueba RED→GREEN.
