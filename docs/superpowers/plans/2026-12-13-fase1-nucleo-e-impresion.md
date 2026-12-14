# Fase 1 · Cimientos, impresión y núcleo de dominio — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tener una app Electron que arranca e imprime dos tickets con corte en la TM-T20II real, más un núcleo de dominio probado: dinero, catálogo, comanda, ruteo, cuentas y deshacer.

**Architecture:** El núcleo es JS puro en `app/domain/` (ESM, sin dependencias) y se prueba con `node:test`. El estado de cuentas sale de eventos: `decide(state, cmd)` devuelve eventos o un error, y `apply(state, ev)` es determinista, así que `replay(events)` reconstruye el día. Electron (`app/main/`) solo envuelve el núcleo e imprime. La UI de producción es de la fase 3.

**Tech Stack:** Electron (última estable al iniciar; anota la versión en `app/package.json`), Node `node:test`, `@playwright/test` (`_electron`) solo para desarrollo. Sin framework de UI.

**Spec:** `README.md` (raíz del proyecto) y `docs/PLAN-MAESTRO.md`.

## Global Constraints

- Idioma: interfaz, comentarios y mensajes en español (es-MX).
- **Dinero en centavos enteros** dentro del núcleo; solo se formatea al mostrar (`$1,385.00`).
- Precios con IVA incluido; desglose `subtotal = round(total / 1.16)`, `iva = total − subtotal`.
- Offline: cero llamadas de red.
- Una sola impresora: **Epson TM-T20II por USB**. Cocina y barra = dos tickets seguidos con corte.
- Nombres de cantarito con el tamaño primero: `Cantarito MED · Don Julio 70`, `Shot · Macallan 12`.
- `splitByDest` la implementa **el usuario** (TODO(human)). El plan solo fija su contrato y sus pruebas.
- Git: `git init` **dentro de** `Cabo cantaritos/`. Nunca hacer commit en el repo del Escritorio.
- Sin subagentes ni workflows salvo que el usuario los pida.
- Paleta y principios de UX: ver README §3 (aplican desde la fase 3).

## Review Focus

1. **El menú cambia (se inserta una marca)** → los artículos ya vendidos conservan su identidad. IDs por *slug* de marca, no por posición. Prueba en la tarea 3.
2. **Doble toque en Enviar** → una sola cuenta: un `commandId` repetido es idempotente. Prueba en la tarea 6.
3. **Deshacer después de que cambió el contexto** (otro envío o descarte en medio) → se rechaza con `stale_undo` y no modifica nada. Es la causa de los bugs 1, 2 y 12 del QA. Prueba en la tarea 7.
4. **Se acaba el papel entre el ticket 1 y el 2** → el resultado dice cuál salió y cuál no, para reintentar solo el faltante. Prueba en la tarea 2.
5. **Apagón** → `replay` de los eventos guardados reproduce exactamente el estado; ningún `apply` lee la hora ni datos aleatorios. Prueba en la tarea 6.

---

### Task 1: Esqueleto Electron, repo propio y pruebas

**Files:**
- Create: `app/package.json`, `app/main/main.js`, `app/preload.cjs`, `app/renderer/index.html`, `app/.gitignore`
- Test: `app/tests/e2e/smoke.spec.js`, `app/domain/sanity.test.js`

**Interfaces:**
- Produces: `npm test` (corre `node --test domain/`), `npm run e2e` (Playwright), `npm start` (Electron).

- [ ] **Step 1:** `git init` en `C:\Users\cabre\Desktop\Cabo cantaritos` (no en el Escritorio). Verifica con `git -C "C:\Users\cabre\Desktop\Cabo cantaritos" rev-parse --show-toplevel`; debe imprimir esa misma ruta.
- [ ] **Step 2:** Crea `app/package.json` con `"type": "module"` y los scripts `start` (`electron .`), `test` (`node --test domain/`) y `e2e` (`playwright test`). Instala `electron` y `@playwright/test` como devDependencies. `app/.gitignore` contiene `node_modules/`, `dist/` y `*.sqlite*`.
- [ ] **Step 3: Write the failing test** `app/tests/e2e/smoke.spec.js`

```js
import { test, expect, _electron as electron } from '@playwright/test';
test('abre la ventana del kiosco', async () => {
  const app = await electron.launch({ args: ['.'] });
  const win = await app.firstWindow();
  await expect(win).toHaveTitle('Cabo Cantaritos');
  const { width, height } = await win.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  expect(width).toBeGreaterThanOrEqual(1024); expect(height).toBeGreaterThanOrEqual(600);
  await app.close();
});
```
- [ ] **Step 4:** Run `npm run e2e`. Expected: FAIL (no hay `main.js`).
- [ ] **Step 5:** Implementa `main/main.js`: un `BrowserWindow` con `contextIsolation: true`, `nodeIntegration: false`, `preload.cjs` y fondo `#e0ded5` (nunca blanco al arrancar) que carga `renderer/index.html` (`<title>Cabo Cantaritos</title>`). Registra en consola los ms desde el arranque hasta `ready-to-show` (meta ≤ 5 s del plan maestro).
- [ ] **Step 6:** Run `npm run e2e`. Expected: PASS. Además, `domain/sanity.test.js` (`assert.equal(1 + 1, 2)`) pasa con `npm test`.
- [ ] **Step 7: Commit** `chore: esqueleto electron con pruebas`

### Task 2: Spike de impresión en la TM-T20II real

**Files:**
- Create: `app/domain/ticket.js`, `app/main/printer.js`, `app/main/print-spike.js`, `docs/decisiones/0001-metodo-impresion.md`
- Test: `app/domain/ticket.test.js`

**Interfaces:**
- Consumes: el tipo `Ticket` de la tarea 5 (aquí se usa un ticket literal).
- Produces:
  - `renderTicketHtml(ticket: Ticket) -> string` en `domain/ticket.js`.
  - `printTickets(tickets: Ticket[], { deviceName: string }) -> Promise<{ results: { dest: string, ok: boolean, error?: string }[], ms: number }>` en `main/printer.js`.
  - `Ticket = { dest: 'cocina'|'barra', header: { label: string, folio: string, mesero: string, time: string, extra?: string }, items: { qty: number, name: string, notes: string[] }[] }`

- [ ] **Step 1: Write the failing test** `domain/ticket.test.js`

```js
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { renderTicketHtml } from './ticket.js';
const t = { dest: 'barra', header: { label: 'Mesa 5', folio: '0048', mesero: 'Carlos', time: '18:19' },
  items: [{ qty: 2, name: 'Cantarito MED · Don Julio 70', notes: ['sin sal'] }] };
test('ticket con mesa, destino, artículos y notas en mayúsculas', () => {
  const h = renderTicketHtml(t);
  assert.match(h, /MESA 5/); assert.match(h, /BARRA/); assert.match(h, /2x/);
  assert.match(h, /CANTARITO MED · DON JULIO 70/); assert.match(h, /&gt;&gt; SIN SAL/);
  assert.match(h, /width:\s*72mm/);           // área imprimible de 80 mm
});
test('escapa HTML en nombres y notas', () => {
  const h = renderTicketHtml({ ...t, items: [{ qty: 1, name: '<b>x</b>', notes: [] }] });
  assert.doesNotMatch(h, /<b>x<\/b>/);
});
```
- [ ] **Step 2:** Run `npm test`. Expected: FAIL (`renderTicketHtml` no existe).
- [ ] **Step 3:** Implementa `renderTicketHtml`: un documento HTML completo, fuente monoespaciada y `body { width: 72mm; margin: 0 }`. Pasa nombre y notas a mayúsculas con `toLocaleUpperCase('es-MX')`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Implementa `printTickets` con el **método A**: por cada ticket, una `BrowserWindow` oculta que carga el HTML con `data:` y llama a `webContents.print({ silent: true, deviceName, margins: { marginType: 'none' } })`. Imprime los tickets en serie, registra el resultado de cada uno y cierra la ventana después. Al primer fallo, los tickets restantes quedan `ok: false` con `error: 'no_intentado'`.
- [ ] **Step 6:** `main/print-spike.js` (`npm run spike`): lista las impresoras con `webContents.getPrintersAsync()`, imprime un ticket de cocina y uno de barra de prueba, y muestra `ms`.
- [ ] **Step 7: Verificación manual en la laptop del restaurante:**
  - (a) Salen 2 tickets.
  - (b) **Hay corte entre ellos.** Si no, activa "cortar al final de cada documento" en las preferencias del driver de Epson y repite.
  - (c) `ms` ≤ 2000 desde la llamada hasta que empieza a salir el primero.
  - (d) Con la tapa abierta o sin papel, `results[0].ok === false` o el driver lo reporta. Anota qué pasa.
- [ ] **Step 8:** Escribe `docs/decisiones/0001-metodo-impresion.md` con el resultado. Si A falla en corte o tiempo, documenta el **método B**: ESC/POS crudo vía la cola de Windows con el driver normal, sin cambiar a WinUSB. Ese método se implementa en la fase 2.
- [ ] **Step 9: Commit** `feat(impresion): spike TM-T20II y render de ticket`

### Task 3: Dinero y catálogo con IDs estables

**Files:**
- Create: `app/domain/money.js`, `app/domain/catalog.js`, `app/domain/menu-cantaritos.js` (copiado de `comandas/` y exportado como ESM), `app/domain/menu-cocina.js`
- Test: `app/domain/money.test.js`, `app/domain/catalog.test.js`

**Interfaces:**
- Produces:
  - `toCents(pesos: number) -> number`, `fmtMXN(cents: number) -> string`, `ivaBreakdown(totalCents) -> { subtotal: number, iva: number }`
  - `slug(s: string) -> string`
  - `buildCatalog({ kitchen, bar }) -> Product[]` y `byId(catalog) -> Map<string, Product>`
  - `Product = { id: string, name: string, priceCents: number, cat: string, dest: 'cocina'|'barra', available: boolean, group?: string, brand?: string, size?: 'ch'|'med'|'gde'|'shot' }`

- [ ] **Step 1: Write the failing tests**

```js
// money.test.js
assert.equal(toCents(285), 28500); assert.equal(fmtMXN(138500), '$1,385.00');
const { subtotal, iva } = ivaBreakdown(112500); assert.equal(subtotal + iva, 112500); assert.equal(subtotal, 96983);
// catalog.test.js
const cat = buildCatalog({ kitchen: KITCHEN, bar: BAR_MENU }); const m = byId(cat);
assert.equal(m.get('C-tequila-don-julio-70-med').priceCents, 53500);
assert.equal(m.get('C-tequila-don-julio-70-med').name, 'Cantarito MED · Don Julio 70');
assert.equal(m.get('C-whisky-macallan-12-shot').name, 'Shot · Macallan 12');
assert.equal(m.has('C-whisky-macallan-12-ch'), false);           // celda null = no existe
assert.ok(cat.filter((p) => p.cat === 'Cantaritos').every((p) => p.dest === 'barra'));
// Review Focus 1: insertar una marca no cambia los IDs existentes
const bar2 = structuredClone(BAR_MENU); bar2.groups[0].items.unshift({ name: 'Nueva', ch: 100, med: null, gde: null, shot: null });
assert.equal(byId(buildCatalog({ kitchen: KITCHEN, bar: bar2 })).get('C-tequila-don-julio-70-med').priceCents, 53500);
// IDs únicos
assert.equal(new Set(cat.map((p) => p.id)).size, cat.length);
```
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implementa los módulos:
  - `slug`: minúsculas, quita acentos con `normalize('NFD')`, y lo que no sea `[a-z0-9]` se vuelve `-`.
  - Los IDs de cocina conservan `P-0xx`.
  - `menu-cocina.js` lleva los datos de `comandas/data.js`, incluido `DEST_OVERRIDE` de las aguas frescas.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dominio): dinero en centavos y catálogo con ids estables`

### Task 4: Comanda en borrador

**Files:**
- Create: `app/domain/draft.js`
- Test: `app/domain/draft.test.js`

**Interfaces:**
- Consumes: `Product`, `byId` (tarea 3).
- Produces:
  - `emptyDraft(mesero: string) -> Draft`
  - `setTarget(d, target) -> Draft`
  - `addItem(d, pid, catalogMap) -> Draft | { error: 'agotado' }`
  - `changeQty(d, lineId, delta) -> Draft`
  - `toggleNote(d, lineId, note, exclusive: string[][]) -> Draft`
  - `draftTotal(d, catalogMap) -> number`
  - `Draft = { target: null | { kind: 'mesa', n: number } | { kind: 'nombre', name: string } | { kind: 'llevar', name: string }, mesero: string, lines: Line[], nextId: number }`
  - `Line = { id: number, pid: string, qty: number, notes: string[] }`
  - Todas las funciones son inmutables: devuelven un objeto nuevo.

- [ ] **Step 1: Write the failing tests** (con los precios del README)

```js
let d = emptyDraft('Carlos'); d = setTarget(d, { kind: 'mesa', n: 5 });
d = addItem(d, 'P-011', M); d = addItem(d, 'P-011', M);           // Arrachera ×2 → una línea
assert.equal(d.lines.length, 1); assert.equal(d.lines[0].qty, 2);
d = addItem(d, 'C-tequila-jose-cuervo-especial-med', M);
assert.equal(draftTotal(d, M), 28500 * 2 + 26500);
assert.deepEqual(addItem(d, 'P-014', M), { error: 'agotado' });   // Pescado a la talla
d = toggleNote(d, d.lines[0].id, 'término medio', EXCL); d = toggleNote(d, d.lines[0].id, 'tres cuartos', EXCL);
assert.deepEqual(d.lines[0].notes, ['tres cuartos']);              // QA #11: términos excluyentes
const withNote = addItem(d, 'P-011', M);                             // misma pieza con nota → línea nueva sin nota
assert.equal(withNote.lines.filter((l) => l.pid === 'P-011').length, 2);
assert.equal(changeQty(d, d.lines[1].id, -1).lines.length, 1);     // qty 0 elimina la línea
assert.equal(d.mesero, 'Carlos');                                   // QA #13: el dueño se fija al crear
```
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implementa `draft.js`. `EXCL` para Platos fuertes: `[['término rojo', 'término medio', 'tres cuartos', 'bien cocido']]`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dominio): comanda en borrador inmutable`

### Task 5: Ruteo y tickets — `splitByDest` es del usuario

**Files:**
- Create: `app/domain/routing.js`
- Test: `app/domain/routing.test.js`

**Interfaces:**
- Consumes: `Line`, `Draft` (tarea 4), `byId` (tarea 3), `Ticket` (tarea 2).
- Produces:
  - `splitByDest(lines: Line[], catalogMap) -> { cocina: Line[], barra: Line[] }`
  - `buildTickets({ label, folio, mesero, time, lines, catalogMap, order: ['barra', 'cocina'], extra? }) -> Ticket[]` (solo los destinos con líneas, en el orden dado)

- [ ] **Step 1: Write the failing tests** (Claude las escribe; definen el contrato)

```js
const s = splitByDest(lines, M);   // Arrachera, Cantarito MED, Agua de horchata (override → cocina)
assert.deepEqual(s.cocina.map((l) => l.pid), ['P-011', 'P-021']);   // P-021 = Agua de horchata
assert.deepEqual(s.barra.map((l) => l.pid), ['C-tequila-jose-cuervo-especial-med']);
assert.deepEqual(splitByDest([], M), { cocina: [], barra: [] });
const t = buildTickets({ label: 'Mesa 5', folio: '0048', mesero: 'Carlos', time: '18:19', lines, catalogMap: M, order: ['barra', 'cocina'] });
assert.deepEqual(t.map((x) => x.dest), ['barra', 'cocina']);
assert.equal(t[0].items[0].name, 'Cantarito MED · José Cuervo Especial');
assert.equal(buildTickets({ ...args, lines: [cocinaOnly] }).length, 1);  // sin barra → un solo ticket
```
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: TODO(human): el usuario implementa `splitByDest`** en `routing.js`. Claude implementa `buildTickets` encima. El orden `['barra', 'cocina']` es provisional hasta la fase 0, pregunta 7.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dominio): ruteo cocina/barra y armado de tickets`

### Task 6: Cuentas por eventos

**Files:**
- Create: `app/domain/ledger.js`
- Test: `app/domain/ledger.test.js`

**Interfaces:**
- Consumes: `Draft`, `draftTotal` (tarea 4), `byId` (tarea 3).
- Produces:
  - `initialState(folioStart: number) -> State`
  - `decide(state, cmd) -> { events: Event[], undo?: UndoToken } | { error: string }`
  - `apply(state, event) -> State`
  - `replay(events, folioStart) -> State`
  - `State = { version: number, nextFolio: number, accounts: Map<string, Account>, corteCerrado: boolean, seen: Set<string> }`
  - `Account = { folio: string, label: string, mesero: string, openedAt: string, estado: 'abierta'|'pagada', lines: Line[] }`
  - Comandos: `{ type: 'SendDraft', commandId, draft, addTo?: folio, at: ISO }`, `{ type: 'PayAccount', commandId, folio, method, at }`, `{ type: 'CloseCorte', commandId, at }`
  - Eventos: `AccountOpened`, `ItemsSent`, `AccountPaid`, `CorteClosed`. Cada uno lleva `{ id, commandId, version, at, ...datos }`.
  - `UndoToken = { eventIds: string[], version: number }`

- [ ] **Step 1: Write the failing tests**

```js
let s = initialState(48);
const r = decide(s, { type: 'SendDraft', commandId: 'c1', draft: D5, at: T0 });
r.events.forEach((e) => (s = apply(s, e)));
assert.equal(s.accounts.get('0048').label, 'Mesa 5'); assert.equal(s.nextFolio, 49);
// Review Focus 2: doble toque
assert.deepEqual(decide(s, { type: 'SendDraft', commandId: 'c1', draft: D5, at: T0 }).events, []);
// agregar a cuenta abierta: no crea folio nuevo
const r2 = decide(s, { type: 'SendDraft', commandId: 'c2', draft: D_GUAC, addTo: '0048', at: T1 });
r2.events.forEach((e) => (s = apply(s, e))); assert.equal(s.nextFolio, 49);
// QA #3: corte cerrado bloquea envíos
s = apply(s, decide(s, { type: 'PayAccount', commandId: 'c3', folio: '0048', method: 'efectivo', at: T2 }).events[0]);
s = apply(s, decide(s, { type: 'CloseCorte', commandId: 'c4', at: T3 }).events[0]);
assert.deepEqual(decide(s, { type: 'SendDraft', commandId: 'c5', draft: D5, at: T4 }), { error: 'corte_cerrado' });
// CloseCorte con cuentas abiertas → error
// Review Focus 5: replay determinista
assert.deepEqual(replay(ALL_EVENTS, 48), s);
assert.deepEqual(decide(initialState(48), { type: 'SendDraft', commandId: 'x', draft: emptyDraft('Ana'), at: T0 }), { error: 'sin_productos' });
```
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implementa `ledger.js`. Los IDs de evento son `` `${commandId}:${n}` `` (deterministas, sin aleatorios), y la hora llega siempre en el comando. `apply` no muta: copia los `Map`/`Set` que toca.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dominio): cuentas por eventos con idempotencia y corte`

### Task 7: Deshacer con control de versión

**Files:**
- Modify: `app/domain/ledger.js` (comando `Undo`, evento `Undone`)
- Test: `app/domain/undo.test.js`

**Interfaces:**
- Consumes: `decide`/`apply`/`UndoToken` (tarea 6).
- Produces: `decide(state, { type: 'Undo', commandId, token, at })` devuelve `{ events: [Undone] }` o `{ error: 'stale_undo' | 'no_deshacible' }`. `apply(Undone)` revierte exactamente los eventos de `token.eventIds`.

- [ ] **Step 1: Write the failing tests**

```js
// deshacer el pago inmediato → vuelve a 'abierta'
const p = decide(s, { type: 'PayAccount', commandId: 'p1', folio: '0048', method: 'efectivo', at: T });
s = apply(s, p.events[0]); s = apply(s, decide(s, { type: 'Undo', commandId: 'u1', token: p.undo, at: T }).events[0]);
assert.equal(s.accounts.get('0048').estado, 'abierta');
// Review Focus 3 (QA #1, #2, #12): algo pasó en medio → rechazado, el estado no cambia
const p2 = decide(s, { type: 'PayAccount', commandId: 'p2', folio: '0048', method: 'efectivo', at: T }); s = apply(s, p2.events[0]);
s = applyAll(s, decide(s, { type: 'SendDraft', commandId: 's9', draft: D3, at: T }).events);
const before = s; assert.deepEqual(decide(s, { type: 'Undo', commandId: 'u2', token: p2.undo, at: T }), { error: 'stale_undo' });
assert.equal(s, before);
// un envío NO es deshacible (ya salió papel): error 'no_deshacible'
// replay con Undone reproduce el mismo estado
```
(`applyAll(s, evs)` es un helper local de la prueba: `evs.reduce(apply, s)`.)
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implementa `Undo`: es válido solo si `state.version === token.version`. `SendDraft` no devuelve `undo`, porque el papel ya salió: para eso existirá "Cancelar producto" en la fase 4.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Corre también `npm run e2e`: debe seguir en verde.
- [ ] **Step 5: Commit** `feat(dominio): deshacer con control de versión`

---

## Al terminar la fase 1

- `npm test` en verde (unas 30 pruebas de dominio) y `npm run e2e` en verde.
- Decisión de impresión escrita en `docs/decisiones/0001-metodo-impresion.md`, con tiempos medidos en la TM-T20II.
- Siguiente: escribir el plan de la fase 2 (persistencia SQLite y cola de impresión) con lo aprendido en el spike.
