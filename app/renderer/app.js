// Controlador de la UI: estado local de pantalla + acciones + window.pos (IPC).
// La verdad (cuentas, folios, tickets) vive en el servicio; aquí solo hay el borrador y la vista.
import { emptyDraft, setTarget, addItem, changeQty, toggleNote } from '../domain/draft.js';
import { byId } from '../domain/catalog.js';
import { fmtMXN } from '../domain/money.js';
import { EXCLUYENTES, MESEROS, NOCHE, FAMILIAS, SUBFAMILIAS, ubicar } from './ui-config.js';
import { mesasOcupadas, crearDeshacer, armarFamilias, subAlCambiar } from './model.js';
import { rail, viewComanda, viewCuentas, viewCorte, overlay, toasts, esc, cuentaDe, destinoTxt, ultimaLinea } from './views.js';

const pos = window.pos;
const $ = (s) => document.querySelector(s);
const uuid = () => crypto.randomUUID();
const hhmm = () => new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
const OK = '<span class="ok">✓</span>';

function temaPorHora() { const h = new Date().getHours(); return h >= NOCHE.desde || h < NOCHE.hasta ? 'night' : 'day'; }

let CAT = new Map();
let NAV = [];   // familias → subfamilias → productos (se arma una vez con el catálogo)
const S = {
  view: 'comanda', fam: FAMILIAS[0].id, sub: null, resetGrid: false,
  mult: 1,         // ×Cantidad: cuántas piezas entran con el siguiente toque
  ultimo: null,    // { cmd, id }: la última línea tocada, para Repetir último
  theme: temaPorHora(), mesero: MESEROS[0],
  draft: null, busy: null, editing: null, typing: null, just: null,
  modal: null, pago: null, corteCmd: null,
  enviando: false, ocupado: false,
  estado: { version: 0, nextFolio: 1, corteCerrado: false, accounts: [] },
  pendientes: [],
  dia: { filtro: 'abierta', sel: null }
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
  const msg = !oculto && tipoDeshacer && deshacer.vigente(actualDe(tipoDeshacer)) ? deshacer.mensaje() : null;
  $('#toasts').innerHTML = toasts(aviso, msg);
}

const ERRORES = {
  corte_cerrado: 'El corte ya está cerrado: abre un turno nuevo en Corte',
  agotado: 'Un producto se agotó: quítalo de la comanda',
  cuenta_no_abierta: 'Esa cuenta ya no está abierta',
  sin_destino: 'Elige la mesa',
  sin_productos: 'Agrega productos',
  stale_undo: 'Ya no se puede deshacer: algo cambió después',
  cuentas_abiertas: 'Aún hay cuentas por cobrar'
};
const textoError = (e) => ERRORES[e] || `No se pudo hacer (${e})`;

// ============================== Servicio ==============================
async function refrescar() {
  const b = await pos.boot();
  S.estado = b.state;
  S.pendientes = b.pendientes;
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
  if (!destino && S.modal && S.modal !== modalPrevio) { abridor = clave; destino = $('.sheet button'); }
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
    const vista = S.view === 'comanda' ? viewComanda(S, CAT, NAV)
      : S.view === 'dia' ? viewCuentas(S, CAT, Date.now())
      : viewCorte(S, new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }));
    $('#app').innerHTML = rail(S, hhmm()) + `<main class="main">${vista}</main>`;
    $('#overlay').innerHTML = overlay(S);
    MANTENER_SCROLL.forEach((s, i) => { const el = $(s); if (el) el.scrollTop = scrolls[i]; });
    // La rejilla no vuelve arriba al agregar; sí al cambiar de subfamilia (otros productos).
    if (S.resetGrid) { const g = $('.grid'); if (g) g.scrollTop = 0; S.resetGrid = false; }
    if (S.just != null) { const el = $(`.line[data-line="${S.just}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); S.just = null; }
    pintarToasts();   // antes de devolver el foco: repintar los avisos no debe quitárselo a Deshacer
    devolverFoco(clave, sel);
  } catch (e) {
    // Un error de pantalla no deja una ventana en blanco: se dice qué pasó.
    console.error(e);
    $('#overlay').innerHTML = `<div class="fatal"><div><b>La pantalla tuvo un error.</b><p>Lo enviado está guardado. Avisa a quien da soporte.</p><pre>${esc(e.message)}</pre></div></div>`;
  }
}

// ============================== Acciones ==============================
const linea = (id) => S.draft.lines.find((l) => l.id === Number(id));
const nombre = (pid) => CAT.get(pid).name;

// GDE y botella son caros (GDE 4–10× un CH; botella ~15× su shot, y salen juntos en Whisky):
// en vez de confirmar, se ofrece deshacer. Con ×N, un solo Deshacer quita las N piezas.
function avisoCaro(p, n) {
  if (p.size !== 'gde' && p.size !== 'botella') return null;
  return `Agregado: ${n > 1 ? n + ' × ' : ''}${esc(p.name)} · ${fmtMXN(p.priceCents * n)}`;
}

// Cambia el borrador y, si se pide, ofrece deshacer ese cambio.
function cambiarBorrador(nuevo, msgDeshacer) {
  const antes = S.draft;
  S.draft = nuevo;
  if (msgDeshacer) ofrecerDeshacer('borrador', antes, nuevo, msgDeshacer);
}

// Mientras se envía, el borrador no se toca: lo que se agregara ahí no saldría en el ticket.
const TOCAN_BORRADOR = new Set(['add', 'repetir', 'inc', 'dec', 'chip', 'cancel', 'setMesa', 'setLlevar', 'addToOpen', 'separate', 'setMesero', 'addMore', 'send']);

const A = {
  noop() {},
  nav(v) { S.view = v; S.editing = S.typing = null; S.modal = null; },
  // Cambiar de familia conserva la subfamilia (CH · Tequila → MED · Tequila) y, con ella, el
  // scroll: en las tres tallas las marcas van en el mismo orden, así que siguen en su lugar.
  // Tocar la familia que ya está abierta regresa a sus tarjetas.
  fam(id) {
    const f = NAV.find((x) => x.id === id);
    if (!f) return;
    const sub = id === S.fam ? null : subAlCambiar(f, S.sub);
    S.resetGrid = sub !== S.sub;
    S.fam = id; S.sub = sub;
  },
  sub(k) { k = k || null; S.resetGrid = k !== S.sub; S.sub = k; },
  setMult(n) { S.mult = Number(n); S.modal = null; },
  multOff() { S.mult = 1; },
  theme() { S.theme = S.theme === 'day' ? 'night' : 'day'; temaManual = temaPorHora(); },
  modal(m) { S.modal = m; if (m === 'corte') S.corteCmd = uuid(); },
  closeModal() { S.modal = null; },

  add(pid) {
    const p = CAT.get(pid);
    const r1 = addItem(S.draft, pid, CAT);
    if (r1.error === 'agotado') { avisar(`${esc(p.name)} está agotado`, 3000); return; }
    if (r1.error) return;
    const l = r1.lines.find((x) => x.pid === pid && x.notes.length === 0);
    const n = S.mult;
    S.mult = 1;   // ×N vale para un solo producto, como el #Cantidad de su POS
    cambiarBorrador(n > 1 ? changeQty(r1, l.id, n - 1) : r1, avisoCaro(p, n));
    S.ultimo = { cmd: S.draft.commandId, id: l.id };
    S.just = l.id;
    S.editing = S.typing = null;
  },
  // Repite la última línea tocada tal cual (con sus notas): "otra igual".
  repetir() {
    const l = ultimaLinea(S);
    if (!l) return;
    const n = S.mult;
    S.mult = 1;
    cambiarBorrador(changeQty(S.draft, l.id, n), avisoCaro(CAT.get(l.pid), n));
    S.just = l.id;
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
    const folio = mesasOcupadas(S.estado.accounts).get(m);
    cambiarBorrador({ ...setTarget(S.draft, { kind: 'mesa', n: m }), addTo: null });
    S.busy = folio ? { mesa: m, folio } : null;
    S.modal = null;
  },
  setLlevar() {
    cambiarBorrador({ ...setTarget(S.draft, { kind: 'llevar', name: '' }), addTo: null });
    S.busy = null; S.modal = null;
  },
  addToOpen() { cambiarBorrador({ ...S.draft, addTo: S.busy.folio }); S.busy = null; },
  separate() { S.busy = null; },
  setMesero(m) {
    S.mesero = m; S.modal = null;
    // QA 13: la comanda sin enviar cambia de mesero, pero no en silencio y se puede deshacer.
    const avisa = S.draft.lines.length && S.draft.mesero !== m;
    cambiarBorrador({ ...S.draft, mesero: m }, avisa ? `La comanda sin enviar ahora es de ${esc(m)}` : null);
  },
  cancel() {
    S.mult = 1;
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
      S.busy = null; S.editing = S.typing = null; S.mult = 1;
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
  cobrar(folio) { S.pago = { folio, commandId: uuid() }; S.modal = 'pago'; },
  async pagar(metodo) {
    if (S.ocupado || !S.pago) return;
    S.ocupado = true; render();
    const { folio, commandId } = S.pago;
    let r;
    try { r = await pos.execute({ type: 'PayAccount', commandId, folio, method: metodo }); } finally { S.ocupado = false; }
    if (r.error) { avisar(textoError(r.error), 6000); S.modal = null; return; }
    S.modal = null; S.pago = null;
    await refrescar();
    const a = cuentaDe(S, folio);
    if (r.undo) ofrecerDeshacer('pago', r.undo, S.estado.version, `${OK} ${esc(a.label)}, Nº ${folio} pagada`);
  },
  addMore(folio) {
    const n = S.draft.lines.reduce((x, l) => x + l.qty, 0);
    cambiarBorrador({ ...nuevoBorrador(), addTo: folio }, n ? `Se apartó la comanda sin enviar (${n} artículo${n === 1 ? '' : 's'})` : null);
    S.busy = null; S.view = 'comanda'; S.mult = 1;
  },

  // Corte
  seeOpen() { S.view = 'dia'; S.dia.filtro = 'abierta'; S.dia.sel = null; },
  async closeCorte() {
    if (S.ocupado) return;
    S.ocupado = true; render();
    let r;
    try { r = await pos.execute({ type: 'CloseCorte', commandId: S.corteCmd }); } finally { S.ocupado = false; }
    S.modal = null;
    if (r.error) { avisar(textoError(r.error), 6000); return; }
    await refrescar();
    avisar(`${OK} Corte cerrado`);
  },
  async openTurno() {
    const r = await pos.openTurno();
    if (r.error) { avisar(textoError(r.error), 6000); return; }
    await refrescar();
    S.dia.sel = null;
    avisar(`${OK} Turno nuevo abierto`);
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
const SIN_RENDER = new Set(['noop']);

async function ejecutar(act, arg) {
  const fn = A[act];
  if (!fn) return;
  if (S.enviando && (TOCAN_BORRADOR.has(act) || (act === 'undo' && tipoDeshacer === 'borrador'))) return;
  try {
    await fn(arg);
  } catch (e) {
    console.error(e);
    avisar(`Algo falló: ${esc(e.message)}`, 8000);
  }
  if (!SIN_RENDER.has(act)) render();
}

// ============================== Eventos ==============================
document.addEventListener('click', function (e) {
  const t = e.target.closest('[data-act]');
  if (!t || t.disabled) return;
  // Un clic dentro de la hoja no debe cerrar la ventana (el fondo tiene closeModal).
  if (t.dataset.act === 'noop') { e.stopPropagation(); return; }
  ejecutar(t.dataset.act, t.dataset.arg);
});
document.addEventListener('keydown', function (e) {
  const t = e.target;
  if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute && t.getAttribute('role') === 'button') { e.preventDefault(); t.click(); return; }
  if (t.dataset && t.dataset.in === 'noteText') {
    const texto = t.value.trim().replace(/,/g, '');
    if (e.key === 'Enter' && texto) { cambiarBorrador(toggleNote(S.draft, Number(t.dataset.line), texto, EXCLUYENTES)); S.typing = null; render(); return; }
    if (e.key === 'Escape') { S.typing = null; render(); $(`[data-act="typeNote"][data-arg="${t.dataset.line}"]`)?.focus(); return; }
  }
  if (e.key === 'Escape' && S.modal) { S.modal = null; render(); return; }
  if (e.key === 'Tab' && S.modal) {
    const bs = [...document.querySelectorAll('.sheet button:not([disabled])')];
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

// Tema automático por horario, pero NUNCA a media tarea: espera pantalla libre y 60 s sin
// toques. Si el mesero lo cambió a mano, se respeta hasta la siguiente frontera de horario.
let temaManual = null, ultimoToque = Date.now();
document.addEventListener('pointerdown', function () { ultimoToque = Date.now(); }, true);
setInterval(function () {
  const t = temaPorHora();
  if (temaManual !== null) { if (t === temaManual) return; temaManual = null; }
  const libre = !S.draft.lines.length && !S.modal && Date.now() - ultimoToque > 60000;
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
  CAT = byId(b.catalog);
  const nav = armarFamilias(b.catalog, FAMILIAS, ubicar, SUBFAMILIAS);
  NAV = nav.familias;
  if (nav.sinLugar.length) console.warn('Productos sin familia (no se muestran):', nav.sinLugar.join(', '));
  S.estado = b.state;
  S.pendientes = b.pendientes;
  S.draft = nuevoBorrador();
  render();
}
iniciar();
