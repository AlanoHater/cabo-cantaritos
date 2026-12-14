import { test } from 'node:test'; import assert from 'node:assert/strict';
import { printInSeries } from './print-series.js';
const T = [{ dest: 'barra' }, { dest: 'cocina' }];

test('imprime en serie y reporta cada ticket', async () => {
  const orden = [];
  const r = await printInSeries(T, async (t) => { orden.push(t.dest); });
  assert.deepEqual(orden, ['barra', 'cocina']);
  assert.deepEqual(r, [{ dest: 'barra', ok: true }, { dest: 'cocina', ok: true }]);
});
// Review Focus 4: se acaba el papel después del primero → se sabe cuál falta
test('al primer fallo, los restantes quedan como no intentados', async () => {
  const r = await printInSeries([...T, { dest: 'barra' }], async (t) => { if (t.dest === 'cocina') throw new Error('sin_papel'); });
  assert.deepEqual(r, [
    { dest: 'barra', ok: true },
    { dest: 'cocina', ok: false, error: 'sin_papel' },
    { dest: 'barra', ok: false, error: 'no_intentado' }
  ]);
});
test('sin tickets no imprime nada', async () => {
  assert.deepEqual(await printInSeries([], async () => { throw new Error('no debe llamarse'); }), []);
});

// Revisión final, Important 3: si el driver no contesta, el ticket queda 'incierto' (no se sabe si salió)
test('un ticket sin respuesta del driver queda incierto y no bloquea', async () => {
  const r = await printInSeries(T, (t) => (t.dest === 'barra' ? new Promise(() => {}) : Promise.resolve()), { timeoutMs: 30 });
  assert.deepEqual(r, [
    { dest: 'barra', ok: false, error: 'incierto' },
    { dest: 'cocina', ok: false, error: 'no_intentado' }
  ]);
});
