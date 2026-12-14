# 0001 · Método de impresión en la TM-T20II

Estado: **pendiente de la prueba física** (2026-12-13). El código del método A está listo; falta correrlo
con la impresora real conectada.

## Contexto
Una sola Epson TM-T20II por USB a la laptop. Cada envío imprime dos tickets seguidos (barra y cocina)
con corte entre ellos. Meta: ≤ 2 s desde Enviar hasta que empieza a salir el primero.

## Método A (implementado): driver de Epson + `webContents.print`
- `app/main/printer.js`: una ventana oculta por ticket, HTML de `domain/ticket.js` (72 mm),
  `print({ silent: true, deviceName, margins: none })`, en serie.
- Al primer fallo, los tickets restantes quedan `ok: false, error: 'no_intentado'` (`domain/print-series.js`).
- `ms` = tiempo hasta que el driver **acepta** el primer ticket. El tiempo hasta que sale papel se cronometra a mano.

## Cómo correr la prueba
1. Conectar la TM-T20II por USB y confirmar que aparece en "Impresoras y escáneres" de Windows.
2. En `app/`: `npm run spike` (o `npm run spike -- --impresora="nombre exacto"`).
3. Anotar abajo:

| Verificación | Resultado |
|---|---|
| (a) Salen 2 tickets | |
| (b) Hay corte entre ellos (si no: preferencias del driver → cortar al final de cada documento) | |
| (c) Segundos desde Enter hasta que empieza a salir papel (meta ≤ 2) | |
| (c') `ms` que reporta el spike | |
| (d) Con la tapa abierta o sin papel: ¿`results[0].ok === false`? ¿Qué reporta el driver? | |

## Decisión
Por escribir con los resultados. Si A falla en corte o tiempo: **método B**, ESC/POS crudo vía la cola de
Windows con el driver normal (sin WinUSB/Zadig), a implementar en la fase 2.
