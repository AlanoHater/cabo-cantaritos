import { test, expect, _electron as electron } from '@playwright/test';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path';

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cabo-e2e-'));
const env = { ...process.env, CABO_DATA_DIR: path.join(base, 'datos'), CABO_BACKUP_DIR: path.join(base, 'respaldos'), CABO_PRINTER: 'fake' };
const draft = { target: { kind: 'mesa', n: 5 }, mesero: 'Carlos', lines: [{ id: 1, pid: 'P-052', qty: 1, notes: [] }], nextId: 2 };

test('lo enviado sobrevive a que maten la app, y hay respaldo del día', async () => {
  const a = await electron.launch({ args: ['.'], env });
  const w = await a.firstWindow();
  const r = await w.evaluate((d) => window.pos.execute({ type: 'SendDraft', commandId: 'e2e-1', draft: d }), draft);
  expect(r.ok).toBe(true);
  expect(r.jobs.map((j) => j.estado)).toEqual(['impreso']);   // Cecina: un solo ticket
  // "Se va la luz": matar TODO el árbol. En Windows el pid que da Playwright es un lanzador;
  // la app real es su hijo, así que process().kill() la dejaba viva (y con el candado).
  execFileSync('taskkill', ['/PID', String(a.process().pid), '/T', '/F']);
  await new Promise((res) => setTimeout(res, 500));

  const b = await electron.launch({ args: ['.'], env });
  const w2 = await b.firstWindow();
  const s = await w2.evaluate(() => window.pos.state());
  expect(s.accounts.map((c) => [c.folio, c.label])).toEqual([['0001', 'Mesa 5']]);
  expect(s.accounts[0].lines[0].priceCents).toBe(24500);
  const hoy = fs.readdirSync(env.CABO_BACKUP_DIR).filter((f) => /^cabo-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f));
  expect(hoy.length).toBe(1);
  await b.close();
});
