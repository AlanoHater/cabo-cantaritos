// Auxiliar de la prueba de "proceso matado": guarda comandos sin parar hasta que el padre lo mata.
import { openStore } from './event-store.js';
import { sendEvents } from './fixtures.js';

const store = openStore(process.argv[2]);
const turnoId = store.openTurno({ folioStart: 1, at: '2026-12-14T19:00:00-06:00' });
let v = 0;
for (let n = 1; ; n++) {
  store.appendCommand({ turnoId, events: sendEvents(n, v) });
  v += 2;
  if (n === 20) process.stdout.write('listo\n');   // el padre espera esta señal antes de matar
}
