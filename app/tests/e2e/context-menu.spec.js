import { test, expect } from '@playwright/test';
import { abrir, estado } from './helpers.js';

const labels = [
  'Ver comanda', 'Capturar productos', 'Imprimir ticket', 'Pagar mesa',
  'Dividir mesa', 'Editar mesa', 'Cambiar mesero',
  'Aplicar descuento', 'Cancelar producto'
];

const seat = (w, n) => w.locator(`.seat[data-arg="${n}"]`);
const button = (w, name) => w.getByRole('button', { name, exact: true });
async function menu(w, n, action) {
  await seat(w, n).click({ button: 'right' });
  await expect(w.locator('.popup h2')).toHaveText('Mesa ' + n);
  if (action) await button(w.locator('.popup'), action).click();
}
async function order(w, n, qty = 1) {
  await menu(w, n, 'Capturar productos');
  await button(w, 'Entradas').click();
  for (let i = 0; i < qty; i++) await w.getByRole('button', { name: /^Guacamole/ }).click();
  await w.locator('[data-act=send]').click();
  await expect(seat(w, n)).toHaveClass(/taken/);
}
async function apply(w) {
  await button(w, 'Aplicar').click();
  await expect(w.locator('.sheet')).toHaveCount(0);
}

test('clic derecho en las 15 mesas libres, información, mesero y destino', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    for (let n = 1; n <= 15; n++) {
      await menu(w,n);
      await expect(w.locator('.popup [data-act=operation]')).toHaveText(labels);
      await expect(w.locator('.popup [data-act=operation]:enabled')).toHaveText([
        'Ver comanda','Capturar productos','Editar mesa','Cambiar mesero'
      ]);
      await w.keyboard.press('Escape');
    }
    await menu(w, 3, 'Ver comanda');
    await expect(w.locator('#toasts')).toContainText('Sin comanda');
    await button(w,'← Mapa de mesas').click();
    await menu(w, 3, 'Cambiar mesero');
    await button(w, 'Ana').click();
    await expect(w.locator('.operations p')).toContainText('Ana');
    await button(w,'← Mapa de mesas').click();
    await menu(w, 3, 'Editar mesa');
    await w.locator('#value').selectOption('15');
    await apply(w);
    await expect(w.locator('.who-btn')).toContainText('Mesa 15');
    expect((await estado(w)).accounts).toHaveLength(0);
  } finally { await app.close(); }
});

test('clic derecho en mesa ocupada: las acciones conservan artículos, folios e importes', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    await order(w, 15, 2);
    await menu(w, 15);
    await expect(w.locator('.popup [data-act=operation]:enabled')).toHaveText(labels);
    await button(w,'Ver comanda').click();
    await expect(w.locator('.sheet')).toContainText('2 × Guacamole');
    await expect(w.locator('.sheet')).toContainText('$240.00');
    await button(w,'Volver').click();
    await order(w, 15);
    await expect(seat(w,15)).toContainText('$360.00');
    expect((await estado(w)).accounts).toHaveLength(1);

    await menu(w,15,'Cambiar mesero');
    await w.locator('#value').selectOption('Ana');
    await apply(w);
    await menu(w,15,'Editar mesa');
    await w.locator('#value').selectOption('7');
    await apply(w);
    await expect(seat(w,15)).toContainText('Libre');
    await expect(seat(w,7)).toContainText('$360.00');
    await menu(w,7,'Dividir mesa');
    await w.locator('#value').selectOption('2');
    await apply(w);
    await expect(seat(w,7)).toContainText('$240.00');
    await expect(seat(w,2)).toContainText('$120.00');
    await seat(w,2).dragTo(seat(w,7));
    await expect(seat(w,2)).toContainText('Libre');
    await expect(seat(w,7)).toContainText('$360.00');

    await menu(w,7,'Cancelar producto');
    await w.locator('#value').fill('Pedido duplicado');
    await apply(w);
    await expect(seat(w,7)).toContainText('$240.00');
    await menu(w,7,'Aplicar descuento');
    await w.locator('#value').fill('10');
    await apply(w);
    await w.reload();
    await expect(seat(w,7)).toContainText('$216.00');
    await menu(w,7,'Imprimir ticket');
    await expect(w.locator('#toasts')).toContainText('Ticket enviado');
    await w.keyboard.press('Escape');
    await menu(w,7,'Pagar mesa');
    await expect(w.locator('.total-pago')).toContainText('$216.00');
    await button(w,'Efectivo').click();
    await button(w,'Exacto').click();
    await w.locator('[data-act=confirmCash]').click();
    await expect(seat(w,7)).toContainText('Libre');
    const [paid, merged] = (await estado(w)).accounts;
    expect(paid).toMatchObject({ folio:'0001', mesero:'Ana', label:'Mesa 7', estado:'pagada', discount:10, receivedCents:21600 });
    expect(merged).toMatchObject({ estado:'unida', mergedInto:'0001' });
    await button(w,'Corte').click();
    await expect(w.locator('.kpi.hero')).toContainText('$216.00');
  } finally { await app.close(); }
});

test('clic derecho: falla de impresora y corrección de cantidades sin perder la línea ni el motivo', async () => {
  const { app, w } = await abrir({ CABO_PRINTER_FALLA:'cuenta' }, 'map');
  try {
    await order(w,1);
    await order(w,1);
    await menu(w,1,'Imprimir ticket');
    await expect(w.locator('#toasts')).toContainText('Revisa la impresora');
    await w.keyboard.press('Escape');
    await menu(w,1,'Cancelar producto');
    await w.locator('#lineId').selectOption({index:1});
    const id = await w.locator('#lineId').inputValue();
    await w.locator('#qty').fill('2');
    await w.locator('#value').fill('Se repitió');
    await button(w,'Aplicar').click();
    await expect(w.locator('#toasts')).toContainText('cantidad');
    await expect(w.locator('#lineId')).toHaveValue(id);
    await expect(w.locator('#value')).toHaveValue('Se repitió');
    await w.locator('#qty').fill('1');
    await apply(w);
    const [a] = (await estado(w)).accounts;
    expect(a.lines).toHaveLength(1);
    expect(a.lines[0].id).not.toBe(id);
    expect(a.estado).toBe('abierta');
  } finally { await app.close(); }
});

test('clic derecho: descuentos inválidos, cuentas incompatibles y división de la última pieza', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    await order(w,1);
    await seat(w,1).dragTo(seat(w,2));
    await expect(seat(w,1)).toContainText('$120.00');
    await expect(seat(w,2)).toContainText('Libre');
    await menu(w,1,'Dividir mesa');
    await button(w,'Aplicar').click();
    await expect(w.locator('#toasts')).toContainText('deja al menos un artículo');
    await w.keyboard.press('Escape');
    await order(w,2);
    await menu(w,1,'Aplicar descuento');
    await w.locator('#value').fill('101');
    await button(w,'Aplicar').click();
    await expect(w.locator('#toasts')).toContainText('descuento');
    await w.locator('#value').fill('20');
    await apply(w);
    await seat(w,2).dragTo(seat(w,1));
    await expect(w.locator('#toasts')).toContainText('Iguala los descuentos');
    await w.keyboard.press('Escape');
    await expect(seat(w,1)).toContainText('$96.00');
    await expect(seat(w,2)).toContainText('$120.00');
    await menu(w,1,'Editar mesa');
    await expect(w.locator('#value option[value="2"]')).toHaveCount(0);
  } finally { await app.close(); }
});

test('clic derecho con dos folios en la misma mesa actúa solo sobre el elegido', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    await order(w, 4);
    await button(w, 'Comanda').click();
    await w.locator('.who-btn').click();
    await button(w,'Mesa 4').click();
    await button(w,'Abrir cuenta aparte').click();
    await button(w,'Entradas').click();
    await w.getByRole('button',{ name:/^Guacamole/ }).click();
    await w.locator('[data-act=send]').click();
    await expect(w.locator('.who-btn')).toContainText('Elige mesa');
    await button(w,'Mesas').click();
    await expect(seat(w,4)).toContainText('$240.00');
    await seat(w,4).click({button:'right'});
    await w.locator('[data-act=choose][data-arg="0002"]').click();
    await button(w,'Cambiar mesero').click();
    await w.locator('#value').selectOption('Luis');
    await apply(w);
    const {accounts} = await estado(w);
    expect(accounts.map(a => a.mesero)).toEqual(['Carlos','Luis']);
    await seat(w,4).click({button:'right'});
    await w.locator('[data-act=choose][data-arg="0001"]').click();
    await button(w,'Pagar mesa').click();
    await button(w,'Transferencia').click();
    await expect(seat(w,4)).toContainText('$120.00');
    await menu(w,4,'Ver comanda');
    await expect(w.locator('.sheet')).toContainText('0002 · Luis');
  } finally { await app.close(); }
});

test('clic derecho conserva la comanda pendiente al consultarla y volver a captura', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    await order(w,5);
    await menu(w,5,'Capturar productos');
    await button(w,'Postres').click();
    await w.getByRole('button',{ name:/^Flan/ }).click();
    await button(w,'← Mapa de mesas').click();
    await menu(w,5);
    await expect(button(w,'Pagar mesa')).toBeDisabled();
    await button(w,'Ver comanda').click();
    await expect(w.locator('.sheet')).toContainText('Guacamole');
    await expect(w.locator('.sheet')).toContainText('Sin enviar');
    await expect(w.locator('.sheet')).toContainText('Flan');
    await button(w,'Volver').click();
    await menu(w,5,'Capturar productos');
    await expect(w.locator('.line:not(.done)')).toContainText('Flan');
    await w.locator('[data-act=send]').click();
    await expect(seat(w,5)).toBeVisible();
    const {accounts} = await estado(w);
    expect(accounts).toHaveLength(1);
    expect(accounts[0].lines.map(l => l.name)).toEqual(['Guacamole','Flan']);
  } finally { await app.close(); }
});

test('arrastrar entre mesas con varios folios conserva las cuentas separadas', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    for (const n of [1, 2]) {
      await order(w, n);
      await button(w,'Comanda').click();
      await w.locator('.who-btn').click();
      await button(w,'Mesa ' + n).click();
      await button(w,'Abrir cuenta aparte').click();
      await button(w,'Entradas').click();
      await w.getByRole('button',{name:/^Guacamole/}).click();
      await w.locator('[data-act=send]').click();
      await expect(w.locator('.who-btn')).toContainText('Elige mesa');
      await button(w,'Mesas').click();
    }
    await seat(w,1).dragTo(seat(w,2));
    await w.locator('[data-act=choose][data-arg="0002"]').click();
    await w.locator('[data-act=choose][data-arg="0003"]').click();
    await expect(seat(w,1)).toContainText('$120.00');
    await expect(seat(w,2)).toContainText('$360.00');
    await w.reload();
    await expect(seat(w,2)).toContainText('$360.00');
    const { accounts } = await estado(w);
    expect(accounts.map(a => a.lines.length)).toEqual([1,0,2,1]);
    expect(accounts[1].mergedInto).toBe('0003');
  } finally { await app.close(); }
});

test('cancelar el arrastre o editar el mapa conserva ambas cuentas', async () => {
  const { app, w } = await abrir({}, 'map');
  try {
    await order(w,1);
    await order(w,2);
    await seat(w,1).hover();
    await w.mouse.down();
    await seat(w,2).hover();
    await expect(seat(w,2)).toHaveClass(/merge-target/);
    await w.keyboard.press('Escape');
    await w.mouse.up();
    await expect(w.locator('.seat.taken')).toHaveCount(2);
    await button(w,'Editar mapa').click();
    await seat(w,1).dragTo(seat(w,2));
    await button(w,'Cancelar').click();
    await expect(w.locator('.seat.taken')).toHaveCount(2);
    await seat(w,1).click();
    await expect(w.locator('.who-btn')).toContainText('Mesa 1');
    await expect(w.locator('[data-arg=merge]')).toHaveCount(0);
  } finally { await app.close(); }
});
