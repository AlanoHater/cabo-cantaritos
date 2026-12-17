import { test, expect } from '@playwright/test';
import { abrir, estado } from './helpers.js';

// Contraste WCAG entre el texto y el fondo de un elemento.
function contraste(el) {
  const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const cs = getComputedStyle(el); const a = lum(rgb(cs.color)), b = lum(rgb(cs.backgroundColor));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('comanda completa: mesa, notas excluyentes, cantarito y enviar', async () => {
  const { app, w } = await abrir();
  await w.locator('.who-btn').click();
  await w.getByRole('button', { name: 'Mesa 5', exact: true }).click();
  await w.getByRole('button', { name: 'Platos fuertes', exact: true }).click();
  await w.getByRole('button', { name: /^Arrachera/ }).click();
  await w.getByRole('button', { name: 'Nota para Arrachera' }).click();
  await w.getByRole('button', { name: 'término medio' }).click();
  await w.getByRole('button', { name: 'bien cocido' }).click();   // QA 11: excluye "término medio"
  await expect(w.locator('.line .nt')).toHaveText('↳ bien cocido');
  await expect(w.getByRole('textbox', { name: /nota/i })).toHaveCount(0);
  await w.getByRole('button', { name: 'Escribir otra nota' }).click();
  await expect(w.getByRole('textbox', { name: 'Otra nota para Arrachera' })).toBeFocused();   // QA 8
  await w.keyboard.press('Escape');
  await w.getByRole('button', { name: 'Cantaritos', exact: true }).click();
  await w.getByRole('button', { name: 'MED Don Julio 70' }).click();
  await w.getByRole('button', { name: /^Enviar · Mesa 5/ }).dblclick();   // doble toque
  await expect(w.locator('.who-btn')).toContainText('Elige mesa');           // nada peligroso se hereda
  const s = await estado(w);
  expect(s.accounts.length).toBe(1);
  expect(s.accounts[0].lines.map((l) => [l.pid, l.notes])).toEqual([['P-011', ['bien cocido']], ['C-tequila-don-julio-70-med', []]]);
  // Un solo destino: el detalle de la cuenta no marca nada como "Barra".
  await w.getByRole('button', { name: 'Cuentas', exact: true }).click();
  await expect(w.locator('.detail')).toContainText('Don Julio 70');
  await expect(w.locator('.detail')).not.toContainText('Barra');
  await app.close();
});

test('deshacer un quitar caduca al enviar; para llevar muestra el nombre', async () => {
  const { app, w } = await abrir();
  await w.locator('.who-btn').click();
  await w.getByRole('button', { name: 'Para llevar', exact: true }).click();
  await w.getByRole('textbox', { name: 'Nombre del cliente' }).fill('Jorge');
  await w.getByRole('button', { name: 'Entradas', exact: true }).click();
  await w.getByRole('button', { name: /^Guacamole/ }).click();
  await w.getByRole('button', { name: /^Nachos/ }).click();
  await w.getByRole('button', { name: 'Quitar producto' }).first().click();
  await expect(w.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  await w.getByRole('button', { name: /^Enviar · Para llevar · Jorge/ }).click();   // QA 9
  await expect(w.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);           // QA 1
  const s = await estado(w);
  expect(s.accounts[0].label).toBe('Para llevar · Jorge');
  expect(s.accounts[0].lines.map((l) => l.pid)).toEqual(['P-006']);
  // un aviso sin Deshacer no borra un Deshacer pendiente (QA 12)
  await w.getByRole('button', { name: 'Postres', exact: true }).click();
  await w.getByRole('button', { name: /^Flan/ }).click();
  await w.getByRole('button', { name: 'Quitar producto' }).click();
  await w.getByRole('button', { name: 'Platos fuertes', exact: true }).click();
  await w.getByRole('button', { name: /^Pescado a la talla/ }).click();   // agotado → aviso
  await expect(w.getByText('Pescado a la talla está agotado')).toBeVisible();
  await expect(w.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  await w.getByRole('button', { name: 'Deshacer' }).click();
  await expect(w.locator('.line .nm')).toContainText('Flan');
  // QA 5: contador ámbar del riel legible de noche
  await w.getByRole('button', { name: 'Cuentas', exact: true }).click();
  if ((await w.evaluate(() => document.documentElement.dataset.theme)) !== 'night') await w.locator('[data-act="theme"]').click();
  const c = await w.locator('.rail-btn .rb').first().evaluate(contraste);
  expect(c).toBeGreaterThanOrEqual(4.5);
  await app.close();
});

test('un ticket que no salió se ve y se puede dar por resuelto', async () => {
  const { app, w } = await abrir({ CABO_PRINTER_FALLA: 'cocina' });
  await w.locator('.who-btn').click();
  await w.getByRole('button', { name: 'Mesa 2', exact: true }).click();
  await w.getByRole('button', { name: 'Entradas', exact: true }).click();
  await w.getByRole('button', { name: /^Guacamole/ }).click();
  await w.getByRole('button', { name: /^Enviar · Mesa 2/ }).click();
  const banner = w.getByRole('alert');
  await expect(banner).toContainText('No salió el ticket de cocina');
  await expect(banner).toContainText('Mesa 2');
  await w.getByRole('button', { name: 'Ya salió' }).click();
  await expect(w.getByRole('alert')).toHaveCount(0);
  expect(await w.evaluate(() => window.pos.boot().then((b) => b.pendientes.length))).toBe(0);
  await app.close();
});
