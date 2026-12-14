// Configuración del proceso principal. Las variables de entorno existen para las pruebas
// y para mover datos o respaldos sin recompilar.
import path from 'node:path';

export function configurar(app) {
  return {
    dataDir: process.env.CABO_DATA_DIR || app.getPath('userData'),
    backupDir: process.env.CABO_BACKUP_DIR || path.join(app.getPath('documents'), 'Cabo Cantaritos', 'respaldos'),
    // 'fake' imprime en consola; si no se da, se busca la TM-T20II entre las impresoras.
    printer: process.env.CABO_PRINTER || null
  };
}

const dos = (n) => String(n).padStart(2, '0');

// Hora local con su desplazamiento, p. ej. 2026-12-14T19:05:00-06:00.
// El ticket toma la hora de aquí (caracteres 11–16), así que NO debe ser UTC.
export function relojLocal(d = new Date()) {
  const off = -d.getTimezoneOffset();
  const signo = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}` +
    `${signo}${dos(Math.floor(abs / 60))}:${dos(abs % 60)}`;
}

export const hoyLocal = (d = new Date()) => relojLocal(d).slice(0, 10);
