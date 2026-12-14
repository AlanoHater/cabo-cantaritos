import { test } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { openStore } from '../store/event-store.js';
import { sendEvents } from '../store/fixtures.js';
import { createPosService } from './pos-service.js';
import { apply, initialState } from '../domain/ledger.js';

// Review Focus 5: un día largo no debe hacer lento el arranque (meta total ≤ 5 s).
test('boot con 5000 comandos tarda menos de 1 s y da el mismo estado que replay', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cabo-perf-')), 'cabo.sqlite');
  const s = openStore(file); const t = s.openTurno({ folioStart: 1, at: '2026-12-14T12:00:00-06:00' });
  const evs = []; for (let n = 1; n <= 5000; n++) evs.push(...sendEvents(n, (n - 1) * 2));
  s.appendCommand({ turnoId: t, events: evs });   // una sola transacción para que el armado sea rápido
  s.close();
  const store = openStore(file);
  const svc = createPosService({ store, catalogMap: new Map(), printOne: async () => {}, clock: () => '2026-12-14T23:00:00-06:00' });
  const t0 = performance.now();
  const { state } = svc.boot();
  const ms = performance.now() - t0;
  assert.ok(ms < 1000, `boot tardó ${Math.round(ms)} ms`);
  assert.equal(state.accounts.size, 5000);
  // el camino rápido de replay da lo mismo que aplicar evento por evento sin mutar
  assert.deepEqual(state, store.loadTurno(t).reduce(apply, initialState(1)));
  store.close();
});
