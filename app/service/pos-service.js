// Servicio del POS: une el núcleo (decide/apply) con el almacén y la impresora.
// Orden de un envío: decide → guardar eventos + trabajos (una transacción) → apply → imprimir.
// Ningún ticket sale de un comando que no esté en disco.
import { displayAccount, defaultLayout } from '../domain/layout.js';
import { accountTotal, paymentSummary, initialState, decide, apply, replay } from '../domain/ledger.js';
import { buildTickets as buildTicketsReal } from '../domain/routing.js';
import { printInSeries } from '../domain/print-series.js';
import { instalarPrintJobs } from '../store/print-jobs.js';

// Estados que el arranque reporta para que la UI ofrezca reimprimir.
const POR_ATENDER = ['pendiente', 'incierto', 'fallido', 'no_intentado'];

export function createPosService({
  store, catalogMap, printOne, clock, folioStart = 1, getLayout = () => defaultLayout,
  order = ['barra', 'cocina'], buildTickets = buildTicketsReal, printTimeoutMs = 15000
}) {
  const jobs = instalarPrintJobs(store);
  let turno = null;
  let state = null;

  function listo() { if (!state) throw new Error('Llama a boot() antes de usar el servicio'); }

  // Una sola impresora → una sola fila: los tickets de dos envíos no se intercalan,
  // y un "reimprimir" espera a que termine lo que ya se está imprimiendo.
  let fila = Promise.resolve();
  function enFila(fn) {
    const p = fila.then(fn);
    fila = p.catch(function () {});
    return p;
  }

  // Imprime en serie y deja en disco el estado de cada ticket antes y después de intentarlo.
  // `impreso` se guarda en cuanto sale cada ticket: si se va la luz con el siguiente,
  // el anterior no queda como incierto.
  async function imprimir(lista) {
    const res = await printInSeries(lista, async function (job) {
      jobs.updateJob(job.id, 'imprimiendo', { intento: 1 });
      await printOne(job.ticket);
      jobs.updateJob(job.id, 'impreso');
    }, { timeoutMs: printTimeoutMs });
    res.forEach(function (r, i) {
      const id = lista[i].id;
      if (r.ok) return;
      if (r.error === 'no_intentado') jobs.updateJob(id, 'no_intentado');
      else if (r.error === 'incierto') jobs.updateJob(id, 'incierto', { error: 'el driver no contestó' });
      else jobs.updateJob(id, 'fallido', { error: r.error });
    });
  }

  function ticketsDe(cmd, events) {
    if (cmd.type === 'CloseCorte') {
      const { tips } = paymentSummary(state.accounts.values());
      const folio = 'T' + turno.id;
      const header = { folio, label: 'Turno ' + turno.id, time: cmd.at.slice(0,16).replace('T',' ') };
      const ticket = { dest: 'propinas', header, tips };
      return [{ id: cmd.commandId + ':propinas', folio, dest: ticket.dest, ticket }];
    }
    const sent = events.find((e) => e.type === 'ItemsSent');
    const opened = events.find((e) => e.type === 'AccountOpened');
    const label = displayAccount(opened ? { ...opened, estado: 'abierta' } : state.accounts.get(sent.folio), getLayout()).label;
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

    receipt(folio) {
      return enFila(async () => {
        const a = state.accounts.get(folio);
        if (!a || !a.lines.length) throw new Error('Cuenta sin artículos');
        const ticket = { dest: 'cuenta', items: a.lines, total: accountTotal(a), cashCents: a.cashCents, tipCents: a.tipCents, tipBasisPoints: a.tipBasisPoints, discount: a.discount || 0,
          header: { label: displayAccount(a, getLayout()).label, folio, mesero: a.mesero, time: clock().slice(11, 16) } };
        const [result] = await printInSeries([ticket], printOne, { timeoutMs: printTimeoutMs });
        return result;
      });
    },

    async execute(cmd) {
      listo();
      const c = { ...cmd, at: cmd.at || clock() };
      const r = decide(state, c, { catalogMap, layout: getLayout() });
      if (r.error) return r;
      if (r.events.length === 0) return { ok: true, events: [], jobs: jobs.jobsByCommand(c.commandId) };
      const nuevos = ['SendDraft', 'CloseCorte'].includes(c.type) ? ticketsDe(c, r.events) : [];
      store.appendCommand({ turnoId: turno.id, events: r.events, jobs: nuevos });
      state = r.events.reduce(apply, state);
      if (nuevos.length) await enFila(() => imprimir(nuevos));
      const out = { ok: true, events: r.events, jobs: jobs.jobsByCommand(c.commandId) };
      if (r.undo) out.undo = r.undo;
      return out;
    },

    // Reimpresión explícita de UN ticket (también los inciertos: la persona decidió).
    async retryJob(jobId) {
      listo();
      const j = jobs.getJob(jobId);
      if (!j) return { error: 'ticket_inexistente' };
      // El estado se revisa ya en la fila: si el envío lo imprimió mientras esperaba, no se duplica.
      return enFila(async function () {
        const ahora = jobs.getJob(jobId);
        if (ahora.estado === 'impreso' || ahora.estado === 'imprimiendo') return ahora;
        await imprimir([ahora]);
        return jobs.getJob(jobId);
      });
    },

    // "Ya salió": la persona revisó el papel. El ticket deja de pedir atención.
    resolveJob(jobId) {
      listo();
      if (!jobs.getJob(jobId)) return { error: 'ticket_inexistente' };
      jobs.updateJob(jobId, 'resuelto');
      return jobs.getJob(jobId);
    },

    state() { listo(); return state; },

    // Tickets por atender en este momento (para la UI tras recargar, no solo al arrancar).
    pendientes() { listo(); return jobs.jobsByEstado(POR_ATENDER); },

    openTurno() {
      listo();
      if (!state.corteCerrado) return { error: 'corte_abierto' };
      const at = clock();
      const folio = state.nextFolio;
      const accounts = [...state.accounts.values()].filter(a => a.estado === 'abierta');
      const commandId = 'carry:' + turno.id;
      const openingEvent = accounts.length ? {
        id: commandId + ':0', commandId, at, version: 1, type: 'AccountsCarried', accounts
      } : null;
      const next = initialState(folio);
      const nextState = openingEvent ? apply(next, openingEvent) : next;
      const id = store.openTurno({ folioStart: folio, at, openingEvent });
      turno = { id, folioStart: folio, openedAt: at };
      state = nextState;
      return { ok: true };
    }
  };
}
