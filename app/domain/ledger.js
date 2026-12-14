// Cuentas por eventos.
//   decide(state, cmd) -> { events, undo? } | { error }   valida; no cambia nada
//   apply(state, event) -> state                          determinista; no lee la hora ni azar
//   replay(events, folioStart) -> state                   reconstruye el día (p. ej. tras un apagón)
// La hora siempre llega en el comando y viaja en el evento. Los IDs de evento son `${commandId}:${n}`.

export function initialState(folioStart) {
  return { version: 0, nextFolio: folioStart, accounts: new Map(), corteCerrado: false, seen: new Set() };
}

const folioTxt = (n) => String(n).padStart(4, '0');

function etiqueta(target) {
  if (target.kind === 'mesa') return `Mesa ${target.n}`;
  if (target.kind === 'llevar') return `Para llevar · ${target.name}`;
  return target.name;
}

// Construye los eventos de un comando con id, versión, hora y commandId.
function eventos(state, cmd, datos) {
  return datos.map((d, n) => ({ id: `${cmd.commandId}:${n}`, commandId: cmd.commandId, version: state.version + n + 1, at: cmd.at, ...d }));
}

function abierta(state, folio) {
  const a = state.accounts.get(folio);
  return a && a.estado === 'abierta' ? a : null;
}

export function decide(state, cmd) {
  if (state.seen.has(cmd.commandId)) return { events: [] };   // doble toque: idempotente
  switch (cmd.type) {
    case 'SendDraft': {
      if (state.corteCerrado) return { error: 'corte_cerrado' };
      const { draft } = cmd;
      if (draft.lines.length === 0) return { error: 'sin_productos' };
      const lines = draft.lines.map((l) => ({ draftLineId: l.id, pid: l.pid, qty: l.qty, notes: [...l.notes] }));
      if (cmd.addTo != null) {
        if (!abierta(state, cmd.addTo)) return { error: 'cuenta_no_abierta' };
        return { events: eventos(state, cmd, [{ type: 'ItemsSent', folio: cmd.addTo, lines }]) };
      }
      if (!draft.target) return { error: 'sin_destino' };
      const folio = folioTxt(state.nextFolio);
      return {
        events: eventos(state, cmd, [
          { type: 'AccountOpened', folio, label: etiqueta(draft.target), mesero: draft.mesero },
          { type: 'ItemsSent', folio, lines }
        ])
      };
    }
    case 'PayAccount': {
      if (!abierta(state, cmd.folio)) return { error: 'cuenta_no_abierta' };
      const events = eventos(state, cmd, [{ type: 'AccountPaid', folio: cmd.folio, method: cmd.method }]);
      return { events, undo: { eventIds: events.map((e) => e.id), version: state.version + events.length } };
    }
    case 'CloseCorte': {
      if (state.corteCerrado) return { error: 'corte_cerrado' };
      for (const a of state.accounts.values()) if (a.estado === 'abierta') return { error: 'cuentas_abiertas' };
      return { events: eventos(state, cmd, [{ type: 'CorteClosed' }]) };
    }
    default:
      return { error: 'comando_desconocido' };
  }
}

// apply no muta: copia solo lo que toca (Map de cuentas, la cuenta, el Set de comandos vistos).
export function apply(state, ev) {
  const s = { ...state, version: ev.version, seen: new Set(state.seen).add(ev.commandId) };
  switch (ev.type) {
    case 'AccountOpened':
      s.accounts = new Map(state.accounts).set(ev.folio, {
        folio: ev.folio, label: ev.label, mesero: ev.mesero, openedAt: ev.at, estado: 'abierta', lines: []
      });
      s.nextFolio = Number(ev.folio) + 1;
      return s;
    case 'ItemsSent': {
      const a = state.accounts.get(ev.folio);
      const nuevas = ev.lines.map((l) => ({ id: `${ev.id}/${l.draftLineId}`, pid: l.pid, qty: l.qty, notes: l.notes }));
      s.accounts = new Map(state.accounts).set(ev.folio, { ...a, lines: [...a.lines, ...nuevas] });
      return s;
    }
    case 'AccountPaid': {
      const a = state.accounts.get(ev.folio);
      s.accounts = new Map(state.accounts).set(ev.folio, { ...a, estado: 'pagada', method: ev.method, paidAt: ev.at });
      return s;
    }
    case 'CorteClosed':
      s.corteCerrado = true;
      return s;
    default:
      throw new Error(`Evento desconocido: ${ev.type}`);
  }
}

export function replay(events, folioStart) {
  return events.reduce(apply, initialState(folioStart));
}
