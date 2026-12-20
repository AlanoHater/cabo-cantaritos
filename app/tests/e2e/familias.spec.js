// Comanda por familias (POS del cliente, 2026-12-19): familia → subfamilia → producto,
// más Repetir último y ×Cantidad.
import { test, expect } from '@playwright/test';
import { abrir, estado, ir } from './helpers.js';

const mesa = async (w, n) => { await w.locator('.who-btn').click(); await w.getByRole('button', { name: `Mesa ${n}`, exact: true }).click(); };
const boton = (w, n) => w.getByRole('button', { name: n, exact: true });

test('las botellas no se ven hasta elegir el licor; la miga y la familia abierta regresan', async () => {
  const { app, w } = await abrir();
  await expect(boton(w, 'Cantaritos CH')).toHaveAttribute('aria-pressed', 'true');
  await expect(w.locator('.prod')).toHaveCount(0);
  await expect(boton(w, 'Tequila')).toContainText('opciones');
  await ir(w, 'Tequila');
  await expect(w.locator('.ruta h2')).toHaveText('Tequila');
  await expect(boton(w, 'CH Don Julio 70')).toBeVisible();
  await ir(w, 'Volver a Cantaritos CH');
  await expect(w.locator('.prod')).toHaveCount(0);
  await ir(w, 'Mezcal', 'Cantaritos CH');          // tocar la familia abierta también regresa
  await expect(boton(w, 'Mezcal')).toBeVisible();
  await expect(w.locator('.prod')).toHaveCount(0);
  await app.close();
});

test('bento: Tequila es la tarjeta grande en el mismo lugar; Alimentos va mitad y mitad', async () => {
  const { app, w } = await abrir();
  const caja = async (n) => boton(w, n).boundingBox();
  const ch = { teq: await caja('Tequila'), mez: await caja('Mezcal'), rvg: await caja('Ron Vodka Gin') };
  await expect(boton(w, 'Tequila')).toHaveClass(/heroe/);
  await expect(boton(w, 'Sabores')).toHaveClass(/franja/);
  await ir(w, 'Licores y cerveza');
  await expect(boton(w, 'Tequila')).toHaveClass(/heroe/);
  for (const [k, n] of [['teq', 'Tequila'], ['mez', 'Mezcal'], ['rvg', 'Ron Vodka Gin']]) {
    // Memoria del mesero: tocar donde estaba en CH cae en la misma tarjeta en Licores.
    const b = await caja(n), cx = ch[k].x + ch[k].width / 2, cy = ch[k].y + ch[k].height / 2;
    expect(cx > b.x && cx < b.x + b.width && cy > b.y && cy < b.y + b.height, n).toBe(true);
  }
  await ir(w, 'Alimentos y sin alcohol');
  const [c, o] = [await caja('Comida y snacks'), await caja('Otros')];
  expect(c.width).toBeCloseTo(o.width, 0);     // menos de medio píxel (redondeo de 1fr)
  expect(c.height).toBeCloseTo(o.height, 0);
  expect(c.y).toBeCloseTo(o.y, 0);
  await app.close();
});

test('cambiar de talla conserva el licor; una familia que no lo tiene muestra sus tarjetas', async () => {
  const { app, w } = await abrir();
  await ir(w, 'Mezcal', 'Cantaritos MED');
  await expect(w.locator('.ruta h2')).toHaveText('Mezcal');
  await expect(boton(w, 'MED 400 Conejos Joven')).toBeVisible();
  await ir(w, 'Licores y cerveza');                // sí tiene Mezcal (shots)
  await expect(w.locator('.ruta h2')).toHaveText('Mezcal');
  await ir(w, 'Volver a Licores y cerveza', 'Whisky', 'Cantaritos GDE');   // whisky no tiene cantarito
  await expect(w.locator('.ruta h2')).toHaveText('Cantaritos GDE');
  await expect(w.locator('.prod')).toHaveCount(0);
  await app.close();
});

test('una familia con un solo tipo (Promociones) va directo a sus productos', async () => {
  const { app, w } = await abrir();
  await ir(w, 'Promociones');
  await expect(w.locator('.tipos')).toHaveCount(0);
  await expect(w.locator('.miga')).toHaveCount(0);
  await expect(w.locator('.ruta h2')).toHaveText('Promociones');
  await expect(w.getByRole('button', { name: /^Jagerbombs ×6/ })).toContainText('$495');
  await app.close();
});

test('la rejilla vuelve arriba al cambiar de licor; no al agregar ni al cambiar de talla', async () => {
  const { app, w } = await abrir();
  await ir(w, 'Tequila');
  const grid = w.locator('.grid');
  const top = () => grid.evaluate((g) => g.scrollTop);
  await grid.evaluate((g) => { g.scrollTop = g.scrollHeight; });
  const abajo = await top();
  expect(abajo).toBeGreaterThan(0);
  await w.locator('.grid .prod').last().click();
  expect(await top()).toBe(abajo);
  await ir(w, 'Cantaritos MED');               // mismas marcas en el mismo orden: siguen en su lugar
  expect(await top()).toBe(abajo);
  await ir(w, 'Volver a Cantaritos MED', 'Mezcal');
  expect(await top()).toBe(0);
  await app.close();
});

test('repetir último suma otra igual a la última línea tocada y se apaga tras enviar', async () => {
  const { app, w } = await abrir();
  const repetir = w.getByRole('button', { name: /^Repetir último/ });
  await expect(repetir).toBeDisabled();
  await mesa(w, 6);
  await ir(w, 'Tequila');
  await boton(w, 'CH Don Julio 70').click();
  await boton(w, 'CH 1800 Blanco').click();
  await boton(w, 'CH Don Julio 70').click();       // suma a la primera línea: esa es la última tocada
  await expect(repetir).toContainText('Don Julio 70');
  await repetir.click();
  await expect(w.locator('.pad .line').first().locator('.qty')).toHaveText('3');
  await w.getByRole('button', { name: /^Enviar · Mesa 6/ }).click();
  await expect(w.locator('.who-btn')).toContainText('Elige mesa');
  await expect(repetir).toBeDisabled();             // la comanda nueva no hereda nada
  expect((await estado(w)).accounts[0].lines.map((l) => [l.pid, l.qty]))
    .toEqual([['C-tequila-don-julio-70-ch', 3], ['C-tequila-1800-blanco-ch', 1]]);
  await app.close();
});

test('whisky: shot y botella se distinguen; la botella ofrece Deshacer y no trae notas de cantarito', async () => {
  const { app, w } = await abrir();
  await ir(w, 'Licores y cerveza', 'Whisky');
  await expect(boton(w, 'SHOT Macallan 12')).toContainText('shot');
  await expect(boton(w, 'BOTELLA Macallan 12')).toContainText('$4,490');
  await boton(w, 'SHOT Macallan 12').click();
  await expect(boton(w, 'Deshacer')).toHaveCount(0);            // un shot no es caro
  await boton(w, 'BOTELLA Macallan 12').click();
  await expect(w.locator('.toast')).toContainText('Botella · Macallan 12 · $4,490.00');
  await w.getByRole('button', { name: 'Nota para Botella · Macallan 12' }).click();
  await expect(w.getByRole('button', { name: 'sin sal' })).toHaveCount(0);
  await expect(w.getByRole('button', { name: 'Escribir otra nota' })).toBeVisible();
  await w.keyboard.press('Escape');
  await boton(w, 'Deshacer').click();
  await expect(w.locator('.pad .line')).toHaveCount(1);
  await app.close();
});

test('×3 sobre un GDE entra tres veces, un Deshacer quita las tres y ×N se apaga', async () => {
  const { app, w } = await abrir();
  await mesa(w, 9);
  await ir(w, 'Cantaritos GDE', 'Tequila', 'Cantidad');
  await w.getByRole('dialog').getByRole('button', { name: '3', exact: true }).click();
  await expect(boton(w, 'Quitar cantidad ×3')).toBeVisible();
  await boton(w, 'GDE José Cuervo Especial').click();
  await expect(w.locator('.pad .line .qty')).toHaveText('3');
  await expect(w.locator('.toast')).toContainText('3 × Cantarito GDE · José Cuervo Especial · $4,170.00');
  await expect(boton(w, 'Cantidad')).toBeVisible();   // vale para un solo producto
  await boton(w, 'Deshacer').click();
  await expect(w.locator('.pad .line')).toHaveCount(0);
  await app.close();
});
