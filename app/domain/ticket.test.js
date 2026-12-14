import { test } from 'node:test'; import assert from 'node:assert/strict';
import { renderTicketHtml } from './ticket.js';
const t = { dest: 'barra', header: { label: 'Mesa 5', folio: '0048', mesero: 'Carlos', time: '18:19' },
  items: [{ qty: 2, name: 'Cantarito MED · Don Julio 70', notes: ['sin sal'] }] };
test('ticket con mesa, destino, artículos y notas en mayúsculas', () => {
  const h = renderTicketHtml(t);
  assert.match(h, /MESA 5/); assert.match(h, /BARRA/); assert.match(h, /2x/);
  assert.match(h, /CANTARITO MED · DON JULIO 70/); assert.match(h, /&gt;&gt; SIN SAL/);
  assert.match(h, /width:\s*72mm/);           // área imprimible de 80 mm
});
test('escapa HTML en nombres y notas', () => {
  const h = renderTicketHtml({ ...t, items: [{ qty: 1, name: '<b>x</b>', notes: [] }] });
  assert.doesNotMatch(h, /<b>x<\/b>/);
});
