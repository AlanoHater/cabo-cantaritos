import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { abrir, estado } from './helpers.js';

test('mapa, captura, gestión, cobro y reporte de un turno anterior', async () => {
  const { app, w } = await abrir({}, 'map');
  const click = (act, arg) => w.locator(`[data-act="${act}"]${arg ? '[data-arg="' + arg + '"]' : ''}`).first().click();
  const context = n => w.locator(`.seat[data-arg="${n}"]`).click({ button: 'right' });
  const operation = key => click('operation',key);
  try {
    await expect(w.locator('.seat')).toHaveCount(15);
    await click('seat','1');
    await click('cat','Entradas');
    await w.getByRole('button',{ name:/^Guacamole/ }).click();
    await w.getByRole('button',{ name:/^Guacamole/ }).click();
    await click('send');
    await expect(w.locator('.taken.seat')).toHaveCount(1);
    await context(1);
    await operation('print');
    await expect(w.locator('#toasts')).toContainText('Ticket enviado');
    await operation('split');
    await click('saveTable');
    await expect(w.locator('.taken.seat')).toHaveCount(2);
    await w.locator('.seat[data-arg="2"]').dragTo(w.locator('.seat[data-arg="1"]'));
    await expect(w.locator('.taken.seat')).toHaveCount(1);
    await context(1);
    await operation('discount');
    await w.locator('#value').fill('10');
    await click('saveTable');
    await context(1);
    await operation('pay');
    await click('pagar','efectivo');
    await click('cashPreset');
    await click('confirmCash');
    await expect(w.locator('.taken.seat')).toHaveCount(0);
    const [a] = (await estado(w)).accounts;
    expect(a.discount).toBe(10);
    await click('nav','corte');
    await click('modal','corte');
    await click('closeCorte');
    await click('openTurno');
    await click('reports');
    await expect(w.locator('tbody tr')).toHaveCount(1);
    await click('reportTab','Productos');
    await expect(w.locator('tbody')).toContainText('Guacamole');
    await expect(w.locator('tbody td').nth(2)).toHaveText('2');
    const file = await app.evaluate(({ dialog, app }) => {
      const filePath = app.getPath('userData') + '/reporte.csv';
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
      return filePath;
    });
    await click('csv');
    await expect(w.locator('#toasts')).toContainText('Reporte guardado');
    expect(fs.readFileSync(file,'utf8')).toContain('Guacamole');
  } finally { await app.close(); }
});
test('cambiar mesero, trasladar y cancelar deja constancia al reiniciar', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    await w.locator('.seat').last().click();
    await w.getByRole('button', { name: 'MED Don Julio 70' }).click();
    await w.locator('[data-act=send]').click();
    await w.locator('.seat.taken').click();
    await w.locator('[data-arg=waiter]').click();
    await w.locator('#value').selectOption('Ana');
    await w.locator('[data-act=saveTable]').click();
    await w.locator('[data-arg=move]').click();
    await w.locator('#value').selectOption('3');
    await w.locator('[data-act=saveTable]').click();
    await expect(w.locator('.operations h2')).toHaveText('Mesa 3');
    await expect(w.locator('.operations p')).toContainText('Ana');
    await w.locator('[data-arg=cancel]').click();
    await w.locator('#value').fill('Captura incorrecta');
    await w.locator('[data-act=saveTable]').click();
    await expect(w.locator('.seat.taken')).toHaveCount(0);
    await w.reload();
    await w.locator('[data-act=reports]').click();
    await w.locator('[data-arg=Cancelaciones]').click();
    await expect(w.locator('tbody')).toContainText('Captura incorrecta');
  } finally { await app.close(); }
});
