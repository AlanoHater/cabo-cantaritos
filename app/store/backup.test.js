import { test } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { openStore } from './event-store.js';
import { backupDaily } from './backup.js';
import { sendEvents } from './fixtures.js';

const AT = '2026-12-14T19:00:00-06:00';
const tmpDir = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));

test('crea el respaldo del día una sola vez y se puede abrir', () => {
  const s = openStore(path.join(tmpDir('cabo-db-'), 'cabo.sqlite'));
  const t = s.openTurno({ folioStart: 1, at: AT });
  s.appendCommand({ turnoId: t, events: sendEvents(1, 0) });
  const dir = path.join(tmpDir('cabo-bk-'), "respaldos de O'Hara");   // carpeta inexistente y con comilla
  const r1 = backupDaily(s, dir, '2026-12-14');
  assert.equal(r1.created, true); assert.equal(path.basename(r1.file), 'cabo-2026-12-14.sqlite');
  assert.equal(backupDaily(s, dir, '2026-12-14').created, false);
  const b = openStore(r1.file);
  assert.deepEqual(b.loadTurno(t), s.loadTurno(t));
  b.close(); s.close();
});

test('conserva solo los últimos 30 respaldos', () => {
  const s = openStore(':memory:'); s.openTurno({ folioStart: 1, at: AT });
  const dir = tmpDir('cabo-bk-');
  for (let d = 1; d <= 31; d++) fs.writeFileSync(path.join(dir, `cabo-2026-11-${String(d).padStart(2, '0')}.sqlite`), '');
  fs.writeFileSync(path.join(dir, 'otra-cosa.txt'), '');            // lo que no es respaldo no se toca
  backupDaily(s, dir, '2026-12-14');
  const quedan = fs.readdirSync(dir).filter((f) => f.startsWith('cabo-')).sort();
  assert.equal(quedan.length, 30);
  assert.equal(quedan[0], 'cabo-2026-11-03.sqlite'); assert.equal(quedan.at(-1), 'cabo-2026-12-14.sqlite');
  assert.ok(fs.existsSync(path.join(dir, 'otra-cosa.txt')));
  s.close();
});

// Revisión final, Important 1 y 2: el respaldo del corte reemplaza al de la mañana, vía archivo temporal
test('force reemplaza el respaldo del día con lo más reciente y no deja temporales', () => {
  const s = openStore(':memory:'); const t = s.openTurno({ folioStart: 1, at: AT });
  const dir = tmpDir('cabo-bk-');
  backupDaily(s, dir, '2026-12-14');                                  // arranque: base casi vacía
  s.appendCommand({ turnoId: t, events: sendEvents(1, 0) });          // ventas del día
  assert.equal(backupDaily(s, dir, '2026-12-14', 30, { force: true }).created, true);
  const b = openStore(path.join(dir, 'cabo-2026-12-14.sqlite'));
  assert.equal(b.loadTurno(t).length, 2);
  b.close(); s.close();
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')), []);
});
