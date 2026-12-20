import { test, expect } from '@playwright/test';
import { abrir, enviar, estado } from './helpers.js';

test('cobrar con método, deshacer y agregar más a una cuenta abierta', async () => {
  const { app, w } = await abrir();
  await enviar(w, 1, 'Entradas', 'Guacamole');
  await enviar(w, 2, 'Postres', 'Flan');
  await w.getByRole('button', { name: 'Cuentas', exact: true }).click();
  await expect(w.locator('.detail h3')).toHaveText('Mesa 1');            // la más antigua primero
  await w.getByRole('button', { name: /^Cobrar · \$120\.00/ }).click();
  await w.getByRole('button', { name: 'Tarjeta', exact: true }).click();
  await w.getByRole('button', { name: '15%', exact: true }).click();
  await expect(w.locator('.drawer-out')).toContainText('$18.00');
  await w.getByRole('button', { name: 'Confirmar cobro · $138.00' }).dblclick();
  await expect(w.getByRole('button', { name: /^Cerradas/ })).toContainText('1');
  let s = await estado(w);
  expect(s.accounts.find((a) => a.folio === '0001')).toMatchObject({ estado: 'pagada', method: 'tarjeta', tipCents: 1800 });
  await w.getByRole('button', { name: 'Deshacer' }).click();
  await expect(w.getByRole('button', { name: /^Por cobrar/ })).toContainText('2');
  s = await estado(w);
  expect(s.accounts.find((a) => a.folio === '0001').estado).toBe('abierta');
  expect(s.accounts[0].tipCents).toBeUndefined();
  // agregar más a Mesa 2
  await w.locator('.trow-d', { hasText: 'Mesa 2' }).click();
  await expect(w.locator('.detail')).toContainText('Flan');
  await w.getByRole('button', { name: '+ Agregar más' }).click();
  await expect(w.locator('.adding')).toHaveText('Agregando a esta cuenta');
  await w.getByRole('button', { name: 'Postres', exact: true }).click();
  await w.getByRole('button', { name: /^Churros/ }).click();
  await w.getByRole('button', { name: /^Enviar 1 nuevo · Mesa 2/ }).click();
  await expect(w.locator('.who-btn')).toContainText('Elige mesa');
  s = await estado(w);
  expect(s.accounts.length).toBe(2);
  expect(s.accounts.find((a) => a.folio === '0002').lines.map((l) => l.name)).toEqual(['Flan', 'Churros']);
  await app.close();
});

test('elegir una mesa ocupada ofrece agregar a su cuenta', async () => {
  const { app, w } = await abrir();
  await enviar(w, 4, 'Entradas', 'Nachos');
  await w.locator('.who-btn').click();
  await expect(w.getByRole('button', { name: 'Mesa 4', exact: true })).toContainText('Ocupada');
  await w.getByRole('button', { name: 'Mesa 4', exact: true }).click();
  await expect(w.locator('.prompt')).toContainText('Mesa 4 ya tiene una cuenta abierta');
  await expect(w.locator('.sec.sent ~ .line.done')).toContainText('Nachos');   // QA 10: se ve lo ya enviado
  await w.getByRole('button', { name: /^Agregar a Nº 0001/ }).click();
  await w.getByRole('button', { name: /^Esquites/ }).click();
  await w.getByRole('button', { name: /^Enviar 1 nuevo · Mesa 4/ }).click();
  await expect(w.locator('.who-btn')).toContainText('Elige mesa');
  const s = await estado(w);
  expect(s.accounts.length).toBe(1);
  expect(s.accounts[0].lines.length).toBe(2);
  await app.close();
});

test('propina decimal de tarjeta sale de caja y se conserva al cerrar el turno', async () => {
  const { app, w } = await abrir();
  const click = (act, arg) => w.locator(arg ? `[data-act="${act}"][data-arg="${arg}"]` : `[data-act="${act}"]`).first().click();
  try {
    await enviar(w, 1, 'Entradas', 'Guacamole');
    await enviar(w, 2, 'Entradas', 'Guacamole');
    await click('nav','dia');
    await click('cobrar');
    await click('pagar','efectivo');
    await click('cashPreset');
    await click('confirmCash');
    await click('cobrar');
    await click('pagar','tarjeta');
    await expect(w.locator('.tip-charge')).toContainText('$120.00');
    await click('tipPreset','15');
    await click('tipPreset','0');
    for (const key of ['1','2','.','5']) await click('paymentKey',key);
    await expect(w.locator('.drawer-out')).toContainText('$15.00');
    await expect(w.locator('.tip-charge')).toContainText('$135.00');
    expect((await estado(w)).accounts[1].estado).toBe('abierta');
    await click('confirmCard');
    await click('nav','corte');
    await expect(w.locator('.kpi.hero')).toContainText('$240.00');
    await expect(w.locator('.metodos')).toContainText('$105.00');
    await click('modal','corte');
    await click('closeCorte');
    await click('openTurno');
    await click('reports');
    await expect(w.locator('tbody td')).toHaveText([/\d{4}-/, '$120.00','$120.00','$0.00','$15.00','$135.00','$105.00','$240.00']);
    await click('reportTab','Caja');
    await expect(w.locator('tbody tr').last()).toContainText('-$15.00');
    await expect(w.locator('.payment-totals')).toContainText('$105.00');
  } finally { await app.close(); }
});

test('pago mixto calcula propina sobre el saldo y permite recuperar el ticket de cierre', async () => {
  const { app, w } = await abrir({ CABO_PRINTER_FALLA: 'propinas' });
  const click = (act, arg) => w.locator(arg ? `[data-act="${act}"][data-arg="${arg}"]` : `[data-act="${act}"]`).first().click();
  try {
    await enviar(w, 1, 'Entradas', 'Guacamole');
    await click('nav', 'dia');
    await click('cobrar');
    await click('pagar', 'mixto');
    await expect(w.locator('[data-act=splitNext]')).toBeDisabled();
    await w.keyboard.type('40');
    await expect(w.locator('.cash-change')).toContainText('$80.00');
    await click('splitNext');
    await click('tipPreset','15');
    await expect(w.locator('.drawer-out')).toContainText('$12.00');
    await expect(w.locator('.tip-charge')).toContainText('$92.00');
    await click('splitBack');
    await expect(w.locator('.cash-change')).toContainText('$80.00');
    await click('splitNext');
    await click('tipPreset','15');
    await click('confirmCard');
    await expect(w.locator('.detail')).toHaveCount(0);
    expect((await estado(w)).accounts[0]).toMatchObject({ method: 'mixto', cashCents: 4000, tipCents: 1200 });
    await click('nav','corte');
    await expect(w.locator('.metodos')).toContainText('$28.00');
    await click('modal','corte');
    await click('closeCorte');
    await expect(w.locator('.corte .banner')).toContainText('Reimprimir propinas en tarjeta');
    await click('reports');
    await expect(w.locator('tbody td')).toHaveText([/\d{4}-/, '$40.00','$80.00','$0.00','$12.00','$92.00','$28.00','$120.00']);
  } finally { await app.close(); }
});
