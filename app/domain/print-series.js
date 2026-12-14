// Imprime tickets uno tras otro con una función de impresión inyectada.
// Al primer fallo se detiene: los restantes quedan { ok: false, error: 'no_intentado' },
// así la cola de la fase 2 puede reintentar solo los que faltaron.
//
// Si el driver no contesta en `timeoutMs`, el ticket queda { error: 'incierto' }: pudo salir o no.
// La UI no debe reintentarlo en automático (saldría duplicado en cocina); ofrece "reimprimir" con aviso.
export async function printInSeries(tickets, printOne, { timeoutMs = 15000 } = {}) {
  const results = [];
  let fallo = false;
  for (const t of tickets) {
    if (fallo) { results.push({ dest: t.dest, ok: false, error: 'no_intentado' }); continue; }
    let reloj;
    try {
      const limite = new Promise((_, rej) => { reloj = setTimeout(() => rej(new Error('incierto')), timeoutMs); if (reloj.unref) reloj.unref(); });
      await Promise.race([printOne(t), limite]);
      results.push({ dest: t.dest, ok: true });
    } catch (e) {
      fallo = true;
      results.push({ dest: t.dest, ok: false, error: String(e && e.message ? e.message : e) });
    } finally {
      clearTimeout(reloj);
    }
  }
  return results;
}
