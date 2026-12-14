// Cuentas por eventos.
//   decide(state, cmd) -> { events, undo? } | { error }   valida; no cambia nada
//   apply(state, event) -> state                          determinista; no lee la hora ni azar
//   replay(events, folioStart) -> state                   reconstruye el día (p. ej. tras un apagón)
// La hora siempre llega en el comando y viaja en el evento. Los IDs de evento son `${commandId}:${n}`.

export function initialState(folioStart) {
  return { version: 0, nextFolio: folioStart, accounts: new Map(), corteCerrado: false, seen: new Set(), last: null };
}

// Solo estos eventos se pueden deshacer. Un envío no: el papel ya salió
// (para eso existirá "Cancelar producto" en la fase 4).
const DESHACIBLES = new Set(['AccountPaid']);

const folioTxt = (n) => String(n).padStart(4, '0');

function etiqueta(target) {
  if (target.kind === 'mesa') return `Mesa ${target.n}`;
  if (target.kind === 'llevar') {
    const nombre = String(target.name || '').trim();
    return nombre ? `Para llevar · ${nombre}` : 'Para llevar';
  }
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

// Total de una cuenta con el precio congelado de cada línea al enviarse.
export function accountTotal(account) {
  return account.lines.reduce((s, l) => s + l.priceCents * l.qty, 0);
}

// ctx.catalogMap es obligatorio para SendDraft: valida los productos y congela nombre y precio.
export function decide(state, cmd, ctx = {}) {
  // Sin commandId un segundo envío parecería duplicado y se perdería en silencio.
  if (!cmd || !cmd.commandId || !cmd.at || (cmd.type === 'Undo' && !cmd.token)) return { error: 'comando_invalido' };
  if (state.seen.has(cmd.commandId)) return { events: [] };   // doble toque: idempotente
  switch (cmd.type) {
    case 'SendDraft': {
      if (state.corteCerrado) return { error: 'corte_cerrado' };
      const { draft } = cmd;
      const cat = ctx.catalogMap;
      if (!cat || !draft) return { error: 'comando_invalido' };
      if (draft.lines.length === 0) return { error: 'sin_productos' };
      for (const l of draft.lines) {
        // El borrador llega de la UI por IPC: no se confía en su forma.
        if (!Number.isInteger(l.qty) || l.qty <= 0 || !Array.isArray(l.notes)) return { error: 'linea_invalida' };
        const p = cat.get(l.pid);
        if (!p) return { error: 'producto_desconocido' };
        if (!p.available) return { error: 'agotado' };
      }
      const lines = draft.lines.map((l) => {
        const p = cat.get(l.pid);
        return { draftLineId: l.id, pid: l.pid, qty: l.qty, notes: [...l.notes], name: p.name, priceCents: p.priceCents };
      });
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
    case 'Undo': {
      // Válido solo si nada pasó desde el comando que se deshace (QA #1, #2, #12).
      const { token } = cmd;
      const last = state.last;
      const mismos = last !== null && token.eventIds.length === last.events.length &&
        token.eventIds.every((id, i) => id === last.events[i].id);
      if (state.version !== token.version || !mismos) return { error: 'stale_undo' };
      if (!last.events.every((e) => DESHACIBLES.has(e.type))) return { error: 'no_deshacible' };
      return { events: eventos(state, cmd, [{ type: 'Undone', reverts: last.events }]) };
    }
    default:
      return { error: 'comando_desconocido' };
  }
}

// apply no muta: copia solo lo que toca (Map de cuentas, la cuenta, el Set de comandos vistos).
// Exige versiones consecutivas: un hueco o un duplicado en el registro guardado falla en el
// replay en vez de reconstruir un estado equivocado. Por eso la fase 2 debe guardar TODOS los
// eventos de un comando en una sola transacción (si no, un apagón entre AccountOpened e
// ItemsSent dejaría una cuenta sin artículos y el reintento se tomaría como duplicado).
export function apply(state, ev) {
  return aplicar(state, ev, false);
}

// mut = true solo dentro de replay: ahí el Map y el Set son propios y se modifican en el lugar
// (sin copiar en cada evento, un día de 5000 comandos tardaba ~3 s en arrancar). El resultado es idéntico.
function aplicar(state, ev, mut) {
  const cuentas = () => (mut ? state.accounts : new Map(state.accounts));
  if (ev.version !== state.version + 1) {
    throw new Error(`Registro inconsistente: versión ${ev.version} tras ${state.version} (evento ${ev.id})`);
  }
  const s = { ...state, version: ev.version, seen: (mut ? state.seen : new Set(state.seen)).add(ev.commandId) };
  // `last` guarda los eventos del último comando: es lo único que Undo puede revertir.
  s.last = state.last && state.last.commandId === ev.commandId
    ? { commandId: ev.commandId, events: [...state.last.events, ev] }
    : { commandId: ev.commandId, events: [ev] };
  switch (ev.type) {
    case 'AccountOpened':
      s.accounts = cuentas().set(ev.folio, {
        folio: ev.folio, label: ev.label, mesero: ev.mesero, openedAt: ev.at, estado: 'abierta', lines: []
      });
      s.nextFolio = Number(ev.folio) + 1;
      return s;
    case 'ItemsSent': {
      const a = state.accounts.get(ev.folio);
      const nuevas = ev.lines.map((l) => ({ id: `${ev.id}/${l.draftLineId}`, pid: l.pid, qty: l.qty, notes: l.notes, name: l.name, priceCents: l.priceCents }));
      s.accounts = cuentas().set(ev.folio, { ...a, lines: [...a.lines, ...nuevas] });
      return s;
    }
    case 'AccountPaid': {
      const a = state.accounts.get(ev.folio);
      s.accounts = cuentas().set(ev.folio, { ...a, estado: 'pagada', method: ev.method, paidAt: ev.at });
      return s;
    }
    case 'CorteClosed':
      s.corteCerrado = true;
      return s;
    case 'Undone': {
      s.accounts = cuentas();
      for (const r of ev.reverts) {
        if (r.type === 'AccountPaid') {
          const { method, paidAt, ...a } = s.accounts.get(r.folio);
          s.accounts.set(r.folio, { ...a, estado: 'abierta' });
        }
      }
      return s;
    }
    default:
      throw new Error(`Evento desconocido: ${ev.type}`);
  }
}

export function replay(events, folioStart) {
  return events.reduce((s, ev) => aplicar(s, ev, true), initialState(folioStart));
}
