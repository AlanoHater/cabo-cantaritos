import { test } from 'node:test'; import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './event-store.js';
import { sendEvents } from './fixtures.js';
import { replay } from '../domain/ledger.js';

const AT = '2026-12-14T19:00:00-06:00';
const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cabo-')), 'cabo.sqlite');

test('guarda y recupera los eventos de un comando', () => {
  const s = openStore(':memory:'); const t = s.openTurno({ folioStart: 1, at: AT });
  const evs = sendEvents(1, 0);
  s.appendCommand({ turnoId: t, events: evs });
  assert.deepEqual(s.loadTurno(t), evs);
  s.close();
});

test('un comando con versión repetida no deja nada a medias', () => {
  const s = openStore(':memory:'); const t = s.openTurno({ folioStart: 1, at: AT });
  const [a, b] = sendEvents(1, 0);
  assert.throws(() => s.appendCommand({ turnoId: t, events: [a, { ...b, version: a.version }] }));
  assert.deepEqual(s.loadTurno(t), []);
  s.close();
});

test('turnos', () => {
  const s = openStore(':memory:');
  assert.equal(s.currentTurno(), null);
  const id = s.openTurno({ folioStart: 48, at: AT });
  assert.deepEqual(s.currentTurno(), { id: 1, folioStart: 48, openedAt: AT });
  assert.equal(id, 1);
  assert.equal(s.openTurno({ folioStart: 60, at: AT }), 2);
  assert.equal(s.currentTurno().folioStart, 60);
  s.close();
});

test('modo WAL en archivo', () => {
  const s = openStore(tmpFile());
  assert.equal(s.pragma('journal_mode'), 'wal');
  s.close();
});

// Review Focus 3: la app muere a mitad de una escritura
test('un proceso matado a mitad no deja comandos incompletos', async () => {
  const file = tmpFile();
  const child = spawn(process.execPath, [fileURLToPath(new URL('./crash-child.js', import.meta.url)), file], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    child.stdout.on('data', function () { setTimeout(() => child.kill('SIGKILL'), 50); });
    child.on('exit', resolve); child.on('error', reject);
  });
  const s = openStore(file);
  const evs = s.loadTurno(s.currentTurno().id);
  assert.ok(evs.length >= 40, `se guardaron ${evs.length} eventos`);
  assert.equal(evs.length % 2, 0);
  assert.doesNotThrow(() => replay(evs, 1));
  s.close();
});

// Revisión final, Important 6: dos conexiones a la vez esperan en vez de fallar con "database is locked"
test('busy_timeout configurado', () => {
  const s = openStore(tmpFile());
  assert.ok(s.pragma('busy_timeout') >= 5000);
  s.close();
});
