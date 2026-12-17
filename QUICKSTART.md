# Quickstart · Cabo Cantaritos POS

App de comandas de escritorio (Electron) para el restaurante Cabo Cantaritos. Funciona sin internet
e imprime en una Epson TM-T20II por USB. La especificación completa está en [README.md](README.md)
y el plan por fases en [docs/PLAN-MAESTRO.md](docs/PLAN-MAESTRO.md).

![Comanda en tema día](docs/presentacion/capturas/1-comanda-dia.png)

## Requisitos

- Windows 10/11 (la app se desarrolla y prueba ahí; usa la fuente Bahnschrift de Windows).
- [Node.js](https://nodejs.org/) 24 o más reciente y Git.
- Para imprimir de verdad: el driver de Epson para la TM-T20II instalado y la impresora visible en
  "Impresoras y escáneres". Sin impresora puedes usar el modo de prueba (abajo).

## Instalar

```bash
git clone https://github.com/AlanoHater/cabo-cantaritos.git
cd cabo-cantaritos
git checkout fase3-ui-produccion   # la rama más avanzada (ver "Ramas")
cd app
npm install
```

## Correr la app

```bash
npm start
```

Sin impresora conectada, usa la impresora falsa (los tickets salen en la consola):

```powershell
$env:CABO_PRINTER="fake"; npm start      # PowerShell
```
```cmd
set CABO_PRINTER=fake && npm start       :: cmd
```

Solo puede haber una instancia abierta a la vez.

### Variables de entorno

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `CABO_PRINTER` | Nombre exacto de la impresora en Windows, o `fake` para imprimir en consola | Busca la TM-T20 entre las impresoras |
| `CABO_DATA_DIR` | Carpeta de la base SQLite (registro de eventos) | Carpeta de datos de usuario de Electron |
| `CABO_BACKUP_DIR` | Carpeta del respaldo diario | `Documentos\Cabo Cantaritos\respaldos` |
| `CABO_PRINTER_FALLA` | Solo con `fake`: simula que no salió el ticket de ese destino (p. ej. `cocina`) | — |
| `CABO_PRINTER_LENTO` | Solo pruebas: milisegundos de retraso por ticket | — |

## Pruebas

```bash
npm test          # núcleo, almacenamiento, servicio y lógica de pantalla (node:test)
npm run e2e       # flujos completos con Playwright sobre Electron
```

Cierra la app antes de `npm run e2e`: la prueba `smoke` falla si ya hay una instancia abierta.

## Prueba de impresión en la TM-T20II

```bash
npm run spike                                        # usa la impresora detectada
npm run spike -- --impresora="EPSON TM-T20II Receipt" # o una por nombre
```

Anota los resultados en [docs/decisiones/0001-metodo-impresion.md](docs/decisiones/0001-metodo-impresion.md).

## Prototipo de diseño

La carpeta `comandas/` es el prototipo HTML original (sin build). Ábrelo con `npx serve comandas`
o directamente desde `comandas/index.html`.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `app/domain/` | Núcleo en JS puro: dinero en centavos, catálogo, comanda en borrador, cuentas por eventos, deshacer, tickets |
| `app/store/` | SQLite con registro de eventos, cola de impresión y respaldo |
| `app/service/` | Servicio del POS que usa la interfaz por IPC |
| `app/main/` | Proceso principal de Electron e impresión |
| `app/renderer/` | Interfaz: vistas, estilos (temas día y noche) y supuestos del restaurante en `ui-config.js` |
| `app/tests/e2e/` | Pruebas de extremo a extremo |
| `comandas/` | Prototipo de diseño |
| `docs/` | Plan maestro, planes por fase, decisiones y capturas |

## Ramas

Cada fase sale de la anterior; ninguna está fusionada todavía en `main`.

- `main`: prototipo, README y planes.
- `fase1-nucleo-e-impresion`: núcleo de dominio y prueba de impresión.
- `fase2-persistencia-y-robustez`: SQLite, respaldo, cola de impresión y recuperación tras un cierre.
- `fase3-ui-produccion`: interfaz de producción (comanda, cuentas, corte, temas). **Es la rama a usar.**

## Notas

- Todo sale en **un solo ticket de cocina** (cocina y barra comparten la misma impresora).
- Los supuestos que decide el dueño (mesas, meseros, métodos de pago, favoritos, horario del tema
  noche) están en `app/renderer/ui-config.js`.
