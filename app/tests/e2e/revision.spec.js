// Hallazgos de la revisión final de la fase 3: cada prueba reproduce uno.
import { test, expect } from '@playwright/test';
import { abrir, enviar, estado } from './helpers.js';

const mesa = async (w, n) => { await w.locator('.who-btn').click(); await w.getByRole('button', { name: `Mesa ${n}`, exact: true }).click(); };

test('C-1: no se puede deshacer mientras se envía (lo enviado y la hoja no se contradicen)', async () => {
  const { app, w } = await abrir({ CABO_PRINTER_LENTO: '1500' });
  await mesa(w, 5);
  await w.getByRole('button', { name: 'GDE José Cuervo Especial' }).click();
  await expect(w.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  await w.getByRole('button', { name: /^Enviar · Mesa 5/ }).click();
  await expect(w.locator('.pad .btn.primary')).toContainText('Enviando');
  expect(await w.getByRole('button', { name: 'Deshacer' }).count()).toBe(0);   // oculto mientras se envía
  await expect(w.locator('.who-btn')).toContainText('Elige mesa');
  expect((await estado(w)).accounts[0].lines.map((l) => l.pid)).toEqual(['C-tequila-jose-cuervo-especial-gde']);
  await app.close();
});

test('I-1: "+ Agregar más" con una comanda sin enviar ofrece deshacer', async () => {
  const { app, w } = await abrir();
  await enviar(w, 1, 'Entradas', 'Guacamole');
  await mesa(w, 2);
  await w.getByRole('button', { name: /^Nachos/ }).click();
  await w.getByRole('button', { name: 'Cuentas', exact: true }).click();
  await w.getByRole('button', { name: '+ Agregar más' }).click();
  await w.getByRole('button', { name: 'Deshacer' }).click();
  await expect(w.locator('.who-btn')).toContainText('Mesa 2');
  await expect(w.locator('.line .nm')).toContainText('Nachos');
  await app.close();
});

test('I-3: si la cuenta a la que se agregaba se cerró, se conserva lo capturado y se pide mesa', async () => {
  const { app, w } = await abrir();
  await enviar(w, 3, 'Entradas', 'Guacamole');
  await w.getByRole('button', { name: 'Cuentas', exact: true }).click();
  await w.getByRole('button', { name: '+ Agregar más' }).click();
  await w.getByRole('button', { name: /^Esquites/ }).click();
  await w.evaluate(() => window.pos.execute({ type: 'PayAccount', commandId: 'otro-kiosco', folio: '0001', method: 'efectivo' }));
  await w.getByRole('button', { name: /^Enviar 1 nuevo/ }).click();
  await expect(w.getByRole('dialog', { name: '¿Para qué mesa?' })).toBeVisible();
  await w.getByRole('button', { name: 'Mesa 3', exact: true }).click();
  await expect(w.locator('.line .nm')).toContainText('Esquites');
  await w.getByRole('button', { name: /^Enviar · Mesa 3/ }).click();
  await expect(w.locator('.who-btn')).toContainText('Elige mesa');
  expect((await estado(w)).accounts.map((a) => a.folio)).toEqual(['0001', '0002']);
  await app.close();
});

test('I-4: cambiar de mesero con comanda sin enviar se puede deshacer', async () => {
  const { app, w } = await abrir();
  await mesa(w, 7);
  await w.getByRole('button', { name: 'Entradas', exact: true }).click();
  await w.getByRole('button', { name: /^Flautas/ }).click();
  await w.locator('.rail-foot').click();
  await w.getByRole('button', { name: 'Ana', exact: true }).click();
  await expect(w.locator('.pad .meta')).toContainText('Ana');
  await w.getByRole('button', { name: 'Deshacer' }).click();
  await expect(w.locator('.pad .meta')).toContainText('Carlos');
  await app.close();
});

test('I-5 e I-6: el foco no se pierde al enviar y las ventanas lo reciben y lo devuelven', async () => {
  const { app, w } = await abrir();
  await w.locator('.who-btn').focus();
  await w.keyboard.press('Enter');
  await expect(w.locator('.sheet button').first()).toBeFocused();        // I-6: la ventana recibe el foco
  await w.keyboard.press('Escape');
  await expect(w.locator('.who-btn')).toBeFocused();                     // y lo devuelve a quien la abrió
  await mesa(w, 8);
  await w.getByRole('button', { name: 'Entradas', exact: true }).click();
  await w.getByRole('button', { name: /^Flautas/ }).click();
  await w.getByRole('button', { name: /^Enviar · Mesa 8/ }).focus();
  await w.keyboard.press('Enter');
  await expect(w.getByRole('button', { name: 'Elige la mesa' })).toBeFocused();   // I-5: respaldo por zona
  await app.close();
});

test('M-3: escribir el nombre del cliente con una nota abierta no escribe en la nota', async () => {
  const { app, w } = await abrir();
  await w.locator('.who-btn').click();
  await w.getByRole('button', { name: 'Para llevar', exact: true }).click();
  await w.getByRole('button', { name: 'Entradas', exact: true }).click();
  await w.getByRole('button', { name: /^Nachos/ }).click();
  await w.getByRole('button', { name: 'Nota para Nachos' }).click();
  await w.getByRole('button', { name: 'Escribir otra nota' }).click();
  await w.getByRole('textbox', { name: 'Nombre del cliente' }).click();
  await w.keyboard.type('María');
  await expect(w.getByRole('textbox', { name: 'Nombre del cliente' })).toHaveValue('María');
  await expect(w.getByRole('textbox', { name: 'Otra nota para Nachos' })).toHaveValue('');
  await app.close();
});

test('I-7: con varios tickets sin salir, Enviar sigue a la vista', async () => {
  // Un solo destino: el único ticket de cada envío es el de cocina, así que la falla se simula ahí.
  const { app, w } = await abrir({ CABO_PRINTER_FALLA: 'cocina' });
  for (const n of [2, 3]) {
    await mesa(w, n);
    await w.getByRole('button', { name: 'MED Don Julio 70' }).click();
    await w.getByRole('button', { name: 'Platos fuertes', exact: true }).click();
    await w.getByRole('button', { name: /^Arrachera/ }).click();
    await w.getByRole('button', { name: new RegExp('^Enviar · Mesa ' + n) }).click();
    await expect(w.locator('.who-btn')).toContainText('Elige mesa');
    await w.getByRole('button', { name: 'Cantaritos', exact: true }).click();
  }
  // Precondición: de verdad hay varios tickets sin salir (uno por envío).
  await expect(w.getByRole('alert')).toHaveCount(2);
  await mesa(w, 4);
  await w.getByRole('button', { name: 'MED Don Julio 70' }).click();
  const caja = await w.locator('.pad .btn.primary').boundingBox();
  const alto = await w.evaluate(() => innerHeight);
  expect(caja.y + caja.height).toBeLessThanOrEqual(alto);
  await expect(w.locator('.pad .line')).toHaveCount(1);
  expect((await w.locator('.pad .lines').boundingBox()).height).toBeGreaterThan(120);
  await app.close();
});
