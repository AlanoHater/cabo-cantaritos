// Arranca la app con datos en una carpeta temporal e impresora falsa.
import { _electron as electron } from '@playwright/test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

export async function abrir(extraEnv = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cabo-ui-'));
  const env = { ...process.env, CABO_DATA_DIR: path.join(base, 'datos'), CABO_BACKUP_DIR: path.join(base, 'respaldos'), CABO_PRINTER: 'fake', ...extraEnv };
  const app = await electron.launch({ args: ['.'], env });
  const w = await app.firstWindow();
  await w.waitForSelector('.rail');
  return { app, w };
}

// Familia → subfamilia (como en el POS del cliente). Cada nombre es un botón exacto.
export const ALIM = 'Alimentos y sin alcohol';
export const COMIDA = 'Comida y snacks';
export async function ir(w, ...ruta) {
  for (const n of ruta) await w.getByRole('button', { name: n, exact: true }).click();
}

// Comanda mínima por la interfaz: mesa, un producto de una subfamilia y Enviar.
export async function enviar(w, mesa, sub, producto, familia = ALIM) {
  await w.getByRole('button', { name: 'Comanda', exact: true }).click();
  await w.locator('.who-btn').click();
  await w.getByRole('button', { name: `Mesa ${mesa}`, exact: true }).click();
  await ir(w, familia, sub);
  await w.getByRole('button', { name: new RegExp('^' + producto) }).click();
  await w.getByRole('button', { name: new RegExp('^Enviar · Mesa ' + mesa) }).click();
  await w.locator('.who-btn', { hasText: 'Elige mesa' }).waitFor();
}

export const estado = (w) => w.evaluate(() => window.pos.state());
