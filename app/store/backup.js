// Respaldo diario: una copia consistente de la base (VACUUM INTO) en otra carpeta.
// Un archivo por día, cabo-YYYY-MM-DD.sqlite; se conservan los últimos `keep`.
import fs from 'node:fs';
import path from 'node:path';

const PATRON = /^cabo-\d{4}-\d{2}-\d{2}\.sqlite$/;

export function backupDaily(store, dir, today, keep = 30) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `cabo-${today}.sqlite`);
  let created = false;
  if (!fs.existsSync(file)) {
    store.vacuumInto(file);
    created = true;
  }
  const viejos = fs.readdirSync(dir).filter((f) => PATRON.test(f)).sort();   // la fecha ISO ordena bien
  for (const f of viejos.slice(0, Math.max(0, viejos.length - keep))) fs.unlinkSync(path.join(dir, f));
  return { file, created };
}
