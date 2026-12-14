# Fase 2 · Persistencia y robustez — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que nada enviado se pierda si se va la luz o se cierra la app, que el día se reconstruya al arrancar, que haya un respaldo diario, y que si falla un ticket se reimprima solo ese.

**Architecture:** Un servicio (`app/service/pos-service.js`, Node puro y sin Electron) une el núcleo de la fase 1 con un almacén SQLite (`app/store/`). Cada comando se valida con `decide`, sus eventos y sus trabajos de impresión se guardan **en una sola transacción, antes de imprimir**, y solo después se aplica e imprime. La impresora se inyecta, así que todo se prueba con `node:test` y una impresora falsa. Electron solo conecta el servicio por IPC.

**Tech Stack:** `node:sqlite` (`DatabaseSync`), incluido en Node 24 y en Electron 45 (Node 24.23, SQLite 3.54.1, comprobado el 2026-12-14). **Cero dependencias nuevas.** `node:test` y `@playwright/test` (`_electron`) para pruebas.

**Spec:** `README.md`, `docs/PLAN-MAESTRO.md` (fase 2 y metas) y el plan de la fase 1 (interfaces de `domain/`).

## Global Constraints

- Todo lo de la fase 1 sigue vigente: español es-MX, centavos enteros, offline, una sola TM-T20II, `splitByDest` es de Alan.
- **El evento se guarda antes de imprimir.** Ningún ticket sale de un comando que no esté en disco.
- **Todos los eventos y trabajos de impresión de un comando se guardan en una sola transacción.**
- SQLite en modo WAL con `synchronous = FULL`.
- `apply` sigue sin leer la hora ni azar. La hora llega en el comando; el servicio recibe un `clock` inyectado.
- Un ticket `incierto` nunca se reimprime solo: hace falta una acción explícita (`retryJob`).
- El método de impresión B (ESC/POS) depende del spike de la TM-T20II y **no** entra en este plan.
- Sin subagentes salvo un revisor al final.

## Review Focus

1. **Se va la luz justo después de guardar y antes de imprimir** → al arrancar, el trabajo aparece pendiente o incierto, no se pierde ni se imprime dos veces solo. Prueba en la tarea 3.
2. **Se acaba el papel después del ticket de barra** → cocina queda `fallido` o `no_intentado`; `retryJob` imprime solo ese. Prueba en la tarea 3.
3. **La app muere a mitad de una escritura** → no queda un comando a medias en el registro (proceso matado). Prueba en la tarea 1.
4. **El dueño cambia un precio con cuentas abiertas** → lo ya enviado conserva su precio. Prueba en la tarea 2.
5. **Arranque con miles de eventos** (un día largo) → el replay tarda menos de 1 s, para la meta de arranque ≤ 5 s. Prueba en la tarea 4.

---

### Task 1: Almacén de eventos en SQLite

**Files:**
- Create: `app/store/event-store.js`
- Test: `app/store/event-store.test.js`, `app/store/crash-child.js` (auxiliar de la prueba)
- Modify: `app/package.json` (script `test` → `node --test "domain/**/*.test.js" "store/**/*.test.js" "service/**/*.test.js"`)

**Interfaces:**
- Produces:
  - `openStore(file: string) -> Store` (crea el esquema si no existe; `':memory:'` vale para pruebas)
  - `Store.appendCommand({ turnoId: number, events: Event[], jobs?: PrintJob[] }) -> void` — una transacción; si algo falla, no se guarda nada.
  - `Store.loadTurno(turnoId) -> Event[]` en orden de versión.
  - `Store.currentTurno() -> { id, folioStart, openedAt } | null` (el último) y `Store.openTurno({ folioStart, at }) -> number`.
  - `Store.close()`
- Esquema: `turnos(id INTEGER PK, folio_start INTEGER, opened_at TEXT)`, `events(seq INTEGER PK, turno_id INTEGER, id TEXT UNIQUE, command_id TEXT, version INTEGER, type TEXT, at TEXT, json TEXT, UNIQUE(turno_id, version))`, `print_jobs` (tarea 3).

- [ ] **Step 1: Write the failing tests** `event-store.test.js`
  - `guarda y recupera los eventos de un comando`: `appendCommand` con los dos eventos de un `SendDraft`; `loadTurno` devuelve lo mismo (`deepEqual`).
  - `un comando con versión repetida no deja nada a medias`: `appendCommand` con `[evA(v1), evB(v1)]` lanza error y `loadTurno` sigue vacío.
  - `turnos`: `currentTurno()` es `null` en una base nueva; tras `openTurno({ folioStart: 48, at })` devuelve `{ id: 1, folioStart: 48, openedAt: at }`.
  - `modo WAL`: `PRAGMA journal_mode` da `wal` en un archivo temporal.
  - **Review Focus 3** `un proceso matado a mitad no deja comandos incompletos`: `crash-child.js` abre un archivo, guarda 200 comandos de dos eventos y se mata con `process.kill(process.pid, 'SIGKILL')` desde un `setImmediate` a la mitad; el padre reabre y comprueba que el número de eventos es par y que `replay` no lanza.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL (`event-store.js` no existe).
- [ ] **Step 3:** Implementa con `DatabaseSync`, `PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;`, y `BEGIN IMMEDIATE … COMMIT` con `ROLLBACK` en el `catch`. Guarda el evento completo en `json`; `loadTurno` hace `JSON.parse`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS (salvo las 6 de `splitByDest` si aún no están).
- [ ] **Step 5: Commit** `feat(store): registro de eventos en sqlite con transacción por comando`

### Task 2: Precio congelado y productos validados al enviar

**Files:**
- Modify: `app/domain/ledger.js`, `app/domain/ledger.test.js`, `app/domain/undo.test.js`

**Interfaces:**
- Consumes: `byId` (fase 1).
- Produces: `decide(state, cmd, ctx: { catalogMap })`. `SendDraft` exige `ctx.catalogMap`; cada línea de `ItemsSent` lleva `{ draftLineId, pid, qty, notes, name, priceCents }` y la línea de la cuenta conserva `name` y `priceCents`. Nuevo: `accountTotal(account) -> number` (centavos).

- [ ] **Step 1: Write the failing tests** (en `ledger.test.js`; las pruebas existentes pasan `{ catalogMap: M }` como tercer argumento)
  - **Review Focus 4** `un cambio de precio no altera lo enviado`: enviar Arrachera con `M`; construir `M2` con Arrachera a 30000; `replay` sigue dando `accountTotal === 28500`.
  - `producto desconocido o agotado se rechaza`: `SendDraft` con un `pid` inexistente → `{ error: 'producto_desconocido' }`; con `P-014` → `{ error: 'agotado' }`.
  - `SendDraft sin catálogo es inválido` → `{ error: 'comando_invalido' }`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implementa. `accountTotal` suma `priceCents * qty` de las líneas.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dominio): precio congelado al enviar y productos validados`

### Task 3: Servicio del POS y cola de impresión por ticket

**Files:**
- Create: `app/service/pos-service.js`, `app/store/print-jobs.js`
- Modify: `app/store/event-store.js` (tabla `print_jobs`)
- Test: `app/service/pos-service.test.js`

**Interfaces:**
- Consumes: Task 1 `Store`, Task 2 `decide(state, cmd, ctx)`, fase 1 `buildTickets`, `printInSeries`.
- Produces:
  - `createPosService({ store, catalogMap, printOne: (ticket) => Promise<void>, clock: () => string, folioStart = 1, order = ['barra', 'cocina'], buildTickets = routing.buildTickets }) -> Service`
  - `buildTickets` se inyecta para que las pruebas del servicio no dependan de `splitByDest` (TODO de Alan): usan un armador falso que da un ticket de barra y uno de cocina.
  - `Service.boot() -> { state, pendientes: Job[] }` — abre el turno si no hay; reconstruye con `replay`; marca `imprimiendo → incierto`.
  - `Service.execute(cmd) -> Promise<{ ok: true, events, undo?, jobs: Job[] } | { error }>` — `cmd` sin `at`: el servicio pone `at = clock()`.
  - `Service.retryJob(jobId) -> Promise<Job>`
  - `Service.state() -> State`, `Service.openTurno() -> { error } | { ok: true }` (solo si el corte del turno actual está cerrado)
  - `Job = { id: string /* `${commandId}:${dest}` */, folio, dest, ticket: Ticket, estado: 'pendiente'|'imprimiendo'|'impreso'|'fallido'|'incierto'|'no_intentado', error?: string, intentos: number }`
- Orden en `execute(SendDraft)`: `decide` → `store.appendCommand({ events, jobs (pendiente) })` → `apply` → para cada job en serie: `imprimiendo` (guardado) → `printOne` → `impreso` / `fallido` / `incierto`; tras el primer fallo, los restantes `no_intentado`.

- [ ] **Step 1: Write the failing tests** (impresora falsa que registra los tickets y puede fallar por destino)
  - `enviar guarda antes de imprimir`: la impresora falsa, al ser llamada, lee `store.loadTurno` y ve los eventos ya guardados.
  - `doble toque: un solo juego de tickets` (mismo `commandId` dos veces → la impresora se llama 2 veces en total, no 4).
  - **Review Focus 2** `sin papel tras barra: solo se reimprime cocina`: la falsa falla en `cocina`; jobs `impreso` y `fallido`; `retryJob('c1:cocina')` con la falsa ya sana → `impreso`, y la impresora recibió `['barra', 'cocina', 'cocina']`.
  - **Review Focus 1** `apagón entre guardar e imprimir`: un servicio cuya falsa nunca responde se abandona; un servicio nuevo sobre el mismo archivo hace `boot()` y devuelve el job como `incierto` (estaba `imprimiendo`) o `pendiente`, y `state()` tiene la cuenta. `boot()` no imprime nada solo.
  - `corte cerrado: openTurno abre un turno nuevo con el folio que sigue` (el folio no se reinicia).
  - `error de decide no guarda nada` (`sin_productos` → `loadTurno` sin cambios, impresora sin llamadas).
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implementa `print-jobs.js` (`insertJobs` dentro de la transacción de `appendCommand`, `updateJob`, `jobsByEstado`) y `pos-service.js`. Usa `printInSeries` con un `printOne` que actualiza el estado del job antes y después.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(servicio): eventos antes de imprimir y reimpresión solo del ticket faltante`

### Task 4: Respaldo diario y rendimiento del arranque

**Files:**
- Create: `app/store/backup.js`
- Test: `app/store/backup.test.js`, `app/service/boot-perf.test.js`

**Interfaces:**
- Consumes: Task 1 `Store`.
- Produces: `backupDaily(store, dir: string, today: string /* YYYY-MM-DD */, keep = 30) -> { file: string, created: boolean }`. Escribe `cabo-YYYY-MM-DD.sqlite` con `VACUUM INTO`; si ya existe el de hoy no hace nada; borra los más viejos que `keep`. Agrega `Store.vacuumInto(file)`.

- [ ] **Step 1: Write the failing tests**
  - `crea el respaldo del día una sola vez`; el respaldo se abre con `openStore` y tiene los mismos eventos.
  - `conserva solo los últimos 30` (crea 32 archivos falsos `cabo-2026-11-0X.sqlite`…).
  - **Review Focus 5** `boot con 5000 comandos tarda menos de 1 s` (`performance.now()` alrededor de `boot()`).
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implementa. Si el boot no cumple, optimiza `apply`/`replay` (p. ej. un `replayMut` interno que no copie `Map`/`Set` en cada evento) sin cambiar el resultado: `deepEqual` con el `replay` puro.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(store): respaldo diario y arranque rápido`

### Task 5: Conectar el servicio en Electron

**Files:**
- Modify: `app/main/main.js`, `app/preload.cjs`, `app/main/printer.js` (exporta `printOneTicket(ticket, deviceName)`)
- Create: `app/main/config.js`
- Test: `app/tests/e2e/persistencia.spec.js`

**Interfaces:**
- Consumes: Task 3 `createPosService`, Task 4 `backupDaily`.
- Produces:
  - IPC `pos:execute(cmd)`, `pos:state()` (devuelve cuentas como arreglo, porque `Map` no cruza el IPC), `pos:retry(jobId)`, `pos:boot()`.
  - `window.pos = { execute, state, retry, boot }` en el preload.
  - `config.js`: `dataDir` = `process.env.CABO_DATA_DIR` o `app.getPath('userData')`; `backupDir` = `CABO_BACKUP_DIR` o `Documentos/Cabo Cantaritos/respaldos`; `printer` = `CABO_PRINTER` (`fake` usa una impresora falsa que imprime en consola) o el nombre de la TM-T20II.
- Al arrancar: `boot()`, y `backupDaily` del día. Tras un `CloseCorte` correcto: `backupDaily` también.

- [ ] **Step 1: Write the failing test** `persistencia.spec.js`: lanza con `CABO_DATA_DIR` temporal y `CABO_PRINTER=fake`; `execute` de un `SendDraft` desde la ventana; **mata el proceso** (`app.process().kill()`); relanza con el mismo directorio; `state()` tiene la cuenta `0001` y existe el respaldo del día.
- [ ] **Step 2:** Run `npm run e2e`. Expected: FAIL.
- [ ] **Step 3:** Implementa.
- [ ] **Step 4:** Run `npm test` y `npm run e2e`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(electron): servicio del pos por ipc con persistencia y respaldo`

---

## Al terminar la fase 2

- `npm test` y `npm run e2e` en verde (salvo `splitByDest` si Alan aún no la implementa).
- Probado en software: proceso matado, apagón entre guardar e imprimir, papel agotado entre tickets.
- Pendiente en hardware: repetir "papel agotado" y "apagón" con la TM-T20II real, junto con el spike de la fase 1.
- Siguiente: fase 3 (UI), que necesita las decisiones de la fase 0.
