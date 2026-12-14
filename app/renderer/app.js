// Controlador de la UI: estado local de pantalla + acciones + window.pos (IPC).
// La verdad (cuentas, folios, tickets) vive en el servicio; aquí solo hay el borrador y la vista.
import { emptyDraft, setTarget, addItem, changeQty, toggleNote } from '../domain/draft.js';
import { byId } from '../domain/catalog.js';
import { fmtMXN } from '../domain/money.js';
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
  view: 'comanda', cat: CATS[0], mxGroup: 'tequila', mxScroll: 0,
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
  const msg = tipoDeshacer && deshacer.vigente(actualDe(tipoDeshacer)) ? deshacer.mensaje() : null;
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

function render() {
  try {
    document.documentElement.dataset.theme = S.theme;
    const activo = document.activeElement;
    const clave = claveFoco(activo);
    const sel = activo && activo.selectionStart != null ? [activo.selectionStart, activo.selectionEnd] : null;
    const scrolls = MANTENER_SCROLL.map((s) => { const el = $(s); return el ? el.scrollTop : 0; });
    const vista = S.view === 'comanda' ? viewComanda(S, CAT)
      : S.view === 'dia' ? viewCuentas(S, CAT, Date.now())
      : viewCorte(S, new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }));
    $('#app').innerHTML = rail(S, hhmm()) + `<main class="main">${vista}</main>`;
    $('#overlay').innerHTML = overlay(S);
    MANTENER_SCROLL.forEach((s, i) => { const el = $(s); if (el) el.scrollTop = scrolls[i]; });
    const mx = $('.mx-scroll'); if (mx) mx.scrollTop = S.mxScroll;   // la matriz no vuelve arriba al agregar
    if (S.just != null) { const el = $(`.line[data-line="${S.just}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); S.just = null; }
    const nota = $('.chip-input');
    const destino = nota || (clave && document.querySelector(clave));
    if (destino && !destino.disabled) {
      destino.focus({ preventScroll: true });
      if (sel && destino.setSelectionRange && destino === document.querySelector(clave)) destino.setSelectionRange(sel[0], sel[1]);
    }
    pintarToasts();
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
const TOCAN_BORRADOR = new Set(['add', 'inc', 'dec', 'chip', 'cancel', 'setMesa', 'setLlevar', 'addToOpen', 'separate', 'setMesero', 'addMore', 'send']);

const A = {
  noop() {},
  nav(v) { S.view = v; S.editing = S.typing = null; S.modal = null; },
  cat(c) { S.cat = c; },
  theme() { S.theme = S.theme === 'day' ? 'night' : 'day'; temaManual = temaPorHora(); },
  modal(m) { S.modal = m; if (m === 'corte') S.corteCmd = uuid(); },
  closeModal() { S.modal = null; },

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
  typeNote(id) { S.typing = Number(id); },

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
    // QA 13: la comanda sin enviar cambia de mesero, pero no en silencio.
    if (S.draft.lines.length && S.draft.mesero !== m) avisar(`La comanda sin enviar ahora es de ${esc(m)}`);
    S.draft = { ...S.draft, mesero: m };
  },
  cancel() {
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
    let r;
    try { r = await pos.execute(cmd); } finally { S.enviando = false; }
    if (r.error) { avisar(textoError(r.error), 6000); return; }
    const folio = d.addTo || r.events.find((e) => e.type === 'AccountOpened').folio;
    const donde = destinoTxt(S);
    await refrescar();
    S.draft = nuevoBorrador();       // nada peligroso se hereda: la mesa se borra
    S.busy = null; S.editing = S.typing = null;
    deshacer.limpiar();               // QA 1: un Deshacer de la comanda anterior ya no aplica
    avisar(`${OK} ${esc(donde)}, Nº ${folio}${d.addTo ? ' (adicional)' : ''} enviada`);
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
    cambiarBorrador({ ...nuevoBorrador(), addTo: folio });
    S.busy = null; S.view = 'comanda';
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
  if (!fn) return;
  if (S.enviando && TOCAN_BORRADOR.has(act)) return;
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
  if (e.key === 'Escape' && S.modal) { S.modal = null; render(); }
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
  S.estado = b.state;
  S.pendientes = b.pendientes;
  S.draft = nuevoBorrador();
  render();
}
iniciar();
