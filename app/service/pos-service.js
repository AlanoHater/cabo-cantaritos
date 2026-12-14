// Servicio del POS: une el núcleo (decide/apply) con el almacén y la impresora.
// Orden de un envío: decide → guardar eventos + trabajos (una transacción) → apply → imprimir.
// Ningún ticket sale de un comando que no esté en disco.
import { initialState, decide, apply, replay } from '../domain/ledger.js';
import { buildTickets as buildTicketsReal } from '../domain/routing.js';
import { printInSeries } from '../domain/print-series.js';
import { instalarPrintJobs } from '../store/print-jobs.js';

// Estados que el arranque reporta para que la UI ofrezca reimprimir.
const POR_ATENDER = ['pendiente', 'incierto', 'fallido', 'no_intentado'];

export function createPosService({
  store, catalogMap, printOne, clock, folioStart = 1,
  order = ['barra', 'cocina'], buildTickets = buildTicketsReal, printTimeoutMs = 15000
}) {
  const jobs = instalarPrintJobs(store);
  let turno = null;
  let state = null;

  function listo() { if (!state) throw new Error('Llama a boot() antes de usar el servicio'); }

  // Imprime en serie y deja en disco el estado de cada ticket antes y después de intentarlo.
  async function imprimir(lista) {
    const res = await printInSeries(lista, async function (job) {
      jobs.updateJob(job.id, 'imprimiendo', { intento: 1 });
      await printOne(job.ticket);
    }, { timeoutMs: printTimeoutMs });
    res.forEach(function (r, i) {
      const id = lista[i].id;
      if (r.ok) jobs.updateJob(id, 'impreso');
      else if (r.error === 'no_intentado') jobs.updateJob(id, 'no_intentado');
      else if (r.error === 'incierto') jobs.updateJob(id, 'incierto', { error: 'el driver no contestó' });
      else jobs.updateJob(id, 'fallido', { error: r.error });
    });
  }

  function ticketsDe(cmd, events) {
    const sent = events.find((e) => e.type === 'ItemsSent');
    const opened = events.find((e) => e.type === 'AccountOpened');
    const label = opened ? opened.label : state.accounts.get(sent.folio).label;
    const tickets = buildTickets({
      label, folio: sent.folio, mesero: cmd.draft.mesero, time: cmd.at.slice(11, 16),
      lines: cmd.draft.lines, catalogMap, order, extra: opened ? undefined : 'agregado'
    });
    return tickets.map((t) => ({ id: `${cmd.commandId}:${t.dest}`, folio: sent.folio, dest: t.dest, ticket: t }));
  }

  return {
    boot() {
      turno = store.currentTurno();
      if (!turno) {
        const at = clock();
        turno = { id: store.openTurno({ folioStart, at }), folioStart, openedAt: at };
      }
      state = replay(store.loadTurno(turno.id), turno.folioStart);
      // Si la app murió mientras imprimía, no se sabe si salió: incierto, nunca se reimprime solo.
      for (const j of jobs.jobsByEstado(['imprimiendo'])) jobs.updateJob(j.id, 'incierto', { error: 'se interrumpió al imprimir' });
      return { state, pendientes: jobs.jobsByEstado(POR_ATENDER) };
    },

    async execute(cmd) {
      listo();
      const c = { ...cmd, at: cmd.at || clock() };
      const r = decide(state, c, { catalogMap });
      if (r.error) return r;
      if (r.events.length === 0) return { ok: true, events: [], jobs: jobs.jobsByCommand(c.commandId) };
      const nuevos = c.type === 'SendDraft' ? ticketsDe(c, r.events) : [];
      store.appendCommand({ turnoId: turno.id, events: r.events, jobs: nuevos });
      state = r.events.reduce(apply, state);
      if (nuevos.length) await imprimir(nuevos);
      const out = { ok: true, events: r.events, jobs: jobs.jobsByCommand(c.commandId) };
      if (r.undo) out.undo = r.undo;
      return out;
    },

    // Reimpresión explícita de UN ticket (también los inciertos: la persona decidió).
    async retryJob(jobId) {
      listo();
      const j = jobs.getJob(jobId);
      if (!j) return { error: 'ticket_inexistente' };
      if (j.estado === 'impreso' || j.estado === 'imprimiendo') return j;
      await imprimir([j]);
      return jobs.getJob(jobId);
    },

    state() { listo(); return state; },

    openTurno() {
      listo();
      if (!state.corteCerrado) return { error: 'corte_abierto' };
      const at = clock();
      const folio = state.nextFolio;
      turno = { id: store.openTurno({ folioStart: folio, at }), folioStart: folio, openedAt: at };
      state = initialState(folio);
      return { ok: true };
    }
  };
}
