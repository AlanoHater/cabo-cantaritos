import { test } from 'node:test'; import assert from 'node:assert/strict';
import { toCents, fmtMXN, ivaBreakdown } from './money.js';
test('pesos a centavos y formato MXN', () => {
  assert.equal(toCents(285), 28500); assert.equal(fmtMXN(138500), '$1,385.00');
  assert.equal(toCents(0.1 + 0.2), 30);            // sin errores de coma flotante
  assert.equal(fmtMXN(0), '$0.00'); assert.equal(fmtMXN(5), '$0.05');
});
test('desglose de IVA incluido', () => {
  const { subtotal, iva } = ivaBreakdown(112500); assert.equal(subtotal + iva, 112500); assert.equal(subtotal, 96983);
});
