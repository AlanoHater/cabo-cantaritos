// Respaldo diario: una copia consistente de la base (VACUUM INTO) en otra carpeta.
// Un archivo por día, cabo-YYYY-MM-DD.sqlite; se conservan los últimos `keep`.
// Se escribe a un .tmp y luego se renombra: un respaldo a medias nunca pasa por bueno.
// `force` reemplaza el del día (tras el corte, para que incluya las ventas de la noche).
import fs from 'node:fs';
import path from 'node:path';

const PATRON = /^cabo-\d{4}-\d{2}-\d{2}\.sqlite$/;

export function backupDaily(store, dir, today, keep = 30, { force = false } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `cabo-${today}.sqlite`);
  let created = false;
  if (force || !fs.existsSync(file)) {
    const tmp = `${file}.tmp`;
    fs.rmSync(tmp, { force: true });
    try {
      store.vacuumInto(tmp);
      fs.renameSync(tmp, file);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    created = true;
  }
  const viejos = fs.readdirSync(dir).filter((f) => PATRON.test(f)).sort();   // la fecha ISO ordena bien
  for (const f of viejos.slice(0, Math.max(0, viejos.length - keep))) fs.unlinkSync(path.join(dir, f));
  return { file, created };
}
