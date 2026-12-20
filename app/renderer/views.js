// Vistas: funciones puras que reciben el estado de la UI y devuelven HTML.
// Convenciones del prototipo: data-act / data-arg para acciones, data-in para campos.
import { fmtMXN } from '../domain/money.js';
import { accountTotal } from '../domain/ledger.js';
import { draftTotal } from '../domain/draft.js';
import { splitByDest } from '../domain/routing.js';
import { notasPara, MESEROS, MESAS, METODOS, RESTAURANTE, ubicar } from './ui-config.js';
import { formaBento, mesasOcupadas, hace, resumenCorte, pendientesPorFolio } from './model.js';
import { I } from './icons.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos0 = (c) => '$' + String(Math.round(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const arts = (n) => n + (n === 1 ? ' artículo' : ' artículos');
const cuenta = (lines) => lines.reduce((a, l) => a + l.qty, 0);
const hhmm = (iso) => iso.slice(11, 16);
const DEST_TXT = { cocina: 'Cocina', barra: 'Barra' };
const METODO_TXT = Object.fromEntries(METODOS.map((m) => [m.id, m.label]));

const abiertas = (S) => S.estado.accounts.filter((a) => a.estado === 'abierta');
export const cuentaDe = (S, folio) => S.estado.accounts.find((a) => a.folio === folio) || null;

// Cómo se llama el destino de la comanda en curso (la mesa es lo más visible de la hoja).
export function destinoTxt(S) {
  const d = S.draft;
  if (d.addTo) { const a = cuentaDe(S, d.addTo); return a ? a.label : 'Nº ' + d.addTo; }
  if (!d.target) return null;
  if (d.target.kind === 'mesa') return 'Mesa ' + d.target.n;
  const n = String(d.target.name || '').trim();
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
// Flujo del POS del cliente: familia → subfamilia → producto, en una sola pantalla. Las familias
// siempre a la izquierda (no hay "Regresar a familias"); las subfamilias como pestañas.

// Precio de un botón: sin ".00" si es entero (menos ruido); con centavos si los tiene.
const precioCorto = (c) => (c % 100 ? fmtMXN(c) : pesos0(c));

// Última línea que el mesero tocó, solo si sigue en ESTE borrador: tras Enviar o Descartar los
// IDs de línea vuelven a empezar y un ID viejo apuntaría a otra cosa.
export function ultimaLinea(S) {
  const u = S.ultimo;
  if (!u || !S.draft || u.cmd !== S.draft.commandId) return null;
  return S.draft.lines.find((l) => l.id === u.id) || null;
}

export function viewComanda(S, CAT, NAV) {
  const enComanda = {}, porFam = {};
  for (const l of S.draft.lines) {
    enComanda[l.pid] = (enComanda[l.pid] || 0) + l.qty;
    const u = ubicar(CAT.get(l.pid));
    if (u) porFam[u.fam] = (porFam[u.fam] || 0) + l.qty;
  }
  const fam = NAV.find((f) => f.id === S.fam) || NAV[0];
  // Con un solo tipo no hay nada que elegir: se entra directo a sus productos.
  const unico = fam.subs.length === 1;
  const sub = fam.subs.find((s) => s.key === S.sub) || (unico ? fam.subs[0] : null);
  const nombreFam = fam.tam ? `${fam.label} ${fam.tam}` : fam.label;

  // Solo texto: la talla grande ya distingue CH/MED/GDE, y el color está reservado para estados.
  const familias = NAV.map((f) => {
    const on = f.id === fam.id;
    const nombre = f.tam ? `${f.label} ${f.tam}` : f.label;
    const texto = f.tam ? `<span class="fam-n"><small>${esc(f.label)}</small><b>${f.tam}</b></span>` : `<span class="fam-n">${esc(f.label)}</span>`;
    return `${f.id === 'licores' ? '<div class="fam-sep" aria-hidden="true"></div>' : ''}
      <button class="fam ${f.tam ? 'tam' : ''} ${on ? 'on' : ''}" data-act="fam" data-arg="${f.id}" aria-label="${esc(nombre)}" aria-pressed="${on}">${texto}${porFam[f.id] ? `<span class="cnt num">${porFam[f.id]}</span>` : ''}</button>`;
  }).join('');

  let contenido;
  if (fam.subs.length && !sub) {
    // Paso 1: el tipo de licor (o la sección). Las botellas no se ven hasta elegirlo.
    const forma = formaBento(fam.subs.length);
    contenido = `<div class="ruta"><h2>${esc(nombreFam)}</h2></div>
      <div class="tipos ${fam.subs.length > 2 ? 'bento' : 'par'}">${fam.subs.map((s, i) => {
        const n = s.items.length;
        const q = s.items.reduce((a, p) => a + (enComanda[p.id] || 0), 0);
        return `<button class="tipo ${forma[i]}" data-act="sub" data-arg="${s.key}" aria-label="${esc(s.label)}" ${n ? '' : 'disabled'}>
          <b>${esc(s.label)}</b><span class="num">${n ? `${n} ${n === 1 ? 'opción' : 'opciones'}` : 'Aún no hay productos'}</span>
          ${q ? `<span class="qtybadge num">${q}</span>` : ''}</button>`;
      }).join('')}</div>`;
  } else {
    // Paso 2: las marcas. La miga regresa a las tarjetas; tocar la familia también.
    // Si conviven tallas (whisky: shot y botella), cada botón dice la suya.
    const mezcla = sub && new Set(sub.items.map((p) => p.size)).size > 1;
    const botones = (sub ? sub.items : []).map((p) => {
      const q = enComanda[p.id];
      // Cantarito: la talla ya la dice la familia; el botón muestra solo la marca, como su POS.
      const aria = p.brand ? ` aria-label="${p.size.toUpperCase()} ${esc(p.brand)}"` : '';
      return `<button class="prod ${p.available ? '' : 'off'} ${q ? 'in' : ''}" data-act="add" data-arg="${p.id}"${aria}>
          <span class="n">${esc(p.brand || p.name)}</span>
          <span class="p num">${precioCorto(p.priceCents)}${mezcla ? `<span class="tam-tag">${esc(p.size)}</span>` : ''}</span>
          ${!p.available ? '<span class="tag">Agotado</span>' : q ? `<span class="qtybadge num">${q}</span>` : ''}
        </button>`;
    }).join('');
    const vacio = `<div class="empty"><b>Aún no hay ${esc((sub ? sub.label : fam.label).toLowerCase())}</b><span>Cuando se agreguen al menú, aparecen aquí.</span></div>`;
    const ruta = sub && !unico
      ? `<div class="ruta"><button class="miga" data-act="sub" data-arg="" aria-label="Volver a ${esc(nombreFam)}"><span aria-hidden="true">‹</span>${esc(nombreFam)}</button><h2>${esc(sub.label)}</h2></div>`
      : `<div class="ruta"><h2>${esc(nombreFam)}</h2></div>`;
    contenido = `${ruta}<div class="grid">${botones || vacio}</div>`;
  }

  return `
  <div class="body">
    <nav class="fams" aria-label="Familias">${familias}</nav>
    <section class="catalogo" aria-label="${esc(nombreFam)}">
      ${contenido}
      ${herramientas(S, CAT)}
    </section>
    ${hoja(S, CAT)}
  </div>`;
}

// Atajos del POS del cliente que ahorran toques. Borrar y Comentario ya están en cada línea.
function herramientas(S, CAT) {
  const ult = ultimaLinea(S);
  const armado = S.mult > 1;
  return `<div class="tools">
    <button class="tool" data-act="repetir" ${ult ? '' : 'disabled'}>${I.repeat}<span class="stack"><b>Repetir último</b><small>${ult ? esc(CAT.get(ult.pid).name) : 'Aún no hay nada que repetir'}</small></span></button>
    ${armado
      ? `<button class="tool armed" data-act="multOff" aria-label="Quitar cantidad ×${S.mult}"><span class="x num">×${S.mult}</span><span class="stack"><b>${S.mult} del siguiente</b><small>Toca un producto</small></span><span class="off" aria-hidden="true">✕</span></button>`
      : `<button class="tool" data-act="modal" data-arg="cantidad" aria-label="Cantidad"><span class="x">×</span><span class="stack"><b>Cantidad</b><small>Varios iguales</small></span></button>`}
  </div>`;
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
    cuerpo += `<div class="prompt"><b>Mesa ${S.busy.mesa} ya tiene una cuenta abierta</b><span class="num">Nº ${base.folio} de ${esc(base.mesero)}, abierta a las ${hhmm(base.openedAt)}, ${fmtMXN(accountTotal(base))}</span></div>`;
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
      <div class="totals num"><div class="trow big"><span>${d.addTo ? 'Nuevo' : 'Total'}</span><span>${fmtMXN(total)}</span></div>${base && d.addTo ? `<div class="trow" style="color:var(--gris);font-size:17px"><span>Cuenta con lo nuevo</span><span>${fmtMXN(accountTotal(base) + total)}</span></div>` : ''}</div>
      <div class="actions">${acciones}</div>
    </aside>`;
}

function linea(S, CAT, l) {
  const p = CAT.get(l.pid);
  const editando = S.editing === l.id;
  const opciones = notasPara(p);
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
  const todas = S.estado.accounts;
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
        ? `<span>${esc(a.label)}${faltan.has(a.folio) ? ' <span class="badge fail">! Falta imprimir</span>' : ''}</span><span>${esc(a.mesero)}</span><span class="age num">${hace(a.openedAt, ahoraMs)}</span><b class="r num">${fmtMXN(accountTotal(a))}</b>`
        : `<span class="num">${hhmm(a.openedAt)}</span><span>${esc(a.label)}</span><span>${esc(a.mesero)}</span><b class="r num">${fmtMXN(accountTotal(a))}</b>${badge(a)}`}
    </div>`;
  return `
  <header class="topbar">
    <div class="title">Cuentas de hoy</div>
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
      <div class="items">
        ${a.lines.map((l) => `<div class="ditem"><b class="num">${l.qty}×</b><span class="nm">${esc(l.name)}${l.notes.length ? `<small>↳ ${esc(l.notes.join(', '))}</small>` : ''}</span><span class="amt num">${fmtMXN(l.qty * l.priceCents)}</span></div>`).join('')}
      </div>
      ${pendientesHtml(faltan, true)}
      <div class="trow big num" style="font-size:30px"><span>Total</span><span>${fmtMXN(total)}</span></div>
      ${abierta ? `
        <button class="btn primary" data-act="cobrar" data-arg="${a.folio}">Cobrar · ${fmtMXN(total)}</button>
        <button class="btn ghost" data-act="addMore" data-arg="${a.folio}">+ Agregar más</button>`
        : `<div class="strip pagada">✓ Pagada · ${esc(METODO_TXT[a.method] || a.method)}</div>`}
    </aside>`;
}

// ============================== Corte ==============================
export function viewCorte(S, fechaTxt) {
  const r = resumenCorte(S.estado.accounts);
  const ab = abiertas(S);
  const cerrado = S.estado.corteCerrado;
  const aviso = cerrado
    ? '<div class="notice ok">✓ Corte cerrado. Abre un turno nuevo para seguir vendiendo.</div>'
    : ab.length
      ? `<div class="notice pend"><span class="spacer"><b>${ab.length === 1 ? 'Falta 1 cuenta' : `Faltan ${ab.length} cuentas`} por cobrar:</b> ${ab.map((a) => esc(a.label)).join(', ')}</span><button class="btn ghost" data-act="seeOpen">Ver por cobrar</button></div>`
      : '<div class="notice ok">✓ Todo cobrado. Listo para cerrar</div>';
  const maxTop = Math.max(1, ...r.top.map((p) => p.cents));
  return `
  <header class="topbar">
    <div class="title">Corte del turno</div>
    <div class="subtitle">${esc(fechaTxt)}</div>
  </header>
  <div class="corte">
    ${aviso}
    <div class="kpis num">
      <div class="kpi hero"><div class="k">Total vendido</div><div class="v">${fmtMXN(r.totalCents)}</div></div>
      <div class="kpi"><div class="k">Cuentas pagadas</div><div class="v">${r.cuentas}</div></div>
      <div class="kpi"><div class="k">Ticket promedio</div><div class="v">${fmtMXN(r.promedioCents)}</div></div>
      <div class="kpi"><div class="k">Por cobrar</div><div class="v">${r.abiertas}</div></div>
    </div>
    <div class="panels">
      <div class="panel">
        <h4>Por método de pago</h4>
        <div class="metodos">${METODOS.map((m) => `<div class="srow num"><span>${m.label}</span><b class="r">${fmtMXN(r.porMetodo[m.id] || 0)}</b></div>`).join('')}</div>
      </div>
      <div class="panel">
        <h4>Lo más vendido <span>cantidad e importe</span></h4>
        <div style="overflow:auto">${r.top.length ? r.top.map((p) => `<div class="srow num"><span>${esc(p.name)}</span><span class="r">${p.qty}</span><b class="r">${fmtMXN(p.cents)}</b><div class="bar"><i style="width:${(p.cents / maxTop * 100).toFixed(1)}%"></i></div></div>`).join('') : '<div class="empty">Aún no hay ventas pagadas</div>'}</div>
      </div>
    </div>
    <div class="corte-actions">
      ${cerrado
        ? '<button class="btn primary" data-act="openTurno">Abrir turno nuevo</button>'
        : `<button class="btn ghost" data-act="modal" data-arg="corte" ${ab.length ? 'disabled' : ''}><span class="stack">Cerrar corte…${ab.length ? '<small>Cobra las abiertas</small>' : ''}</span></button>`}
    </div>
  </div>`;
}

// ============================== Ventanas ==============================
export function overlay(S) {
  const sheet = (titulo, cuerpo) => `<div class="scrim" data-act="closeModal"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(titulo)}" data-act="noop"><h2>${esc(titulo)}</h2>${cuerpo}</div></div>`;
  if (S.modal === 'mesa') {
    const ocupadas = mesasOcupadas(S.estado.accounts);
    const t = S.draft.target;
    return sheet('¿Para qué mesa?', `<div class="mesa-grid">
      <button class="llevar ${t && t.kind === 'llevar' ? 'on' : ''}" data-act="setLlevar">Para llevar</button>
      ${MESAS.map((m) => {
        const on = t && t.kind === 'mesa' && t.n === m;
        return `<button class="${on ? 'on' : ocupadas.has(m) ? 'busy' : ''}" data-act="setMesa" data-arg="${m}" aria-label="Mesa ${m}">${m}<small>${ocupadas.has(m) ? 'Ocupada' : 'Libre'}</small></button>`;
      }).join('')}
    </div>`);
  }
  if (S.modal === 'cantidad') {
    return sheet('¿Cuántos del siguiente producto?', `<div class="mult-grid">${[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) =>
      `<button class="num" data-act="setMult" data-arg="${n}" aria-label="${n}">×${n}</button>`).join('')}</div>
      <div class="sheet-actions"><button class="btn quiet" data-act="closeModal">Volver</button></div>`);
  }
  if (S.modal === 'mesero') {
    return sheet('¿Quién atiende?', `<div class="list-pick">${MESEROS.map((m) => `<button class="${m === S.mesero ? 'on' : ''}" data-act="setMesero" data-arg="${esc(m)}">${esc(m)}</button>`).join('')}</div>`);
  }
  if (S.modal === 'pago') {
    const a = cuentaDe(S, S.pago.folio);
    if (!a) return '';
    return sheet(`Cobrar ${a.label}`, `<div class="total-pago num">${fmtMXN(accountTotal(a))}</div>
      <div class="pago-grid">${METODOS.map((m) => `<button class="btn ghost" data-act="pagar" data-arg="${m.id}" ${S.ocupado ? 'aria-disabled="true"' : ''}>${m.label}</button>`).join('')}
      <button class="btn quiet" data-act="closeModal">Volver</button></div>`);
  }
  if (S.modal === 'corte') {
    return sheet('¿Cerrar el corte de este turno?', `<p>Ya no se podrán enviar comandas en este turno. Después podrás abrir uno nuevo.</p>
      <div class="sheet-actions"><button class="btn primary" data-act="closeCorte" ${S.ocupado ? 'aria-disabled="true"' : ''}>Sí, cerrar corte</button><button class="btn quiet" data-act="closeModal">Volver</button></div>`);
  }
  return '';
}

export function toasts(aviso, deshacerMsg) {
  return `${aviso ? `<div class="toast" role="status"><span>${aviso}</span></div>` : ''}
    ${deshacerMsg ? `<div class="toast" role="status"><span>${deshacerMsg}</span><button class="undo" data-act="undo">Deshacer</button></div>` : ''}`;
}
