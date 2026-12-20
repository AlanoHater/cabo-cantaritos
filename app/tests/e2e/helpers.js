// Arranca la app con datos en una carpeta temporal e impresora falsa.
import { _electron as electron } from '@playwright/test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

export async function abrir(extraEnv = {}, view = 'comanda') {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cabo-ui-'));
  const env = { ...process.env, CABO_DATA_DIR: path.join(base, 'datos'), CABO_BACKUP_DIR: path.join(base, 'respaldos'), CABO_PRINTER: 'fake', ...extraEnv };
  const app = await electron.launch({ args: ['.'], env });
  const w = await app.firstWindow();
  await w.waitForSelector('.rail');
  if (view === 'comanda') await w.getByRole('button', { name: 'Comanda', exact: true }).click();
  return { app, w };
}

// Comanda mínima por la interfaz: mesa, un producto de una categoría y Enviar.
export async function enviar(w, mesa, cat, producto) {
  await w.getByRole('button', { name: 'Comanda', exact: true }).click();
  await w.locator('.who-btn').click();
  await w.getByRole('button', { name: `Mesa ${mesa}`, exact: true }).click();
  await w.getByRole('button', { name: cat, exact: true }).click();
  await w.getByRole('button', { name: new RegExp('^' + producto) }).click();
  await w.getByRole('button', { name: new RegExp('^Enviar · Mesa ' + mesa) }).click();
  await w.locator('.who-btn', { hasText: 'Elige mesa' }).waitFor();
}

export const estado = (w) => w.evaluate(() => window.pos.state());
