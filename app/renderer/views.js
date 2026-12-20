// Vistas: funciones puras que reciben el estado de la UI y devuelven HTML.
// Convenciones del prototipo: data-act / data-arg para acciones, data-in para campos.
import { tableName } from '../domain/layout.js';
import { tableDialog, options } from './floor.js';
import { fmtMXN, toCents } from '../domain/money.js';
import { accountTotal, cardTip, paymentSummary } from '../domain/ledger.js';
import { draftTotal } from '../domain/draft.js';
import { splitByDest } from '../domain/routing.js';
import { CATS, FAVS, NOTAS_POR_CAT, MESEROS, METODOS, OPCIONES_PAGO, RESTAURANTE } from './ui-config.js';
import { mesasOcupadas, hace, resumenCorte, pendientesPorFolio } from './model.js';
import { I } from './icons.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos0 = (c) => '$' + String(Math.round(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const arts = (n) => n + (n === 1 ? ' artículo' : ' artículos');
const cuenta = (lines) => lines.reduce((a, l) => a + l.qty, 0);
const hhmm = (iso) => iso.slice(11, 16);
const DEST_TXT = { cocina: 'Cocina', barra: 'Barra', propinas: 'Propinas en tarjeta' };
const METODO_TXT = Object.fromEntries(OPCIONES_PAGO.map((m) => [m.id, m.label]));

const abiertas = (S) => S.estado.accounts.filter((a) => a.estado === 'abierta');
export const cuentaDe = (S, folio) => S.estado.accounts.find((a) => a.folio === folio) || null;

// Cómo se llama el destino de la comanda en curso (la mesa es lo más visible de la hoja).
export function destinoTxt(S) {
  const d = S.draft;
  if (d.addTo) { const a = cuentaDe(S, d.addTo); return a ? a.label : 'Nº ' + d.addTo; }
  if (!d.target) return null;
  if (d.target.kind === 'mesa') return tableName(S.plan.tables, d.target.n);
  const n = String(d.target.name || '').trim();
  if (d.target.kind === 'cliente') return 'Cliente · ' + n;
  return n ? 'Para llevar · ' + n : 'Para llevar';
}

// ============================== Riel ==============================
export function rail(S, ahora) {
  const sinEnviar = S.view !== 'comanda' ? cuenta(S.draft.lines) : 0;
  const nAbiertas = abiertas(S).length;
  const btn = (k, label, extra = '', cls = '') =>
    `<button class="rail-btn ${cls} ${S.view === k ? 'on' : ''}" data-act="nav" data-arg="${k}" aria-label="${label}">${I[k]}${label}${extra}</button>`;
  const noche = S.theme === 'night';
  return `
  <nav class="rail">
    <div class="rail-logo">${esc(RESTAURANTE)}</div>
    ${btn('map', 'Mesas')}
    ${btn('comanda', 'Comanda', sinEnviar ? `<span class="rb num">${sinEnviar}</span><span class="sub">Sin enviar</span>` : '')}
    ${btn('dia', 'Cuentas', nAbiertas ? `<span class="rb num">${nAbiertas}</span>` : '')}
    <div class="rail-sep">
      <button class="rail-btn small" data-act="theme" aria-label="Cambiar a modo ${noche ? 'día' : 'noche'}">${noche ? I.sun + 'Día' : I.moon + 'Noche'}</button>
      ${btn('corte', 'Corte', '', 'small')}
    </div>
    <button class="rail-foot" data-act="modal" data-arg="mesero" aria-label="Cambiar mesero (${esc(S.mesero)})">
      <span class="who">${esc(S.mesero)} ▾</span>
      <span class="clock num">${ahora}</span>
    </button>
  </nav>`;
}

// ============================== Comanda ==============================
export function viewComanda(S, CAT) {
  const enComanda = {}, porCat = {};
  for (const l of S.draft.lines) {
    enComanda[l.pid] = (enComanda[l.pid] || 0) + l.qty;
    const c = CAT.get(l.pid).cat; porCat[c] = (porCat[c] || 0) + l.qty;
  }
  const productos = [...CAT.values()].filter((p) => p.cat === S.cat);
  return `
  <div class="body">
    <div class="cats">
      ${CATS.map((c) => `<button class="cat ${c === S.cat ? 'on' : ''}" data-act="cat" data-arg="${esc(c)}" aria-label="${esc(c)}">${esc(c)}${porCat[c] ? `<span class="cnt num">${porCat[c]}</span>` : ''}</button>`).join('')}
    </div>
    ${S.cat === 'Cantaritos' ? matriz(S, CAT, enComanda) : `<div class="grid">
      ${productos.map((p) => `
        <button class="prod ${p.available ? '' : 'off'} ${enComanda[p.id] ? 'in' : ''}" data-act="add" data-arg="${p.id}">
          <span class="n">${esc(p.name)}</span>
          <span class="p num">${fmtMXN(p.priceCents)}</span>
          ${!p.available ? '<span class="tag">Agotado</span>' : enComanda[p.id] ? `<span class="qtybadge num">${enComanda[p.id]}</span>` : ''}
        </button>`).join('')}
    </div>`}
    ${hoja(S, CAT)}
  </div>`;
}

// Matriz marca × tamaño, copia del menú de pared. Un toque en un precio = un artículo.
const TAMANOS = ['ch', 'med', 'gde', 'shot'];
function matriz(S, CAT, enComanda) {
  const grupos = new Map();   // grupo → marca → { size: producto }
  for (const p of CAT.values()) {
    if (p.cat !== 'Cantaritos') continue;
    if (!grupos.has(p.group)) grupos.set(p.group, new Map());
    const marcas = grupos.get(p.group);
    if (!marcas.has(p.brand)) marcas.set(p.brand, {});
    marcas.get(p.brand)[p.size] = p;
  }
  const fav = FAVS.map((id) => {
    const p = CAT.get(id); const q = enComanda[id];
    return `<button class="fav ${q ? 'in' : ''}" data-act="add" data-arg="${id}"><span class="b">${esc(p.brand)}</span><span class="s num">${p.size.toUpperCase()} · ${pesos0(p.priceCents)}</span>${q ? `<i class="num">×${q}</i>` : ''}</button>`;
  }).join('');
  const idx = [...grupos.keys()].map((g) => `<button class="${g === S.mxGroup ? 'on' : ''}" data-act="mxJump" data-arg="${g}">${esc(S.nombresGrupo[g] || g)}</button>`).join('');
  const secs = [...grupos].map(([g, marcas]) => {
    const soloShot = [...marcas.values()].every((t) => !t.ch && !t.med && !t.gde);
    const nombre = esc(S.nombresGrupo[g] || g);
    const head = soloShot
      ? `<div class="mx-cols mx-gh shotonly"><b>${nombre}<small>solo shot</small></b><span>SHOT</span></div>`
      : `<div class="mx-cols mx-gh"><b>${nombre}</b><span>CH</span><span>MED</span><span class="gde">GDE</span><span>SHOT</span></div>`;
    const filas = [...marcas].map(([marca, t]) => {
      const tiene = TAMANOS.some((k) => t[k] && enComanda[t[k].id]);
      const celdas = (soloShot ? ['shot'] : TAMANOS).map((k) => {
        const p = t[k];
        if (!p) return '<span></span>';
        const q = enComanda[p.id];
        return `<button class="mx-c ${k} ${q ? 'in' : ''} num" data-act="add" data-arg="${p.id}" aria-label="${k.toUpperCase()} ${esc(marca)}">${pesos0(p.priceCents)}${q ? `<i>×${q}</i>` : ''}</button>`;
      }).join('');
      return `<div class="mx-cols mx-row ${soloShot ? 'shotonly' : ''} ${tiene ? 'has' : ''}"><span class="mx-name">${esc(marca)}</span>${celdas}</div>`;
    }).join('');
    return `<section class="mx-sec" data-g="${g}">${head}${filas}<div class="mx-gap"></div></section>`;
  }).join('');
  return `<div class="mx"><div class="mx-fav">${fav}</div><div class="mx-idx">${idx}</div><div class="mx-scroll">${secs}</div></div>`;
}

function hoja(S, CAT) {
  const d = S.draft;
  const n = cuenta(d.lines);
  const total = draftTotal(d, CAT);
  const destino = destinoTxt(S);
  const sinDestino = !destino;
  const base = d.addTo ? cuentaDe(S, d.addTo) : S.busy ? cuentaDe(S, S.busy.folio) : null;
  const folio = d.addTo || String(S.estado.nextFolio).padStart(4, '0');

  let cuerpo = '';
  if (S.busy && base) {
    cuerpo += `<div class="prompt"><b>${esc(base.label)} ya tiene una cuenta abierta</b><span class="num">Nº ${base.folio} de ${esc(base.mesero)}, abierta a las ${hhmm(base.openedAt)}, ${fmtMXN(accountTotal(base))}</span></div>`;
  }
  if (base) {
    // QA 10: lo ya enviado se ve con sus notas.
    cuerpo += `<div class="sec sent"><span>Ya enviado a las ${hhmm(base.openedAt)}</span><span class="num">${arts(cuenta(base.lines))}</span></div>`;
    cuerpo += base.lines.map((l) => `<div class="line done"><div class="line-main"><span class="q num">${l.qty}</span><span class="nm">${esc(l.name)}${l.notes.length ? `<span class="nt"> ↳ ${esc(l.notes.join(', '))}</span>` : ''}</span></div></div>`).join('');
    if (d.addTo) cuerpo += `<div class="sec new"><span>Nuevo</span><span class="num">${n ? arts(n) : ''}</span></div>`;
  }
  if (d.lines.length) {
    const partes = splitByDest(d.lines, CAT);
    const ds = ['cocina', 'barra'].filter((k) => partes[k] && partes[k].length);
    cuerpo += ds.map((k) => `
      ${ds.length > 1 || k === 'barra' ? `<div class="sec ${k}"><span>${DEST_TXT[k]}</span><span class="num">${arts(cuenta(partes[k]))}</span></div>` : ''}
      ${partes[k].map((l) => linea(S, CAT, l)).join('')}`).join('');
  } else if (!S.busy && !d.addTo) {
    cuerpo += sinDestino
      ? `<div class="empty">${I.tap}<ol><li>Elige la mesa</li><li>Toca los productos</li></ol></div>`
      : `<div class="empty">${I.tap}Toca un producto para agregarlo</div>`;
  }

  // Una sola acción principal (rosa).
  let acciones;
  if (S.busy) {
    acciones = `<button class="btn primary" data-act="addToOpen"><span class="stack">Agregar a Nº ${S.busy.folio}<small>Se imprime solo lo nuevo</small></span></button>
                <button class="btn quiet" data-act="separate">Abrir cuenta aparte</button>`;
  } else if (sinDestino) {
    acciones = `<button class="btn primary" data-act="modal" data-arg="mesa">Elige la mesa</button>`;
  } else if (!d.lines.length) {
    acciones = `<button class="btn primary" disabled><span class="stack">Enviar<small>Agrega productos</small></span></button>`;
  } else {
    const txt = d.addTo ? `Enviar ${n} nuevo${n === 1 ? '' : 's'} · ${destino}` : `Enviar · ${destino}`;
    acciones = `<button class="btn primary" data-act="send" ${S.enviando ? 'aria-disabled="true"' : ''}><span class="stack">${esc(txt)}<small>${S.enviando ? 'Enviando…' : arts(n)}</small></span></button>`;
  }

  const llevar = d.target && d.target.kind === 'llevar' && !d.addTo;
  return `
    <aside class="pad">
      <div class="pad-head">
        <div class="who-row">
          <button class="who-btn ${sinDestino ? 'empty-who' : ''}" data-act="modal" data-arg="mesa" ${d.addTo ? 'disabled' : ''}>${esc(destino || 'Elige mesa')}<span class="chev"></span></button>
          ${d.lines.length || d.addTo ? `<button class="discard" data-act="cancel" aria-label="Descartar comanda">${I.trash}Descartar</button>` : ''}
        </div>
        ${llevar ? `<label class="name-field"><input data-in="cliente" aria-label="Nombre del cliente" placeholder="Nombre (opcional)" value="${esc(d.target.name || '')}"></label>` : ''}
        <div class="meta num"><span class="folio">Nº ${folio}</span>${d.addTo ? '<span class="adding">Agregando a esta cuenta</span>' : `<span>${esc(d.mesero)}</span>`}</div>
      </div>
      <div class="lines">${cuerpo}</div>
      ${pendientesHtml(S.pendientes)}
      <div class="totals num"><div class="trow big"><span>${d.addTo ? 'Nuevo' : 'Total'}</span><span>${fmtMXN(total)}</span></div>${base && d.addTo ? `<div class="trow" style="color:var(--gris);font-size:17px"><span>Cuenta con lo nuevo</span><span>${fmtMXN(accountTotal({ ...base, lines: [...base.lines, { priceCents: total, qty: 1 }] }))}</span></div>` : ''}</div>
      <div class="actions">${acciones}</div>
    </aside>`;
}

function linea(S, CAT, l) {
  const p = CAT.get(l.pid);
  const editando = S.editing === l.id;
  const opciones = NOTAS_POR_CAT[p.cat] || [];
  const propias = l.notes.filter((x) => !opciones.includes(x));
  return `
    <div class="line ${S.just === l.id ? 'just' : ''}" data-line="${l.id}">
      <div class="line-main">
        <div class="stepper">
          <button class="step" data-act="dec" data-arg="${l.id}" aria-label="${l.qty === 1 ? 'Quitar producto' : 'Quitar uno'}">${l.qty === 1 ? I.trash : '−'}</button>
          <span class="qty num">${l.qty}</span>
          <button class="step" data-act="inc" data-arg="${l.id}" aria-label="Agregar uno">+</button>
        </div>
        <button class="line-name" data-act="note" data-arg="${l.id}" aria-label="Nota para ${esc(p.name)}" aria-expanded="${editando}">
          <span class="nm">${esc(p.name)}<span class="pen" aria-hidden="true">✎</span></span>
          ${l.notes.length ? `<span class="nt">↳ ${esc(l.notes.join(', '))}</span>` : ''}
        </button>
        <span class="line-amt num">${fmtMXN(l.qty * p.priceCents)}</span>
      </div>
      ${editando ? `
        <div class="chips">
          ${[...opciones, ...propias].map((q) => { const on = l.notes.includes(q); return `<button class="chip ${on ? 'on' : ''}" data-act="chip" data-arg="${l.id}|${esc(q)}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(q)}</button>`; }).join('')}
          ${S.typing === l.id
            ? `<input class="chip-input" data-in="noteText" data-line="${l.id}" aria-label="Otra nota para ${esc(p.name)}" placeholder="Escribe y pulsa Enter">`
            : `<button class="chip free" data-act="typeNote" data-arg="${l.id}" aria-label="Escribir otra nota">Escribir otra…</button>`}
        </div>` : ''}
    </div>`;
}

// Tickets que no salieron (o no se sabe). Se habla del ticket, no de la impresora.
function pendientesHtml(jobs, compacto = false) {
  if (!jobs.length) return '';
  return `<div class="pend-list">${jobs.map((j) => {
    const dest = DEST_TXT[j.dest].toLowerCase();
    const txt = j.estado === 'incierto' ? `No sé si salió el ticket de ${dest}` : `No salió el ticket de ${dest}`;
    const label = j.ticket && j.ticket.header ? j.ticket.header.label : '';
    return `<div class="banner" role="alert">
      <span><b>${txt}</b>${compacto ? '' : ` · Nº ${esc(j.folio)}${label ? ' · ' + esc(label) : ''}`}${j.estado === 'incierto' && !compacto ? '. Revisa el papel antes de reimprimir.' : ''}</span>
      <div class="row"><button class="btn danger" data-act="retry" data-arg="${esc(j.id)}">Reimprimir ${dest}</button><button class="btn quiet" data-act="resolve" data-arg="${esc(j.id)}">Ya salió</button></div>
    </div>`;
  }).join('')}</div>`;
}

// ============================== Cuentas ==============================
export function viewCuentas(S, CAT, ahoraMs) {
  const todas = S.estado.accounts.filter(a => ['abierta','pagada'].includes(a.estado));
  const abiertasL = todas.filter((a) => a.estado === 'abierta').sort((a, b) => a.openedAt.localeCompare(b.openedAt));
  const cerradas = todas.filter((a) => a.estado !== 'abierta').sort((a, b) => b.folio.localeCompare(a.folio));
  const enAbiertas = S.dia.filtro === 'abierta';
  const lista = enAbiertas ? abiertasL : cerradas;
  const sel = lista.find((a) => a.folio === S.dia.sel) || lista[0] || null;
  const faltan = pendientesPorFolio(S.pendientes);
  const cols = enAbiertas ? 'grid-template-columns:100px 1fr 110px 150px 140px' : 'grid-template-columns:100px 80px 1fr 110px 140px 150px';
  const head = enAbiertas
    ? '<span>Folio</span><span>Mesa o cliente</span><span>Mesero</span><span>Abierta hace</span><span class="r">Total</span>'
    : '<span>Folio</span><span>Hora</span><span>Mesa o cliente</span><span>Mesero</span><span class="r">Total</span><span>Estado</span>';
  const fila = (a) => `
    <div class="trow-d ${sel && a.folio === sel.folio ? 'sel' : ''}" style="${cols}" role="button" tabindex="0" data-act="daySel" data-arg="${a.folio}">
      <b class="num">${a.folio}</b>
      ${enAbiertas
        ? `<span class="account-label">${esc(a.label)}${a.carried ? '<small>Turno anterior</small>' : ''}${faltan.has(a.folio) ? ' <span class="badge fail">! Falta imprimir</span>' : ''}</span><span>${esc(a.mesero)}</span><span class="age num">${hace(a.openedAt, ahoraMs)}</span><b class="r num">${fmtMXN(accountTotal(a))}</b>`
        : `<span class="num">${hhmm(a.openedAt)}</span><span>${esc(a.label)}</span><span>${esc(a.mesero)}</span><b class="r num">${fmtMXN(accountTotal(a))}</b>${badge(a)}`}
    </div>`;
  return `
  <header class="topbar">
    <div class="title">Cuentas</div>
    ${S.estado.corteCerrado ? '<button class="report-link" data-act="nav" data-arg="corte">Ir a corte</button>' :
      '<button class="report-link" data-act="nameAccount">+ Cuenta a nombre</button>'}
    <div class="spacer"></div>
    <div class="pills">
      <button class="pill ${enAbiertas ? 'on' : ''}" data-act="dayFilter" data-arg="abierta">Por cobrar<span class="c num">${abiertasL.length}</span></button>
      <button class="pill ${!enAbiertas ? 'on' : ''}" data-act="dayFilter" data-arg="cerrada">Cerradas<span class="c num">${cerradas.length}</span></button>
    </div>
  </header>
  <div class="body">
    <div class="table">
      <div class="thead" style="${cols}">${head}</div>
      ${lista.length ? lista.map(fila).join('') : `<div class="empty">${enAbiertas ? '✓ No hay cuentas por cobrar' : 'Aún no hay cuentas cerradas en este turno'}</div>`}
    </div>
    ${sel ? detalle(S, CAT, sel, faltan.get(sel.folio) || []) : ''}
  </div>`;
}

const badge = (a) => a.estado === 'pagada'
  ? `<span class="badge pagada">✓ Pagada · ${esc(METODO_TXT[a.method] || a.method)}</span>`
  : `<span class="badge abierta">● Abierta</span>`;

function detalle(S, CAT, a, faltan) {
  const abierta = a.estado === 'abierta';
  const total = accountTotal(a);
  return `
    <aside class="detail">
      <h3>${esc(a.label)}</h3>
      <div class="meta num"><span class="folio">Nº ${a.folio}</span><span>${esc(a.mesero)}</span><span>${hhmm(a.openedAt)}</span>${abierta ? '' : badge(a)}</div>
      ${a.carried ? `<div class="carry-date">Pendiente desde el ${esc(a.openedAt.slice(0,10))}</div>` : ''}
      <div class="items">
        ${a.lines.map((l) => `<div class="ditem"><b class="num">${l.qty}×</b><span class="nm">${esc(l.name)}${l.notes.length ? `<small>↳ ${esc(l.notes.join(', '))}</small>` : ''}</span><span class="amt num">${fmtMXN(l.qty * l.priceCents)}</span></div>`).join('')}
      </div>
      ${pendientesHtml(faltan, true)}
      ${a.discount ? `<b>Descuento · ${a.discount}%</b>` : ''}
      <button class="btn ghost receipt" data-act="receipt" data-arg="${a.folio}">Imprimir ticket</button>
      <div class="trow big num" style="font-size:30px"><span>Total</span><span>${fmtMXN(total)}</span></div>
      ${a.cashCents ? `<div class="tip-line">Efectivo <b>${fmtMXN(a.cashCents)}</b></div>
        <div class="tip-line">Consumo con tarjeta <b>${fmtMXN(total - a.cashCents)}</b></div>` : ''}
      ${a.receivedCents !== undefined ? `<div class="tip-line">Recibido <b>${fmtMXN(a.receivedCents)}</b></div>
        <div class="tip-line">Cambio <b>${fmtMXN(a.receivedCents - total)}</b></div>` : ''}
      ${abierta && S.estado.corteCerrado ? '<button class="btn primary" data-act="openTurno">Abrir turno nuevo</button>' : abierta ? `
        <button class="btn primary" data-act="cobrar" data-arg="${a.folio}">Cobrar · ${fmtMXN(total)}</button>
        <button class="btn ghost" data-act="addMore" data-arg="${a.folio}">+ Agregar más</button>
        <button class="btn ghost receipt" data-act="nameAccount" data-arg="${a.folio}">${a.label.startsWith('Cliente · ') ? 'Cambiar nombre' : 'Dejar a nombre de cliente'}</button>`
        : `${a.tipCents ? `<div class="tip-line">Propina (${a.tipBasisPoints / 100}%) <b>${fmtMXN(a.tipCents)}</b></div><div class="tip-line">Cargo en tarjeta <b>${fmtMXN(total - (a.cashCents || 0) + a.tipCents)}</b></div>` : ''}<div class="strip pagada">✓ Pagada · ${esc(METODO_TXT[a.method] || a.method)}</div>`}
    </aside>`;
}

// ============================== Corte ==============================
export function viewCorte(S, fechaTxt) {
  const r = resumenCorte(S.estado.accounts);
  const amounts = paymentSummary(S.estado.accounts);
  const ab = abiertas(S);
  const cerrado = S.estado.corteCerrado;
  const aviso = cerrado
    ? `<div class="notice ok">✓ Corte cerrado. ${ab.length ? 'Las cuentas pendientes pasarán al siguiente turno.' : 'Abre un turno nuevo para seguir vendiendo.'}</div>`
    : ab.length
      ? `<div class="notice pend"><span class="spacer"><b>${ab.length === 1 ? 'Falta 1 cuenta' : `Faltan ${ab.length} cuentas`} por cobrar:</b> ${ab.slice(0, 3).map(a => esc(a.label)).join(', ')}${ab.length > 3 ? ' y ' + (ab.length - 3) + ' más' : ''}</span><button class="btn ghost" data-act="seeOpen">Ver por cobrar</button></div>`
      : '<div class="notice ok">✓ Todo cobrado. Listo para cerrar</div>';
  const maxTop = Math.max(1, ...r.top.map((p) => p.cents));
  return `
  <header class="topbar">
    <div class="title">Corte del turno</div>
    <div class="subtitle">${esc(fechaTxt)}</div><div class="spacer"></div><button class="report-link" data-act="reports">Cierre y reportes ↗</button>
  </header>
  <div class="corte">
    ${aviso}
    ${pendientesHtml(S.pendientes.filter(j => j.dest === 'propinas'))}
    <div class="kpis num">
      <div class="kpi hero"><div class="k">Total vendido</div><div class="v">${fmtMXN(r.totalCents)}</div></div>
      <div class="kpi"><div class="k">Cuentas pagadas</div><div class="v">${r.cuentas}</div></div>
      <div class="kpi"><div class="k">Ticket promedio</div><div class="v">${fmtMXN(r.promedioCents)}</div></div>
      <div class="kpi"><div class="k">Por cobrar</div><div class="v">${r.abiertas}</div></div>
    </div>
    <div class="panels">
      <div class="panel">
        <h4>Ventas por método de pago</h4>
        <div class="metodos">${METODOS.map((m) => `<div class="srow num"><span>${m.label}</span><b class="r">${fmtMXN(r.porMetodo[m.id] || 0)}</b></div>`).join('')}
          <div class="srow num tips-divider"><span>Propinas de tarjeta entregadas en efectivo</span><b class="r">${fmtMXN(amounts.tips)}</b></div>
          <div class="srow num"><span>Total en terminal</span><b class="r">${fmtMXN(amounts.terminal)}</b></div>
          <div class="srow num"><span>Efectivo neto del turno</span><b class="r">${fmtMXN(amounts.drawer)}</b></div>
        </div>
      </div>
      <div class="panel">
        <h4>Lo más vendido <span>cantidad e importe</span></h4>
        <div style="overflow:auto">${r.top.length ? r.top.map((p) => `<div class="srow num"><span>${esc(p.name)}</span><span class="r">${p.qty}</span><b class="r">${fmtMXN(p.cents)}</b><div class="bar"><i style="width:${(p.cents / maxTop * 100).toFixed(1)}%"></i></div></div>`).join('') : '<div class="empty">Aún no hay ventas pagadas</div>'}</div>
      </div>
    </div>
    <div class="corte-actions">
      ${cerrado
        ? '<button class="btn primary" data-act="openTurno">Abrir turno nuevo</button>'
        : `<button class="btn ghost" data-act="modal" data-arg="corte">Cerrar corte…</button>`}
    </div>
  </div>`;
}

// ============================== Ventanas ==============================
function paymentKeys() {
  const key = (value, label = value) => `<button data-act="paymentKey" data-arg="${value}">${label}</button>`;
  return `<div class="tip-keys">${[1,2,3,4,5,6,7,8,9,'.',0].map(v => key(v)).join('')}${key('back','Borrar')}</div>`;
}

function cashPayment(S, a) {
  const amount = accountTotal(a);
  const entry = S.pago.entry;
  const received = toCents(Number(entry));
  const change = received - amount;
  const enough = entry !== '' && change >= 0;
  return `<div class="card-payment num">
    <div class="tip-summary">
      <div class="tip-line"><span>Total a cobrar</span><b>${fmtMXN(amount)}</b></div>
      <div class="tip-line"><span>Recibido</span><b>${fmtMXN(received)}</b></div>
      <div class="cash-change ${enough ? 'ready' : ''}" aria-live="polite">
        ${change < 0 ? 'Falta por recibir' : 'Cambio a entregar'}
        <strong>${fmtMXN(Math.abs(change))}</strong>
      </div>
      <button class="btn primary" data-act="confirmCash" ${!enough || S.ocupado ? 'disabled' : ''}>Confirmar cobro · ${fmtMXN(amount)}</button>
      <button class="btn quiet" data-act="modal" data-arg="pago">Volver</button>
    </div>
    <div class="tip-pad">
      <div class="tip-line">Paga con <output>&#36;${entry || '0'}</output></div>
      <div class="cash-presets">
        <button data-act="cashPreset" data-arg="${(amount / 100).toFixed(2)}">Exacto</button>
        ${[100,200,500,1000].map(v => `<button data-act="cashPreset" data-arg="${v}">&#36;${v}</button>`).join('')}
      </div>
      ${paymentKeys()}
    </div>
  </div>`;
}


function splitPayment(S, a) {
  const total = accountTotal(a);
  const cash = toCents(Number(S.pago.entry));
  const valid = cash > 0 && cash < total;
  return `<div class="card-payment num">
    <div class="tip-summary">
      <div class="tip-line">Total de la cuenta <b>${fmtMXN(total)}</b></div>
      <div class="tip-line">Efectivo <b>${fmtMXN(cash)}</b></div>
      <div class="cash-change ${valid ? 'ready' : ''}" aria-live="polite">
        Resto con tarjeta <strong>${fmtMXN(Math.max(0, total - cash))}</strong>
        ${cash >= total ? 'Ingresa menos del total para dividir el pago.' : 'La propina se calcula sobre este importe.'}
      </div>
      <button class="btn primary" data-act="splitNext" ${valid ? '' : 'disabled'}>Continuar con tarjeta</button>
      <button class="btn quiet" data-act="modal" data-arg="pago">Volver</button>
    </div>
    <div class="tip-pad">
      <div class="tip-line">Parte en efectivo <output>&#36;${S.pago.entry || '0'}</output></div>
      <div class="cash-presets">
        ${[50,100,200,500,1000].map(v => `<button data-act="cashPreset" data-arg="${v}" ${v * 100 >= total ? 'disabled' : ''}>&#36;${v}</button>`).join('')}
      </div>
      ${paymentKeys()}
    </div>
  </div>`;
}

function cardPayment(S, a) {
  const percent = S.pago.entry;
  const cash = S.pago.cashCents || 0;
  const amount = accountTotal(a) - cash;
  const tip = cardTip(a, Math.round(Number(percent) * 100), cash);
  return `<div class="card-payment num">
    <div class="tip-summary">
      ${cash ? `<div class="tip-line">Efectivo <b>${fmtMXN(cash)}</b></div>` : ''}
      <div class="tip-line"><span>${cash ? 'Consumo con tarjeta' : 'Consumo'}</span><b>${fmtMXN(amount)}</b></div>
      <div class="tip-line"><span>Propina</span><b>${fmtMXN(tip)}</b></div>
      <div class="tip-charge">Total a cobrar con tarjeta<strong>${fmtMXN(amount + tip)}</strong></div>
      <div class="drawer-out">Entregar de caja <b>${fmtMXN(tip)}</b></div>
      <button class="btn primary" data-act="confirmCard" ${S.ocupado ? 'disabled' : ''}>${cash ? 'Confirmar pago mixto' : 'Confirmar cobro · ' + fmtMXN(amount + tip)}</button>
      <button class="btn quiet" data-act="${cash ? 'splitBack' : 'modal'}" data-arg="pago">Volver</button>
    </div>
    <div class="tip-pad">
      <div class="tip-line">Propina <output aria-live="polite">${percent || '0'} %</output></div>
      <div class="tip-presets">${['0','10','15','20'].map(v => `<button class="${Number(percent) === Number(v) ? 'on' : ''}" data-act="tipPreset" data-arg="${v}">${v === '0' ? 'Sin propina' : v + '%'}</button>`).join('')}</div>
      ${paymentKeys()}
    </div>
  </div>`;
}


export function overlay(S) {
  const sheet = (titulo, cuerpo) => `<div class="scrim" data-act="closeModal"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(titulo)}" data-act="noop"><h2>${esc(titulo)}</h2>${cuerpo}</div></div>`;
  if (S.modal === 'options') return '<div class="scrim" data-act="closeModal"><div class="sheet menu-sheet" data-act="noop">' + options(S, true) + '</div></div>';
  if (S.selection && ['choose','info','move','split','cancel','waiter','discount'].includes(S.modal)) return tableDialog(S, sheet);
  if (S.modal === 'customer') {
    const a = cuentaDe(S, S.naming);
    const current = a?.label.startsWith('Cliente · ') ? a.label.slice('Cliente · '.length) : '';
    return sheet(a ? 'Cuenta Nº ' + a.folio : 'Cuenta a nombre', `<div class="operation-form">
      <label for="customerName">Nombre del cliente</label>
      <input id="customerName" maxlength="36" autocomplete="off" value="${esc(current)}">
      <p>${a?.tableId ? 'La cuenta dejará de ocupar esta mesa.' : 'Puedes cobrar esta cuenta en otro turno.'}</p>
      <button class="btn primary" data-act="saveName">${a ? 'Guardar nombre' : 'Capturar productos'}</button>
      <button class="btn quiet" data-act="closeModal">Volver</button></div>`);
  }
  if (S.modal === 'mesa') {
    const ocupadas = mesasOcupadas(S.estado.accounts);
    const t = S.draft.target;
    return sheet('¿Para qué mesa?', `<div class="mesa-grid">
      <button class="llevar ${t && t.kind === 'llevar' ? 'on' : ''}" data-act="setLlevar">Para llevar</button>
      <button class="llevar" data-act="nameAccount">Cuenta a nombre</button>
      ${S.plan.tables.map(({ id: m, name }) => {
        const on = t && t.kind === 'mesa' && t.n === m;
        return `<button class="${on ? 'on' : ocupadas.has(m) ? 'busy' : ''}" data-act="setMesa" data-arg="${m}" aria-label="${esc(name)}">${esc(name)}<small>${ocupadas.has(m) ? 'Ocupada' : 'Libre'}</small></button>`;
      }).join('')}
    </div>`);
  }
  if (S.modal === 'mesero') {
    return sheet('¿Quién atiende?', `<div class="list-pick">${MESEROS.map((m) => `<button class="${m === S.mesero ? 'on' : ''}" data-act="setMesero" data-arg="${esc(m)}">${esc(m)}</button>`).join('')}</div>`);
  }
  if (S.modal === 'mixedCash') {
    const a = cuentaDe(S, S.pago.folio);
    return sheet('Pago mixto · ' + a.label, splitPayment(S, a));
  }
  if (S.modal === 'cash') {
    const a = cuentaDe(S, S.pago.folio);
    return sheet('Efectivo · ' + a.label, cashPayment(S, a));
  }
  if (S.modal === 'tip') {
    const a = cuentaDe(S, S.pago.folio);
    return sheet((S.pago.cashCents ? 'Pago mixto · ' : 'Tarjeta · ') + a.label, cardPayment(S, a));
  }
  if (S.modal === 'pago') {
    const a = cuentaDe(S, S.pago.folio);
    if (!a) return '';
    return sheet(`Cobrar ${a.label}`, `<div class="total-pago num">${fmtMXN(accountTotal(a))}</div>
      <div class="pago-grid">${OPCIONES_PAGO.map((m) => `<button class="btn ghost" data-act="pagar" data-arg="${m.id}" ${S.ocupado ? 'aria-disabled="true"' : ''}>${m.label}</button>`).join('')}
      <button class="btn quiet" data-act="closeModal">Volver</button></div>`);
  }
  if (S.modal === 'corte') {
    const pending = abiertas(S);
    if (pending.length) {
      const total = pending.reduce((sum,a) => sum + accountTotal(a), 0);
      return sheet(pending.length === 1 ? 'Queda 1 cuenta abierta' : 'Quedan ' + pending.length + ' cuentas abiertas', `
        <div class="carry-warning">
          <div class="carry-total">Pendiente de cobro <strong>${fmtMXN(total)}</strong></div>
          <div class="carry-list">${pending.map(a => `<div><span>Nº ${a.folio} · ${esc(a.label)}</span><b>${fmtMXN(accountTotal(a))}</b></div>`).join('')}</div>
          <p>Estas cuentas pasarán al siguiente turno. La venta se registrará cuando se cobren.</p>
          <button class="btn ghost" data-act="seeOpen">Revisar cuentas</button>
          <button class="btn primary" data-act="closeCorte" ${S.ocupado ? 'disabled' : ''}>Cerrar turno y conservar cuentas</button>
          <button class="btn quiet" data-act="closeModal">Volver</button>
        </div>`);
    }
    return sheet('¿Cerrar el corte de este turno?', `<p>Se imprimirá un ticket con el total de propinas en tarjeta de este turno. Después podrás abrir otro turno.</p>
      <div class="sheet-actions"><button class="btn primary" data-act="closeCorte" ${S.ocupado ? 'aria-disabled="true"' : ''}>Sí, cerrar corte</button><button class="btn quiet" data-act="closeModal">Volver</button></div>`);
  }
  return '';
}

export function toasts(aviso, deshacerMsg) {
  return `${aviso ? `<div class="toast" role="status"><span>${aviso}</span></div>` : ''}
    ${deshacerMsg ? `<div class="toast" role="status"><span>${deshacerMsg}</span><button class="undo" data-act="undo">Deshacer</button></div>` : ''}`;
}
