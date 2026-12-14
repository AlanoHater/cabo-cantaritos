# Plan maestro · App de comandas Cabo Cantaritos (Electron)

> Spec: `README.md` (decisiones de diseño, bugs del QA, hardware, sistema actual).
> Fecha: 2026-12-13. Cada fase tiene su propio plan detallado en `docs/superpowers/plans/`,
> que se escribe **cuando la fase anterior y su punto de decisión están cerrados**.

## Objetivo

Reemplazar el POS actual del restaurante por una app de escritorio **offline** en la laptop ASUS que ya
usan, imprimiendo en su **única Epson TM-T20II por USB**, con la experiencia del prototipo: **mínimo de
toques, calma visual, deshacer en lugar de confirmar**.

## Metas de velocidad y eficacia (medibles)

| Meta | Valor | Cómo se mide |
|---|---|---|
| Respuesta visual a un toque | ≤ 100 ms | `performance.now()` alrededor de la acción, en la laptop real |
| Enviar → empieza a salir el ticket | ≤ 2 s | Cronómetro en la impresora real (fase 1) |
| Arranque en frío hasta poder tomar una comanda | ≤ 5 s | Desde el doble clic al icono |
| Nada enviado se pierde por apagón o cierre | 0 pérdidas | Prueba de corte de energía (fase 2): el evento se guarda **antes** de imprimir |
| Toques por pedido típico | Igual o menos que el sistema actual | Cronometrar 10 pedidos reales en ambos sistemas (fase 6) |
| Llamadas de red | 0 | Sin dependencias en línea; funciona sin internet |

Eficacia de desarrollo:
- El núcleo (dinero, comandas, cuentas, ruteo, deshacer) es **JS puro probado con `node:test`**, sin dependencias.
- La UI es delgada.
- Las dependencias se limitan a Electron, el empaquetador, SQLite y Playwright (solo para desarrollo).

## Arquitectura en una frase

**Registro de eventos.** Cada acción (enviar, pagar, cancelar, descontar…) se valida con
`decide(state, comando)` y produce eventos; el estado se obtiene con `apply`/`replay`. Esto da tres cosas
a la vez:
- **Deshacer seguro**: un evento compensatorio con control de versión, que elimina la clase de bugs 1, 2 y 12 del QA.
- **Bitácora** de cancelaciones y descuentos, que el dueño querrá auditar.
- **Recuperación** tras un apagón: se reproducen los eventos del día.

## Fases y puntos de decisión

### Fase 0 · Decisiones del dueño (bloquea fases 3–5) — sin código
Preguntas a responder (ver README §7 y §4b):
1. ¿Cuentas por **nombre** o por **mesa**? ¿O ambas, con mesa opcional?
2. ¿Kiosco compartido o uno por mesero? ¿Qué hace el mesero al cambiar de turno?
3. ¿Métodos de pago que se registran? ¿Propinas?
4. ¿**PIN de encargado** para descuento, cancelación, corte y catálogo? ¿Quién lo tiene?
5. ¿Cancelar producto ya enviado imprime un aviso "CANCELADO" en cocina o barra?
6. ¿Qué es "Cobro rápido" en su operación? ¿Cómo quieren la **merma**?
7. ¿Se imprime primero barra o cocina? ¿Quién lleva el ticket de barra?
8. ¿La laptop es táctil o se usa con mouse o touchpad?
9. **Lista oficial de precios** de licores (la foto tiene ~6 tequilas ilegibles).

**Salida:** respuestas anotadas en el README §7.

### Fase 1 · Cimientos + riesgo de impresión + núcleo de dominio ← plan detallado listo
- Electron que arranca, `git init` propio, pruebas.
- **Spike de impresión en la TM-T20II real**: dos tickets con corte entre ellos y su tiempo medido.
  Es el mayor riesgo técnico, por eso va primero.
- Núcleo: dinero en centavos, catálogo con IDs estables, comanda en borrador, ruteo (`splitByDest` es
  **tuyo**), cuentas con eventos y deshacer con versión.
- **Salida:** `npm test` en verde, tickets físicos impresos en ≤ 2 s y decisión de método de impresión escrita.

### Fase 2 · Persistencia y robustez
- SQLite (modo WAL) con tabla de eventos; el evento se guarda **antes** de imprimir.
- **Todos los eventos de un comando se guardan en una sola transacción** (`apply` ya rechaza huecos de versión).
- Congelar `priceCents` y nombre en `ItemsSent`, y validar los `pid` contra el catálogo antes de emitir eventos.
- Un ticket `incierto` (el driver no contestó) no se reintenta solo: se ofrece reimprimir con aviso.
- Reproducción de eventos al arrancar.
- Respaldo diario automático a otra carpeta.
- Cola de impresión con estado por ticket: si falla el segundo ticket, se reintenta **solo ese**.
- **Salida:** prueba de corte de energía a mitad del servicio sin pérdida; prueba de papel agotado entre tickets.

### Fase 3 · UI de producción (porta el prototipo)
- Pasar `comandas/` a módulos sobre el núcleo.
- **Corregir los 20 hallazgos del QA**: varios desaparecen solos con el nuevo modelo de deshacer.
- Teclado, mouse y foco que no se pierde.
- **El commandId de Enviar sale del borrador** (un id fijo al crear la comanda), no de cada toque: así el doble toque es idempotente. Debe ser **único entre turnos** (`crypto.randomUUID()`): los ids de evento y de ticket son únicos en toda la base.
- La UI no manda `at`: el servicio pone la hora (hoy acepta la del comando).
- Mostrar `pos.boot().pendientes` al abrir y tras recargar; botón "abrir turno" tras el corte (`pos.openTurno`).
- Temas día/noche.
- Selección de cuenta según la decisión 1 de la fase 0.
- **Salida:** pruebas E2E con Playwright sobre Electron, para los flujos de la §5 del README y el QA.

### Fase 4 · Funciones del sistema actual
Editar cuenta, cambiar mesero, **dividir**, **juntar**, **descuento** y **cancelar producto** (con PIN y
motivo, según fase 0), **cobro rápido** y **merma** como registro propio, no como "mesa".
- **Salida:** cada función con prueba de dominio y E2E, y sus eventos en la bitácora.

### Fase 5 · Corte y catálogo reales
- Corte calculado de los eventos: ventas por método de pago, cancelaciones, descuentos y merma.
- Catálogo editable, incluido el menú de licores; un producto editado no cambia el historial.
- Exportar CSV.
- **Salida:** el corte coincide al centavo con una suma manual de un día de prueba.

### Fase 6 · Piloto e instalación
- Instalador para Windows.
- **1–2 días en paralelo con el sistema actual**, comparando cortes.
- Cronometrar los pedidos y recoger comentarios de los meseros.
- **Salida:** el dueño decide el cambio definitivo.

## Riesgos principales

| Riesgo | Mitigación |
|---|---|
| La impresión silenciosa no corta entre tickets o es lenta | Spike en fase 1; respaldo con ESC/POS crudo vía la cola de Windows. **No** reemplazar el driver USB |
| Apagón a mitad del servicio | Evento persistido antes de imprimir (fase 2) |
| El menú cambia y rompe el historial | IDs de producto por *slug* de marca, no por posición (fase 1) |
| Los meseros no adoptan la app | Piloto en paralelo y cronometrado (fase 6); decisiones de fase 0 tomadas con ellos |
| Desviarse de la tesis del usuario | Fases cortas con salida clara; el usuario decide cuándo seguir |

## Cómo se ejecuta

- **Nativo** (una sesión implementa y un revisor al final), por la memoria "no gastar límite con
  subagentes". Nada de flotas de agentes sin pedirlo.
- **No hacer commit en el repo del Escritorio**: el proyecto tiene su propio `git init` (fase 1, tarea 1).
