// Controlador de la UI: estado local de pantalla + acciones + window.pos (IPC).
// La verdad (cuentas, folios, tickets) vive en el servicio; aquí solo hay el borrador y la vista.
import { installMergeDrag } from './merge-drag.js';
import { editorActions, installEditor } from './editor.js';
import { floor, options, accountsAt } from './floor.js';
import { reports, reportData, exportCsv } from './reports.js';
import { emptyDraft, setTarget, addItem, changeQty, toggleNote } from '../domain/draft.js';
import { byId } from '../domain/catalog.js';
import { accountTotal } from '../domain/ledger.js';
import { fmtMXN, toCents } from '../domain/money.js';
import { BAR_MENU } from '../domain/menu-cantaritos.js';
import { CATS, EXCLUYENTES, MESEROS, NOCHE } from './ui-config.js';
import { mesasOcupadas, crearDeshacer } from './model.js';
import { rail, viewComanda, viewCuentas, viewCorte, overlay, toasts, esc, cuentaDe, destinoTxt } from './views.js';

const pos = window.pos;
const $ = (s) => document.querySelector(s);
const uuid = () => crypto.randomUUID();
const hhmm = () => new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
const OK = '<span class="ok">✓</span>';

function temaPorHora() { const h = new Date().getHours(); return h >= NOCHE.desde || h < NOCHE.hasta ? 'night' : 'day'; }

let CAT = new Map();
const S = {
  view: 'map', selection: null, cat: CATS[0], mxGroup: 'tequila', mxScroll: 0,
  theme: temaPorHora(), mesero: MESEROS[0],
  draft: null, busy: null, editing: null, typing: null, just: null,
  modal: null, pago: null, corteCmd: null,
  enviando: false, ocupado: false,
  estado: { version: 0, nextFolio: 1, corteCerrado: false, accounts: [] },
  pendientes: [],
  dia: { filtro: 'abierta', sel: null },
  nombresGrupo: Object.fromEntries(BAR_MENU.groups.map((g) => [g.key, g.name]))
};
// El commandId de Enviar nace con el borrador: dos toques en Enviar son el mismo comando.
const nuevoBorrador = () => ({ ...emptyDraft(S.mesero), commandId: uuid(), addTo: null });

// ============================== Avisos y Deshacer ==============================
// Dos ranuras: un aviso informativo nunca borra un Deshacer pendiente (QA 12).
const deshacer = crearDeshacer();
let tipoDeshacer = null;          // 'borrador' | 'pago'
let aviso = null, avisoTimer, deshacerTimer;
const actualDe = (tipo) => (tipo === 'borrador' ? S.draft : S.estado.version);

function avisar(html, ms = 4000) {
  aviso = html;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { aviso = null; pintarToasts(); }, ms);
  pintarToasts();
}
function ofrecerDeshacer(tipo, antes, despues, msg) {
  tipoDeshacer = tipo;
  deshacer.ofrecer(antes, despues, msg);
  clearTimeout(deshacerTimer);
  deshacerTimer = setTimeout(() => { deshacer.limpiar(); pintarToasts(); }, 8000);
}
function pintarToasts() {
  // Un Deshacer cuyo estado ya cambió (enviar, descartar, otro cobro) desaparece solo.
  // Mientras se envía, el borrador ya va en camino: deshacerlo en pantalla mentiría (C-1).
  const oculto = tipoDeshacer === 'borrador' && S.enviando;
  const msg = !S.modal && !S.editor && !oculto && tipoDeshacer && deshacer.vigente(actualDe(tipoDeshacer)) ? deshacer.mensaje() : null;
  $('#toasts').innerHTML = toasts(aviso, msg);
}

const ERRORES = {
  descuentos_distintos: 'Iguala los descuentos antes de juntar las cuentas',
  datos_invalidos: 'Revisa los datos de la mesa.',
  descuento_invalido: 'El descuento debe ser un número entero entre 0 y 100%.',
  cantidad_invalida: 'La cantidad debe ser entera y estar entre 1 y las unidades del producto.',
  division_vacia: 'Al dividir, deja al menos un artículo en la mesa.',
  motivo_invalido: 'Escribe el motivo de la cancelación.',
  cuenta_modificada: 'La cuenta cambió. Vuelve a seleccionarla.',
  mesa_ocupada: 'Elige una mesa libre',
  corte_cerrado: 'El corte ya está cerrado: abre un turno nuevo en Corte',
  agotado: 'Un producto se agotó: quítalo de la comanda',
  cuenta_no_abierta: 'Esa cuenta ya no está abierta',
  sin_destino: 'Elige la mesa',
  sin_productos: 'Agrega productos',
  stale_undo: 'Ya no se puede deshacer: algo cambió después',
  reparto_invalido: 'El efectivo debe ser mayor a cero y menor al total de la cuenta',
  efectivo_invalido: 'Revisa el efectivo recibido y el importe de la cuenta',
  nombre_invalido: 'Escribe el nombre del cliente',
  cuentas_abiertas: 'Las cuentas cambiaron. Revisa los importes antes de cerrar.'
};
const textoError = (e) => ERRORES[e] || `No se pudo hacer (${e})`;

// ============================== Servicio ==============================
async function refrescar() {
  const b = await pos.boot();
  S.estado = b.state;
  S.pendientes = b.pendientes;
  if (S.view === 'reports') Object.assign(S.report, await pos.history(S.report.from, S.report.to));
}

// ============================== Render ==============================
const MANTENER_SCROLL = ['.lines', '.grid', '.table', '.detail .items'];

// Clave estable de un control para devolverle el foco tras re-dibujar (QA 7).
function claveFoco(el) {
  if (!el || !el.dataset) return null;
  if (el.dataset.act) return `[data-act="${CSS.escape(el.dataset.act)}"]` + (el.dataset.arg != null ? `[data-arg="${CSS.escape(el.dataset.arg)}"]` : ':not([data-arg])');
  if (el.dataset.in) return `[data-in="${CSS.escape(el.dataset.in)}"]`;
  return null;
}

// A dónde va el foco tras re-dibujar: la nota recién abierta (M-3), la ventana que se abre o
// quien la abrió (I-6), el mismo control, o un respaldo por zona si desapareció (I-5).
let modalPrevio = null, abridor = null;
const RESPALDO = ['.sheet button', '.pad .btn.primary', '.detail .btn.primary', '.corte-actions .btn', 'main [data-act]'];
function devolverFoco(clave, sel) {
  let destino = null;
  if (S.focusNota) { destino = $('.chip-input'); S.focusNota = false; }
  if (!destino && S.modal && S.modal !== modalPrevio) { abridor = clave; destino = $('#customerName') || $('.sheet button'); }
  if (!destino && !S.modal && modalPrevio) { destino = abridor && document.querySelector(abridor); abridor = null; }
  modalPrevio = S.modal;
  const mismo = !destino && clave ? document.querySelector(clave) : null;
  if (!destino && mismo) destino = mismo;
  if (!destino && clave) for (const r of RESPALDO) { destino = $(r); if (destino) break; }
  if (!destino || destino.disabled) return;
  destino.focus({ preventScroll: true });
  if (sel && destino === mismo && destino.setSelectionRange) destino.setSelectionRange(sel[0], sel[1]);
}

function render() {
  try {
    document.documentElement.dataset.theme = S.theme;
    const activo = document.activeElement;
    const clave = claveFoco(activo);
    const sel = activo && activo.selectionStart != null ? [activo.selectionStart, activo.selectionEnd] : null;
    const scrolls = MANTENER_SCROLL.map((s) => { const el = $(s); return el ? el.scrollTop : 0; });
    const vista = S.view === 'map' ? floor(S)
      : S.view === 'reports' ? reports(S.report, CAT)
      : S.view === 'comanda' ? viewComanda(S, CAT)
      : S.view === 'dia' ? viewCuentas(S, CAT, Date.now())
      : viewCorte(S, new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }));
    $('#app').innerHTML = (S.selection && S.view === 'comanda' ? options(S) : rail(S, hhmm())) + `<main class="main">${vista}</main>`;
    $('#overlay').innerHTML = overlay(S);
    MANTENER_SCROLL.forEach((s, i) => { const el = $(s); if (el) el.scrollTop = scrolls[i]; });
    const mx = $('.mx-scroll'); if (mx) mx.scrollTop = S.mxScroll;   // la matriz no vuelve arriba al agregar
    if (S.just != null) { const el = $(`.line[data-line="${S.just}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); S.just = null; }
    pintarToasts();   // antes de devolver el foco: repintar los avisos no debe quitárselo a Deshacer
    if (S.editor) $('.rail').inert = true;
    if (S.focusName) {
      S.focusName = false;
      $('#tableName').select();
    } else devolverFoco(clave, sel);
  } catch (e) {
    // Un error de pantalla no deja una ventana en blanco: se dice qué pasó.
    console.error(e);
    $('#overlay').innerHTML = `<div class="fatal"><div><b>La pantalla tuvo un error.</b><p>Lo enviado está guardado. Avisa a quien da soporte.</p><pre>${esc(e.message)}</pre></div></div>`;
  }
}

// ============================== Acciones ==============================
const linea = (id) => S.draft.lines.find((l) => l.id === Number(id));
const nombre = (pid) => CAT.get(pid).name;

// Cambia el borrador y, si se pide, ofrece deshacer ese cambio.
function cambiarBorrador(nuevo, msgDeshacer) {
  const antes = S.draft;
  S.draft = nuevo;
  if (msgDeshacer) ofrecerDeshacer('borrador', antes, nuevo, msgDeshacer);
}

// Mientras se envía, el borrador no se toca: lo que se agregara ahí no saldría en el ticket.
const TOCAN_BORRADOR = new Set(['add', 'inc', 'dec', 'chip', 'cancel', 'setMesa', 'setLlevar', 'nameAccount', 'saveName', 'addToOpen', 'separate', 'setMesero', 'addMore', 'send']);

function resumeDraft() {
  A.nav('comanda');
  avisar('Envía o descarta la comanda pendiente antes de cambiar de mesa');
}
function selectSeat(n, context) {
  if (S.draft.lines.length) {
    if (S.draft.target?.n !== n) return resumeDraft();
    S.selection = { n, folio: S.draft.addTo, context };
    if (context) S.modal = 'options';
    else S.view = 'comanda';
    return;
  }
  if (S.estado.corteCerrado) return A.nav('corte');
  const accounts = accountsAt(S, n);
  S.selection = { n, folio: accounts[0]?.folio, context };
  if (accounts.length > 1) S.modal = 'choose';
  else if (context) S.modal = 'options';
  else capture();
}
function capture() {
  const { n, folio } = S.selection;
  const a = cuentaDe(S, folio);
  S.draft = { ...nuevoBorrador(), target: { kind: 'mesa', n }, addTo: folio || null, mesero: a?.mesero || S.mesero };
  S.view = 'comanda';
  S.modal = S.busy = S.editing = S.typing = null;
}

const A = {
  ...editorActions(S, avisar, () => {
    deshacer.limpiar();
    if (!S.draft.lines.length) {
      S.draft = nuevoBorrador();
      S.busy = null;
    }
  }),
  async reports() {
    const date = new Date().toLocaleDateString('sv-SE');
    const data = await pos.history(date, date);
    S.report = { from: date, to: date, tab: 'Resumen', ...data };
    A.nav('reports');
  },
  async dates() {
    const from = $('#from').value, to = $('#to').value;
    if (!from || !to || to < from) return avisar('Revisa el intervalo de fechas');
    const data = await pos.history(from, to);
    S.report = { ...S.report, from, to, ...data };
  },
  reportTab(tab) { S.report.tab = tab; },
  async csv() { if (await exportCsv(S.report, CAT)) avisar('Reporte guardado'); },
  printReport() { window.print(); },
  mail() {
    const r = S.report;
    const { headers, rows, totals } = reportData(r, CAT);
    const body = [r.tab + ' · ' + r.from + ' — ' + r.to, ...[headers,...rows,totals].map(row => row.join(' | '))].join('\n');
    if (encodeURIComponent(body).length > 1800) return avisar('Reporte largo. Exporta el CSV para adjuntarlo al correo.');
    return pos.mail(body);
  },
  takeout() {
    if (S.draft.lines.length) return resumeDraft();
    A.nav('comanda');
    A.setLlevar();
  },
  seat(n) { selectSeat(Number(n), false); },
  context(n) { selectSeat(Number(n), true); },
  async mergeTables(choice) {
    if (S.view !== 'map' || S.estado.corteCerrado || S.enviando) return;
    if (S.draft.lines.length) return avisar('Envía o descarta la comanda pendiente antes de juntar mesas');
    const { from, to } = choice;
    const sources = accountsAt(S, from);
    const targets = accountsAt(S, to);
    if (!sources.length || !targets.length || from === to) return;
    if (sources.length === 1) choice.source = sources[0].folio;
    if (targets.length === 1) choice.target = targets[0].folio;
    if (!choice.source || !choice.target) {
      S.selection = { n: choice.source ? to : from, mergeChoice: choice };
      S.modal = 'choose';
      return;
    }
    S.ocupado = true;
    try {
      const result = await pos.execute({
        type: 'ManageTable', action: 'merge', commandId: uuid(), version: S.estado.version,
        folio: choice.target, value: choice.source
      });
      await refrescar();
      S.selection = S.modal = null;
      if (result.error) return avisar(textoError(result.error));
      const account = cuentaDe(S, choice.target);
      avisar(`${OK} Cuentas juntas en ${esc(account.label)} · ${fmtMXN(accountTotal(account))}`);
    } finally { S.ocupado = false; }
  },
  choose(folio) {
    const choice = S.selection.mergeChoice;
    if (choice) {
      if (S.selection.n === choice.from) choice.source = folio;
      else choice.target = folio;
      return A.mergeTables(choice);
    }
    S.selection.folio = folio;
    if (S.selection.context) S.modal = 'options';
    else capture();
  },
  operation(action) {
    const { folio } = S.selection;
    if (action === 'capture') {
      if (S.draft.lines.length) {
        S.modal = null;
        S.view = 'comanda';
      } else if (S.view === 'map') capture();
      else $('.cat.on')?.focus();
      return;
    }
    if (action === 'pay') return A.cobrar(folio);
    if (action === 'print') return A.receipt(folio);
    if (!folio && action === 'info' && S.view === 'map' && !S.draft.lines.length) return avisar('Mesa libre · Sin comanda enviada');
    if (!folio && action === 'waiter') {
      if (S.view === 'map') capture();
      return A.modal('mesero');
    }
    S.modal = action;
  },
  async receipt(folio) {
    if (S.printing) return;
    S.printing = true;
    try {
      const r = await pos.receipt(folio);
      avisar(r.ok ? 'Ticket enviado a la impresora' : 'Revisa la impresora antes de volver a imprimir');
    } finally { S.printing = false; }
  },
  async saveTable() {
    const action = S.modal;
    const { folio } = S.selection;
    const value = $('#value').value;
    if (!value.trim()) {
      avisar(action === 'cancel' ? ERRORES.motivo_invalido : 'Completa los datos');
      $('#value').focus();
      return;
    }
    if (!folio && action === 'move') {
      if (S.view === 'map') return selectSeat(Number(value), false);
      A.setMesa(value);
      return;
    }
    const cmd = { type: 'ManageTable', action, folio, commandId: uuid(), version: S.estado.version,
      value: ['move','split','discount'].includes(action) ? Number(value) : value,
      lineId: $('#lineId')?.value, qty: Number($('#qty')?.value) };
    S.ocupado = true;
    try {
      const r = await pos.execute(cmd);
      if (r.error) {
        if (['cuenta_modificada', 'cuenta_no_abierta'].includes(r.error)) {
          await refrescar();
          A.nav('map');
        }
        return avisar(textoError(r.error));
      }
      await refrescar();
      const a = cuentaDe(S, folio);
      if (S.draft.addTo === folio && a.estado !== 'abierta') S.draft = nuevoBorrador();
      if (S.view === 'map' || a.estado !== 'abierta') A.nav('map');
      else {
        S.selection.n = a.tableId;
        S.draft = { ...S.draft, mesero: a.mesero };
        S.modal = null;
      }
      avisar('Cambios guardados');
    } finally { S.ocupado = false; }
  },

  noop() {},
  nav(v) { if (S.selection && !S.draft.lines.length) S.draft = nuevoBorrador();
    S.selection = null; S.view = v; S.editing = S.typing = null; S.modal = null; },
  cat(c) { S.cat = c; },
  theme() { S.theme = S.theme === 'day' ? 'night' : 'day'; temaManual = temaPorHora(); },
  modal(m) { S.modal = m; if (m === 'corte') S.corteCmd = uuid(); },
  closeModal() { S.modal = null; if (S.view === 'map') S.selection = null; },

  add(pid) {
    const p = CAT.get(pid);
    const r = addItem(S.draft, pid, CAT);
    if (r.error === 'agotado') { avisar(`${esc(p.name)} está agotado`, 3000); return; }
    if (r.error) return;
    // GDE es caro (4–10× un CH): en vez de confirmar, se ofrece deshacer.
    cambiarBorrador(r, p.size === 'gde' ? `Agregado: ${esc(p.name)} · ${fmtMXN(p.priceCents)}` : null);
    const l = r.lines.find((x) => x.pid === pid && x.notes.length === 0);
    S.just = l ? l.id : null;
    S.editing = S.typing = null;
  },
  inc(id) { cambiarBorrador(changeQty(S.draft, Number(id), +1)); },
  dec(id) {
    const l = linea(id);
    const quita = l.qty === 1;
    cambiarBorrador(changeQty(S.draft, l.id, -1), quita ? `Se quitó ${esc(nombre(l.pid))}` : null);
    if (quita && S.editing === l.id) S.editing = null;
  },
  note(id) { S.editing = S.editing === Number(id) ? null : Number(id); S.typing = null; },
  chip(arg) {
    const i = arg.indexOf('|');
    cambiarBorrador(toggleNote(S.draft, Number(arg.slice(0, i)), arg.slice(i + 1), EXCLUYENTES));
  },
  typeNote(id) { S.typing = Number(id); S.focusNota = true; },

  setMesa(m) {
    m = Number(m);
    if (S.selection) S.selection = { n: m, folio: null };
    const folio = mesasOcupadas(S.estado.accounts).get(m);
    cambiarBorrador({ ...setTarget(S.draft, { kind: 'mesa', n: m }), addTo: null });
    S.busy = folio ? { mesa: m, folio } : null;
    S.modal = null;
  },
  nameAccount(folio) {
    if (S.estado.corteCerrado) return A.nav('corte');
    if (!folio && S.view === 'dia' && S.draft.lines.length) return resumeDraft();
    S.naming = folio || null;
    S.modal = 'customer';
  },
  async saveName() {
    const name = $('#customerName').value.trim();
    if (!name) {
      $('#customerName').focus();
      avisar('Escribe el nombre del cliente');
      return;
    }
    if (S.naming) {
      S.ocupado = true;
      try {
        const r = await pos.execute({ type: 'NameAccount', commandId: uuid(), folio: S.naming, name });
        if (r.error) return avisar(textoError(r.error));
        await refrescar();
        S.dia.sel = S.naming;
        S.modal = null;
        avisar('Cuenta guardada a nombre de ' + esc(name));
      } finally { S.ocupado = false; }
      return;
    }
    S.selection = null;
    S.busy = null;
    const draft = S.view === 'dia' ? nuevoBorrador() : S.draft;
    cambiarBorrador({ ...setTarget(draft, { kind: 'cliente', name }), addTo: null });
    A.nav('comanda');
  },
  setLlevar() {
    S.selection = null;
    cambiarBorrador({ ...setTarget(S.draft, { kind: 'llevar', name: '' }), addTo: null });
    S.busy = null; S.modal = null;
  },
  addToOpen() { if (S.selection) S.selection.folio = S.busy.folio; cambiarBorrador({ ...S.draft, addTo: S.busy.folio }); S.busy = null; },
  separate() { S.busy = null; },
  setMesero(m) {
    S.mesero = m; S.modal = null;
    // QA 13: la comanda sin enviar cambia de mesero, pero no en silencio y se puede deshacer.
    const avisa = S.draft.lines.length && S.draft.mesero !== m;
    cambiarBorrador({ ...S.draft, mesero: m }, avisa ? `La comanda sin enviar ahora es de ${esc(m)}` : null);
  },
  cancel() {
    S.selection = null;
    const n = S.draft.lines.reduce((a, l) => a + l.qty, 0);
    cambiarBorrador(nuevoBorrador(), n ? `Comanda descartada (${n} artículo${n === 1 ? '' : 's'})` : null);
    S.busy = null; S.editing = S.typing = null;
  },
  async send() {
    if (S.enviando) return;
    const d = S.draft;
    if (!destinoTxt(S)) { S.modal = 'mesa'; return; }
    S.enviando = true; render();
    const cmd = { type: 'SendDraft', commandId: d.commandId, draft: { target: d.target, mesero: d.mesero, lines: d.lines } };
    if (d.addTo) cmd.addTo = d.addTo;
    const donde = destinoTxt(S);
    // `enviando` sigue puesto hasta reiniciar el borrador: en ningún momento se puede editar
    // ni reenviar una comanda que ya salió con este commandId (I-2).
    try {
      const r = await pos.execute(cmd);
      if (r.error === 'cuenta_no_abierta' && d.addTo) {
        // I-3: la cuenta se cerró mientras se capturaba. Lo capturado se conserva; se pide mesa.
        await refrescar();   // lo que la cerró pasó fuera de esta pantalla
        S.selection = null;
        S.draft = { ...d, addTo: null, target: null, commandId: uuid() };
        S.modal = 'mesa';
        avisar('Esa cuenta ya se cerró: elige la mesa para lo nuevo', 6000);
        return;
      }
      if (r.error) { avisar(textoError(r.error), 6000); return; }
      const abierta = r.events.find((e) => e.type === 'AccountOpened');
      const folio = d.addTo || (abierta && abierta.folio);
      await refrescar();
      S.draft = nuevoBorrador();       // nada peligroso se hereda: la mesa se borra
      S.busy = null; S.editing = S.typing = null;
      if (S.selection) A.nav('map');
      deshacer.limpiar();               // QA 1: un Deshacer de la comanda anterior ya no aplica
      avisar(r.events.length ? `${OK} ${esc(donde)}, Nº ${folio}${d.addTo ? ' (adicional)' : ''} enviada` : 'Esa comanda ya se había enviado');
    } finally {
      S.enviando = false;
    }
  },
  async retry(id) {
    const j = await pos.retry(id);
    await refrescar();
    if (j && j.estado === 'impreso') avisar(`${OK} Ticket de ${j.dest} impreso`);
    else avisar('El ticket no salió otra vez: revisa papel y cable', 6000);
  },
  async resolve(id) { await pos.resolve(id); await refrescar(); },

  // Cuentas
  dayFilter(f) { S.dia.filtro = f; S.dia.sel = null; },
  daySel(f) { S.dia.sel = f; },
  cobrar(folio) { S.pago = { folio, commandId: uuid(), entry: '' }; S.modal = 'pago'; },
  paymentKey(key) {
    const { entry } = S.pago;
    if (key === 'back') { S.pago.entry = entry.slice(0, -1); return; }
    const next = (entry + key).replace(/^0+(?=\d)/, '').replace(/^\./, '0.');
    if (!/^\d{1,9}(\.\d{0,2})?$/.test(next)) return;
    if (S.modal === 'tip' && Number(next) > 100) {
      avisar('Usa un porcentaje de 0 a 100');
      return;
    }
    S.pago.entry = next;
  },
  tipPreset(percent) { S.pago.entry = percent; },
  cashPreset(amount) { S.pago.entry = amount; },
  confirmCash() {
    if (S.modal === 'cash') return A.pagar('efectivo');
  },
  splitNext() {
    const cash = toCents(Number(S.pago.entry));
    if (cash <= 0 || cash >= accountTotal(cuentaDe(S, S.pago.folio))) return;
    S.pago.cashCents = cash;
    S.pago.entry = '';
    S.modal = 'tip';
  },
  splitBack() {
    S.pago.entry = (S.pago.cashCents / 100).toFixed(2);
    S.modal = 'mixedCash';
  },
  confirmCard() {
    if (S.modal === 'tip') return A.pagar(S.pago.cashCents ? 'mixto' : 'tarjeta');
  },
  async pagar(metodo) {
    if (S.ocupado || !S.pago) return;
    const screens = { efectivo: 'cash', tarjeta: 'tip', mixto: 'mixedCash' };
    if (S.modal === 'pago' && screens[metodo]) {
      S.pago.entry = '';
      delete S.pago.cashCents;
      S.modal = screens[metodo];
      return;
    }
    const tipBasisPoints = S.modal === 'tip' ? Math.round(Number(S.pago.entry) * 100) : 0;
    const receivedCents = metodo === 'efectivo' ? toCents(Number(S.pago.entry)) : undefined;
    if (metodo === 'efectivo' && (!S.pago.entry || receivedCents < accountTotal(cuentaDe(S, S.pago.folio)))) return;
    S.ocupado = true; render();
    const { folio, commandId } = S.pago;
    let r;
    try { r = await pos.execute({ type: 'PayAccount', commandId, folio, method: metodo, tipBasisPoints, receivedCents, cashCents: S.pago.cashCents }); } finally { S.ocupado = false; }
    if (r.error) { avisar(textoError(r.error), 6000); S.modal = null; return; }
    S.modal = null; S.pago = null;
    await refrescar();
    const a = cuentaDe(S, folio);
    if (S.selection) {
      S.draft = nuevoBorrador();
      A.nav('map');
    }
    const change = a.receivedCents === undefined ? '' : ' · Cambio ' + fmtMXN(a.receivedCents - accountTotal(a));
    if (r.undo) ofrecerDeshacer('pago', r.undo, S.estado.version, `${OK} ${esc(a.label)}, Nº ${folio} pagada${change}`);
  },
  addMore(folio) {
    const n = S.draft.lines.reduce((x, l) => x + l.qty, 0);
    cambiarBorrador({ ...nuevoBorrador(), addTo: folio }, n ? `Se apartó la comanda sin enviar (${n} artículo${n === 1 ? '' : 's'})` : null);
    S.busy = null; S.view = 'comanda';
  },

  // Corte
  seeOpen() { A.nav('dia'); S.dia.filtro = 'abierta'; S.dia.sel = null; },
  async closeCorte() {
    if (S.ocupado) return;
    S.ocupado = true; render();
    let r;
    try {
      r = await pos.execute({ type: 'CloseCorte', commandId: S.corteCmd, confirmedVersion: S.estado.version });
      if (r.error === 'cuentas_abiertas') await refrescar();
    } finally { S.ocupado = false; }
    S.modal = null;
    if (r.error) { avisar(textoError(r.error), 6000); return; }
    await refrescar();
    const printed = r.jobs.some(job => job.dest === 'propinas' && job.estado === 'impreso');
    avisar(printed ? 'Corte cerrado · Ticket de propinas impreso' : 'Corte cerrado · Revisa el ticket de propinas');
  },
  async openTurno() {
    const r = await pos.openTurno();
    if (r.error) { avisar(textoError(r.error), 6000); return; }
    await refrescar();
    S.dia = { filtro: 'abierta', sel: null };
    deshacer.limpiar();
    avisar(`${OK} Turno nuevo abierto`);
  },

  mxJump(k) {
    const sc = $('.mx-scroll'), sec = document.querySelector(`.mx-sec[data-g="${k}"]`);
    if (sc && sec) { sc.scrollTop = sec.offsetTop; S.mxScroll = sc.scrollTop; }
    marcarGrupo(k);
  },
  async undo() {
    const tipo = tipoDeshacer;
    const antes = deshacer.tomar(actualDe(tipo));
    if (antes === null) { avisar(textoError('stale_undo')); return; }
    if (tipo === 'borrador') { S.draft = antes; return; }
    const r = await pos.execute({ type: 'Undo', commandId: uuid(), token: antes });
    if (r.error) { avisar(textoError(r.error)); return; }
    await refrescar();
    avisar('Pago deshecho: la cuenta vuelve a Por cobrar');
  }
};
const SIN_RENDER = new Set(['noop', 'mxJump']);

async function ejecutar(act, arg) {
  const fn = A[act];
  if (!fn || S.ocupado) return;
  if (S.editor && !['pickTable','addTable','removeTable','cancelLayout','saveLayout'].includes(act)) return;
  if (S.enviando && act === 'editLayout') return;
  if (S.enviando && ['seat','context','takeout','operation','saveTable','choose'].includes(act)) return;
  if (S.draft.lines.length && act === 'operation' && !['capture','info','print'].includes(arg)) {
    avisar('Envía o descarta los productos pendientes primero');
    return;
  }
  if (S.enviando && (TOCAN_BORRADOR.has(act) || (act === 'undo' && tipoDeshacer === 'borrador'))) return;
  try {
    await fn(arg);
  } catch (e) {
    console.error(e);
    avisar(`Algo falló: ${esc(e.message)}`, 8000);
  }
  // Al corregir un dato, conserva el producto, el destino y el motivo elegidos.
  if (act === 'saveTable' && S.modal) return;
  if (!SIN_RENDER.has(act)) render();
}

// ============================== Eventos ==============================
installEditor(S, render, avisar);
installMergeDrag(S, (from, to) => ejecutar('mergeTables', { from, to }));
document.addEventListener('contextmenu', e => {
  const seat = e.target.closest('.seat');
  if (!seat) return;
  e.preventDefault();
  ejecutar('context', seat.dataset.arg);
});
document.addEventListener('click', function (e) {
  const t = e.target.closest('[data-act]');
  if (!t || t.disabled) return;
  // Un clic dentro de la hoja no debe cerrar la ventana (el fondo tiene closeModal).
  if (t.dataset.act === 'noop') { e.stopPropagation(); return; }
  ejecutar(t.dataset.act, t.dataset.arg);
});
document.addEventListener('keydown', function (e) {
  const t = e.target;
  if (t.id === 'customerName' && e.key === 'Enter') {
    e.preventDefault();
    ejecutar('saveName');
    return;
  }
  if (['tip','cash','mixedCash'].includes(S.modal) && !e.ctrlKey && !e.altKey && !e.metaKey) {
    const key = { Backspace: 'back', ',': '.' }[e.key] || e.key;
    if (key === 'back' || /^[0-9.]$/.test(key)) {
      e.preventDefault();
      ejecutar('paymentKey', key);
      return;
    }
  }
  if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute && t.getAttribute('role') === 'button') { e.preventDefault(); t.click(); return; }
  if (t.dataset && t.dataset.in === 'noteText') {
    const texto = t.value.trim().replace(/,/g, '');
    if (e.key === 'Enter' && texto) { cambiarBorrador(toggleNote(S.draft, Number(t.dataset.line), texto, EXCLUYENTES)); S.typing = null; render(); return; }
    if (e.key === 'Escape') { S.typing = null; render(); $(`[data-act="typeNote"][data-arg="${t.dataset.line}"]`)?.focus(); return; }
  }
  if (e.key === 'Escape' && S.modal && !S.ocupado) { A.closeModal(); render(); return; }
  if (e.key === 'Tab' && S.modal) {
    const bs = [...document.querySelectorAll('.sheet button:not([disabled]), .sheet input, .sheet select')];
    if (!bs.length) return;
    const i = bs.indexOf(document.activeElement);
    const j = e.shiftKey ? (i <= 0 ? bs.length - 1 : i - 1) : (i === -1 || i === bs.length - 1 ? 0 : i + 1);
    e.preventDefault(); bs[j].focus();
  }
});
document.addEventListener('input', function (e) {
  if (e.target.dataset.in === 'cliente' && !S.enviando) {
    S.draft = setTarget(S.draft, { kind: 'llevar', name: e.target.value });
    render();   // el botón Enviar muestra el nombre (QA 9); render conserva foco y cursor
  }
});

// Índice de grupos de la matriz: marca el grupo visible mientras se hace scroll (sin re-render).
function marcarGrupo(k) {
  S.mxGroup = k;
  document.querySelectorAll('.mx-idx button').forEach((b) => b.classList.toggle('on', b.dataset.arg === k));
}
document.addEventListener('scroll', function (e) {
  const sc = e.target;
  if (!sc.classList || !sc.classList.contains('mx-scroll')) return;
  S.mxScroll = sc.scrollTop;
  let cur = null;
  sc.querySelectorAll('.mx-sec').forEach((sec) => { if (sec.offsetTop <= sc.scrollTop + 40) cur = sec.dataset.g; });
  if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) cur = sc.querySelector('.mx-sec:last-child').dataset.g;
  if (cur && cur !== S.mxGroup) marcarGrupo(cur);
}, true);

// Tema automático por horario, pero NUNCA a media tarea: espera pantalla libre y 60 s sin
// toques. Si el mesero lo cambió a mano, se respeta hasta la siguiente frontera de horario.
let temaManual = null, ultimoToque = Date.now();
document.addEventListener('pointerdown', function () { ultimoToque = Date.now(); }, true);
setInterval(function () {
  const t = temaPorHora();
  if (temaManual !== null) { if (t === temaManual) return; temaManual = null; }
  const libre = !S.editor && !S.draft.lines.length && !S.modal && Date.now() - ultimoToque > 60000;
  if (S.theme !== t && libre) { S.theme = t; render(); }
}, 30000);
setInterval(function () { document.querySelectorAll('.clock').forEach((c) => { c.textContent = hhmm(); }); }, 15000);

// Escenario fijo de 1366×768 que se escala a la ventana.
function fit() {
  const s = Math.min(window.innerWidth / 1366, window.innerHeight / 768);
  $('#stage').style.transform = `translate(-50%, -50%) scale(${s})`;
}
window.addEventListener('resize', fit);

async function iniciar() {
  fit();
  const b = await pos.boot();
  S.plan = b.plan;
  CAT = byId(b.catalog);
  S.productNames = Object.fromEntries(b.catalog.map(p => [p.id,p.name]));
  S.estado = b.state;
  S.pendientes = b.pendientes;
  S.draft = nuevoBorrador();
  render();
}
iniciar();
