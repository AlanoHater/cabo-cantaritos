import { test, expect } from '@playwright/test';
import { abrir } from './helpers.js';

test('riel, tema día/noche y foco que no se pierde', async () => {
  const { app, w } = await abrir();
  for (const n of ['Comanda', 'Cuentas', 'Corte']) await expect(w.getByRole('button', { name: n, exact: true })).toBeVisible();
  const antes = await w.evaluate(() => document.documentElement.dataset.theme);
  await w.locator('[data-act="theme"]').click();
  const despues = await w.evaluate(() => document.documentElement.dataset.theme);
  expect([antes, despues].sort()).toEqual(['day', 'night']);
  // QA 7: activar con teclado deja el foco en el mismo control tras re-dibujar
  await w.getByRole('button', { name: 'Alimentos y sin alcohol', exact: true }).focus();
  await w.keyboard.press('Enter');
  await expect(w.getByRole('button', { name: 'Alimentos y sin alcohol', exact: true })).toBeFocused();
  await expect(w.getByRole('button', { name: 'Comida y snacks', exact: true })).toBeVisible();   // tarjetas, aún sin platillos
  await expect(w.getByRole('button', { name: /^Guacamole/ })).toHaveCount(0);
  await app.close();
});
