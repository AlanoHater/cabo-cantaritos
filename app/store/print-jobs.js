// Trabajos de impresión: un renglón por ticket, con su estado. Se insertan en la MISMA
// transacción que los eventos del comando (gancho alGuardarComando del almacén).
//   pendiente → imprimiendo → impreso | fallido | incierto      (no_intentado si falló el anterior)

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS print_jobs (
  id TEXT PRIMARY KEY,
  turno_id INTEGER NOT NULL,
  command_id TEXT NOT NULL,
  orden INTEGER NOT NULL,
  folio TEXT NOT NULL,
  dest TEXT NOT NULL,
  ticket_json TEXT NOT NULL,
  estado TEXT NOT NULL,
  error TEXT,
  intentos INTEGER NOT NULL DEFAULT 0
);`;

function fila(r) {
  const j = { id: r.id, folio: r.folio, dest: r.dest, ticket: JSON.parse(r.ticket_json), estado: r.estado, intentos: r.intentos };
  if (r.error) j.error = r.error;
  return j;
}

export function instalarPrintJobs(store) {
  const { db } = store;
  db.exec(ESQUEMA);
  const ins = db.prepare('INSERT INTO print_jobs (id, turno_id, command_id, orden, folio, dest, ticket_json, estado, intentos) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)');
  const upd = db.prepare('UPDATE print_jobs SET estado = ?, error = ?, intentos = intentos + ? WHERE id = ?');
  const get = db.prepare('SELECT * FROM print_jobs WHERE id = ?');
  const porComando = db.prepare('SELECT * FROM print_jobs WHERE command_id = ? ORDER BY orden');
  const todos = db.prepare('SELECT * FROM print_jobs ORDER BY rowid');

  store.alGuardarComando(function ({ turnoId, events, jobs }) {
    const commandId = events.length ? events[0].commandId : null;
    jobs.forEach((j, i) => ins.run(j.id, turnoId, commandId, i, j.folio, j.dest, JSON.stringify(j.ticket), 'pendiente'));
  });

  return {
    // intento = 1 cuando el cambio de estado corresponde a un intento nuevo de imprimir
    updateJob(id, estado, { error = null, intento = 0 } = {}) { upd.run(estado, error, intento, id); },
    getJob(id) { const r = get.get(id); return r ? fila(r) : null; },
    jobsByCommand(commandId) { return porComando.all(commandId).map(fila); },
    jobsByEstado(estados) { return todos.all().map(fila).filter((j) => estados.includes(j.estado)); }
  };
}
