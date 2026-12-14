// Imprime tickets uno tras otro con una función de impresión inyectada.
// Al primer fallo se detiene: los restantes quedan { ok: false, error: 'no_intentado' },
// así la cola de la fase 2 puede reintentar solo los que faltaron.
export async function printInSeries(tickets, printOne) {
  const results = [];
  let fallo = false;
  for (const t of tickets) {
    if (fallo) { results.push({ dest: t.dest, ok: false, error: 'no_intentado' }); continue; }
    try {
      await printOne(t);
      results.push({ dest: t.dest, ok: true });
    } catch (e) {
      fallo = true;
      results.push({ dest: t.dest, ok: false, error: String(e && e.message ? e.message : e) });
    }
  }
  return results;
}
