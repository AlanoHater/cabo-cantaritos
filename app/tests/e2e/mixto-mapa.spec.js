import { test, expect } from '@playwright/test';
import { abrir, estado } from './helpers.js';

test('pago mixto desde clic derecho no abre Dividir mesa', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    const click = (a, arg) => w.locator('[data-act="'+a+'"]'+(arg ? '[data-arg="'+arg+'"]' : '')).first().click();
    const mesa = w.locator('.seat[data-arg="4"]');
    await mesa.click();
    await w.getByRole('button',{name:'MED Don Julio 70'}).click();
    await click('send');
    await expect(mesa).toContainText('$535.00');
    await mesa.click({button:'right'});
    await click('operation','pay');
    await click('pagar','mixto');
    await expect(w.locator('.sheet')).toContainText('Pago mixto');
    await w.keyboard.type('135');
    await click('splitNext');
    await click('tipPreset','15');
    await click('confirmCard');
    await expect(mesa).toContainText('Libre');
    expect((await estado(w)).accounts[0]).toMatchObject({estado:'pagada',method:'mixto',cashCents:13500,tipCents:6000});
  } finally { await app.close(); }
});
