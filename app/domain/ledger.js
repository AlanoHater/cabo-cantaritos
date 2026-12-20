import { displayAccount } from './layout.js';
import { tableChanges } from './tables.js';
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

function customerLabel(name) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 36) return null;
  return 'Cliente · ' + name.trim();
}

function etiqueta(target) {
  if (target.kind === 'cliente') return customerLabel(target.name);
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
  const subtotal = account.lines.reduce((s, l) => s + l.priceCents * l.qty, 0);
  return subtotal - Math.round(subtotal * (account.discount || 0) / 100);
}

// El porcentaje viaja en centésimas de punto porcentual (1250 = 12.50 %).
export function cardTip(account, basisPoints, cashCents = 0) {
  return Math.round((accountTotal(account) - cashCents) * basisPoints / 10000);
}

// Las propinas cobradas en la terminal se entregan en efectivo al cobrar.
export function paymentSummary(accounts) {
  let cash = 0, card = 0, transfer = 0, tips = 0, sales = 0;
  for (const a of accounts) {
    if (a.estado !== 'pagada') continue;
    const sale = accountTotal(a);
    sales += sale;
    if (a.method === 'efectivo') cash += sale;
    if (a.method === 'transferencia') transfer += sale;
    if (a.method === 'tarjeta' || a.method === 'mixto') {
      const portion = a.cashCents || 0;
      cash += portion;
      card += sale - portion;
      tips += a.tipCents || 0;
    }
  }
  return { cash, card, transfer, tips, sales, terminal: card + tips, drawer: cash - tips };
}

// ctx.catalogMap es obligatorio para SendDraft: valida los productos y congela nombre y precio.
export function decide(state, cmd, ctx = {}) {
  // Sin commandId un segundo envío parecería duplicado y se perdería en silencio.
  if (!cmd || !cmd.commandId || !cmd.at || (cmd.type === 'Undo' && !cmd.token)) return { error: 'comando_invalido' };
  if (state.seen.has(cmd.commandId)) return { events: [] };   // doble toque: idempotente
  if (state.corteCerrado) return { error: 'corte_cerrado' };
  switch (cmd.type) {
    case 'SendDraft': {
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
      if (ctx.layout && draft.target.kind === 'mesa' && !ctx.layout.some(t => t.id === draft.target.n)) return { error: 'sin_destino' };
      const label = etiqueta(draft.target);
      if (draft.target.kind === 'cliente' && !label) return { error: 'nombre_invalido' };
      const folio = folioTxt(state.nextFolio);
      return {
        events: eventos(state, cmd, [
          { type: 'AccountOpened', folio, label, mesero: draft.mesero },
          { type: 'ItemsSent', folio, lines }
        ])
      };
    }
    case 'NameAccount': {
      if (!abierta(state, cmd.folio)) return { error: 'cuenta_no_abierta' };
      const label = customerLabel(cmd.name);
      if (!label) return { error: 'nombre_invalido' };
      return { events: eventos(state, cmd, [{ type: 'AccountChanged', folio: cmd.folio, fields: { label } }]) };
    }
    case 'ManageTable': {
      const changes = tableChanges(state, cmd, ctx.layout);
      return changes.error ? changes : { events: eventos(state, cmd, changes) };
    }
    case 'PayAccount': {
      if (!abierta(state, cmd.folio)) return { error: 'cuenta_no_abierta' };
      const payment = { type: 'AccountPaid', folio: cmd.folio, method: cmd.method };
      const account = state.accounts.get(cmd.folio);
      if (cmd.method === 'mixto') {
        if (!Number.isSafeInteger(cmd.cashCents) || cmd.cashCents <= 0 || cmd.cashCents >= accountTotal(account)) {
          return { error: 'reparto_invalido' };
        }
        payment.cashCents = cmd.cashCents;
      }
      if (cmd.receivedCents !== undefined) {
        const total = accountTotal(state.accounts.get(cmd.folio));
        if (cmd.method !== 'efectivo' || !Number.isSafeInteger(cmd.receivedCents) || cmd.receivedCents < total) {
          return { error: 'efectivo_invalido' };
        }
        payment.receivedCents = cmd.receivedCents;
      }
      const basisPoints = cmd.tipBasisPoints === undefined ? 0 : cmd.tipBasisPoints;
      if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10000 ||
          (basisPoints && !['tarjeta','mixto'].includes(cmd.method))) return { error: 'propina_invalida' };
      if (basisPoints) {
        payment.tipBasisPoints = basisPoints;
        payment.tipCents = cardTip(account, basisPoints, payment.cashCents);
      }
      if (ctx.layout) payment.paidLabel = displayAccount(state.accounts.get(cmd.folio), ctx.layout).label;
      const events = eventos(state, cmd, [payment]);
      return { events, undo: { eventIds: events.map((e) => e.id), version: state.version + events.length } };
    }
    case 'CloseCorte': {
      const pending = [...state.accounts.values()].some(a => a.estado === 'abierta');
      if (pending && cmd.confirmedVersion !== state.version) return { error: 'cuentas_abiertas' };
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
    case 'AccountsCarried':
      s.accounts = cuentas();
      for (const account of ev.accounts) {
        s.accounts.set(account.folio, { ...account, carried: true });
      }
      return s;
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
    case 'AccountChanged': {
      const account = state.accounts.get(ev.folio);
      s.accounts = cuentas().set(ev.folio, { ...account, ...ev.fields });
      return s;
    }
    case 'AccountPaid': {
      const a = state.accounts.get(ev.folio);
      const paid = { ...a, estado: 'pagada', method: ev.method, paidAt: ev.at };
      if (ev.paidLabel) paid.paidLabel = ev.paidLabel;
      if (ev.cashCents !== undefined) paid.cashCents = ev.cashCents;
      if (ev.receivedCents !== undefined) paid.receivedCents = ev.receivedCents;
      if (ev.tipBasisPoints) {
        paid.tipBasisPoints = ev.tipBasisPoints;
        paid.tipCents = ev.tipCents;
      }
      s.accounts = cuentas().set(ev.folio, paid);
      return s;
    }
    case 'CorteClosed':
      s.corteCerrado = true;
      return s;
    case 'Undone': {
      s.accounts = cuentas();
      for (const r of ev.reverts) {
        if (r.type === 'AccountPaid') {
          const { method, paidAt, paidLabel, tipBasisPoints, tipCents, receivedCents, cashCents, ...a } = s.accounts.get(r.folio);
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
