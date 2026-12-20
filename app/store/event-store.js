// Almacén de eventos en SQLite (node:sqlite, sin dependencias).
// Regla de la fase 2: todos los eventos de un comando se guardan en UNA transacción,
// y se guardan antes de imprimir. Si algo falla, no queda nada a medias.
import { DatabaseSync } from 'node:sqlite';

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS turnos (
  id INTEGER PRIMARY KEY,
  folio_start INTEGER NOT NULL,
  opened_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY,
  turno_id INTEGER NOT NULL REFERENCES turnos(id),
  id TEXT NOT NULL UNIQUE,
  command_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  type TEXT NOT NULL,
  at TEXT NOT NULL,
  json TEXT NOT NULL,
  UNIQUE (turno_id, version)
);`;

export function openStore(file) {
  const db = new DatabaseSync(file);
  // busy_timeout: si otra conexión escribe (p. ej. el respaldo), espera hasta 5 s en vez de fallar.
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
  db.exec(ESQUEMA);

  const insEvento = db.prepare('INSERT INTO events (turno_id, id, command_id, version, type, at, json) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const selTurno = db.prepare('SELECT json FROM events WHERE turno_id = ? ORDER BY version');
  const selActual = db.prepare('SELECT id, folio_start AS folioStart, opened_at AS openedAt FROM turnos ORDER BY id DESC LIMIT 1');
  const insTurno = db.prepare('INSERT INTO turnos (folio_start, opened_at) VALUES (?, ?)');

  // Ejecuta fn dentro de una transacción; si lanza, revierte todo.
  function enTransaccion(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  const extras = [];   // otras tablas (p. ej. print_jobs) se enganchan aquí para la misma transacción

  return {
    db,
    enTransaccion,
    alGuardarComando(fn) { extras.push(fn); },
    appendCommand({ turnoId, events, jobs = [] }) {
      enTransaccion(function () {
        for (const e of events) insEvento.run(turnoId, e.id, e.commandId, e.version, e.type, e.at, JSON.stringify(e));
        for (const fn of extras) fn({ turnoId, events, jobs });
      });
    },
    loadTurno(turnoId) {
      return selTurno.all(turnoId).map((r) => JSON.parse(r.json));
    },
    currentTurno() {
      const r = selActual.get();
      return r ? { id: r.id, folioStart: r.folioStart, openedAt: r.openedAt } : null;
    },
    openTurno({ folioStart, at, openingEvent }) {
      // Un turno nuevo y su saldo pendiente siempre se guardan juntos.
      return enTransaccion(() => {
        const id = Number(insTurno.run(folioStart, at).lastInsertRowid);
        if (openingEvent) {
          const e = openingEvent;
          insEvento.run(id, e.id, e.commandId, e.version, e.type, e.at, JSON.stringify(e));
        }
        return id;
      });
    },
    // Copia consistente aunque haya escrituras en WAL. La ruta va como literal SQL: se duplican las comillas.
    vacuumInto(file) {
      db.exec(`VACUUM INTO '${String(file).replace(/'/g, "''")}'`);
    },
    pragma(name) {
      return Object.values(db.prepare(`PRAGMA ${name}`).get())[0];
    },
    close() { db.close(); }
  };
}
