import { test, expect, _electron as electron } from '@playwright/test';
test('abre la ventana del kiosco', async () => {
  const app = await electron.launch({ args: ['.'] });
  const win = await app.firstWindow();
  await expect(win).toHaveTitle('Cabo Cantaritos');
  const { width, height } = await win.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  expect(width).toBeGreaterThanOrEqual(1024); expect(height).toBeGreaterThanOrEqual(600);
  await app.close();
});
