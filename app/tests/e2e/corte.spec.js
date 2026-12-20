import { test, expect } from '@playwright/test';
import { abrir, enviar, estado, COMIDA } from './helpers.js';

test('corte: no cierra con abiertas, cierra al cobrar y abre turno nuevo', async () => {
  const { app, w } = await abrir();
  await enviar(w, 3, COMIDA, 'Guacamole');
  await w.getByRole('button', { name: 'Corte', exact: true }).click();
  await expect(w.locator('.notice.pend')).toContainText('Mesa 3');
  await expect(w.getByRole('button', { name: /^Cerrar corte/ })).toBeDisabled();
  await w.getByRole('button', { name: 'Ver por cobrar' }).click();
  await w.getByRole('button', { name: /^Cobrar · / }).click();
  await w.getByRole('button', { name: 'Efectivo', exact: true }).click();
  await w.getByRole('button', { name: 'Corte', exact: true }).click();
  await expect(w.locator('.kpi.hero')).toContainText('$120.00');
  await expect(w.locator('.metodos')).toContainText('Efectivo');
  await w.getByRole('button', { name: /^Cerrar corte/ }).click();
  await w.getByRole('button', { name: 'Sí, cerrar corte' }).click();
  await expect(w.locator('.notice.ok')).toContainText('Corte cerrado');
  expect((await estado(w)).corteCerrado).toBe(true);
  await w.getByRole('button', { name: 'Abrir turno nuevo' }).click();
  await w.getByRole('button', { name: 'Cuentas', exact: true }).click();
  await expect(w.getByRole('button', { name: /^Por cobrar/ })).toContainText('0');
  await enviar(w, 4, COMIDA, 'Nachos naturales');
  const s = await estado(w);
  expect(s.accounts.map((a) => a.folio)).toEqual(['0002']);
  await app.close();
});
