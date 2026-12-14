// Prototipo de diseño · Sistema de comandas · Cabo Cantaritos · revisión 3
// Principios: lo rutinario cuesta un toque; los errores se deshacen en vez de
// confirmarse; un solo rosa (la acción siguiente) por vista; lo normal sin color.
// Sin dependencias: estado global + funciones que devuelven HTML + delegación (data-act).
(function () {
  'use strict';
  const D = window.DATA;
  const $ = (s) => document.querySelector(s);
  const fmt0 = (n) => '$' + n.toLocaleString('es-MX', { maximumFractionDigits: 0 });
  const fmt = (n) => '$' + n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const prod = (id) => D.PRODUCTS.find((p) => p.id === id);
  const byName = (n) => D.PRODUCTS.find((p) => p.name === n);
  const sum = (lines) => lines.reduce((a, l) => a + l.qty * prod(l.pid).price, 0);
  const count = (lines) => lines.reduce((a, l) => a + l.qty, 0);
  const folioStr = (n) => '#' + String(n).padStart(4, '0');
  const folioNum = (f) => f.replace('#', '');
  const hhmm = (d = new Date()) => d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
  const ddmmyyyy = (d = new Date()) => d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const arts = (n) => n + (n === 1 ? ' artículo' : ' artículos');
  const DESTS = ['cocina', 'barra'];

  // ---------------------------------------------------------------------------
  // Ruteo de impresión: decide qué líneas van a la comanda de COCINA y cuáles a
  // la de BARRA. Lo usan las secciones de la hoja, el envío y la reimpresión.
  //
  // TODO(human): implementar el reparto por destino.
  //   Entrada: lines = [{ id, pid, qty, note }]   (prod(l.pid).dest es 'cocina' | 'barra')
  //   Salida:  { cocina: [...], barra: [...] }
  // Ahora mismo todo cae en cocina, así que la sección/comanda de barra nunca aparece.
  function splitByDest(lines) {
    return { cocina: lines, barra: [] };
  }
  // ---------------------------------------------------------------------------
  const destsOf = (lines) => { const s = splitByDest(lines); return DESTS.filter((d) => s[d] && s[d].length); };

  let uid = 0;
  const mkLines = (spec) => spec.map(([n, qty, note]) => ({ id: ++uid, pid: byName(n).id, qty, note }));
  function genItems(seed) {
    let x = seed * 9301 + 49297;
    const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
    const n = 3 + Math.floor(rnd() * 3), used = new Set(), out = [];
    while (out.length < n) {
      const p = D.PRODUCTS[Math.floor(rnd() * D.PRODUCTS.length)];
      if (used.has(p.id) || (p.matrix && p.size !== 'med')) continue;
      used.add(p.id);
      const notes = D.NOTES_BY_CAT[p.cat];
      out.push({ id: ++uid, pid: p.id, qty: 1 + Math.floor(rnd() * 2), note: rnd() > 0.75 ? notes[Math.floor(rnd() * notes.length)] : '' });
    }
    return out;
  }
  const SEED_0047 = [['Guacamole', 1, ''], ['Arrachera', 2, 'término medio'], ['Tacos al pastor (5)', 1, 'sin cebolla'], ['Margarita', 2, 'sin hielo'], ['Agua de horchata', 1, '']];
  // Tema por horario (noche 19:00–08:00). El dueño fijaría estas horas.
  function autoTheme() { const h = new Date().getHours(); return h >= 19 || h < 8 ? 'night' : 'day'; }
  const todayAt = (h) => { const [H, M] = h.split(':').map(Number); const d = new Date(); d.setHours(H, M, 0, 0); return d.getTime(); };

  const S = {
    view: 'comanda',
    folio: 48,
    cat: 'Cantaritos',     // la especialidad abre por defecto
    lines: mkLines([['Arrachera', 2, 'término medio'], ['Enchiladas verdes', 1, ''], ['Cantarito MED · José Cuervo Especial', 2, ''], ['Guacamole', 1, '']]),
    mxGroup: 'tequila', mxScroll: 0,
    theme: autoTheme(),   // 'day' | 'night'
    mode: 'mesa', mesa: 5, cliente: '', mesero: 'Carlos',
    addTo: null,          // folio de cuenta abierta a la que se agregan productos
    busyPrompt: null,     // { mesa, folio } al elegir una mesa ocupada
    editing: null, typing: null, just: null,
    modal: null,          // 'mesa' | 'mesero' | 'corte'
    preview: null,        // { kind: 'reprint' | 'cuenta', folio }
    printFail: null,      // { folio, dest, ok: [...] }
    demoPrinterFail: false,
    corteCerrado: false,
    day: {
      filter: 'abierta', sel: null,
      rows: D.DAY_ROWS.map((r) => {
        const items = r.folio === '#0047' ? mkLines(SEED_0047) : genItems(parseInt(r.folio.slice(1), 10));
        return { ...r, items, total: sum(items), opened: todayAt(r.hora), printFail: null };
      })
    },
    cat2: { q: '', cat: 'Todas', sel: 'P-011', draft: null }
  };

  // ============================== Iconos ==============================
  const I = {
    comanda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
    dia: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h6"/></svg>',
    corte: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20h16"/><rect x="5" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="6" width="3" height="11" rx="1"/><rect x="16" y="9" width="3" height="8" rx="1"/></svg>',
    catalogo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 119.5 4a6.5 6.5 0 0010.5 10.5z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>',
    tap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5.5a1.5 1.5 0 013 0V10m0 0V8.5a1.5 1.5 0 013 0V11m0-1a1.5 1.5 0 013 0v4a6 6 0 01-6 6h-1a6 6 0 01-5-2.7L4.2 14a1.5 1.5 0 012.4-1.8L9 15"/></svg>'
  };

  // ============================== Derivados ==============================
  const openRows = () => S.day.rows.filter((r) => r.estado === 'abierta');
  const busyMap = () => { const b = {}; openRows().forEach((r) => { if (r.mesa.startsWith('Mesa ')) b[+r.mesa.slice(5)] = r.folio; }); return b; };
  const rowOf = (f) => S.day.rows.find((r) => r.folio === f);
  const whereLabel = () => (S.mode === 'mesa' ? 'Mesa ' + S.mesa : 'Para llevar' + (S.cliente ? ' · ' + S.cliente : ''));
  const needsMesa = () => S.mode === 'mesa' && !S.mesa;
  function ago(ts) {
    const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
  }

  // ============================== Riel ==============================
  function rail() {
    const nOpen = openRows().length;
    const draft = S.lines.length && S.view !== 'comanda' ? count(S.lines) : 0;
    const btn = (k, label, extra = '', cls = '') => `<button class="rail-btn ${cls} ${S.view === k ? 'on' : ''}" data-act="nav" data-arg="${k}">${I[k]}${label}${extra}</button>`;
    return `
    <nav class="rail">
      <div class="rail-logo">${esc(D.RESTAURANT)}</div>
      ${btn('comanda', 'Comanda', draft ? `<span class="rb num">${draft}</span><span class="sub">Sin enviar</span>` : '')}
      ${btn('dia', 'Cuentas', nOpen ? `<span class="rb num">${nOpen}</span>` : '')}
      <div class="rail-sep">
        <button class="rail-btn small" data-act="theme" aria-label="Cambiar a modo ${S.theme === 'day' ? 'noche' : 'día'}">${S.theme === 'day' ? I.moon + 'Noche' : I.sun + 'Día'}</button>
        ${btn('corte', 'Corte', '', 'small')}
        ${btn('catalogo', 'Catálogo', '', 'small')}
      </div>
      <button class="rail-foot" data-act="modal" data-arg="mesero" aria-label="Cambiar mesero">
        <span class="who">${esc(S.mesero)} ▾</span>
        <span class="clock num" data-hold="demo">${hhmm()}</span>
      </button>
    </nav>`;
  }

  // ============================== Nueva comanda ==============================
  function viewComanda() {
    const inTicket = {}, perCat = {};
    S.lines.forEach((l) => {
      inTicket[l.pid] = (inTicket[l.pid] || 0) + l.qty;
      const c = prod(l.pid).cat; perCat[c] = (perCat[c] || 0) + l.qty;
    });
    return `
    <div class="body">
      <div class="cats">
        ${D.CATS.map((c) => `<button class="cat ${c === S.cat ? 'on' : ''}" data-act="cat" data-arg="${esc(c)}">${esc(c)}${perCat[c] ? `<span class="cnt num">${perCat[c]}</span>` : ''}</button>`).join('')}
      </div>
      ${S.cat === 'Cantaritos' ? matrixHtml(inTicket) : `<div class="grid">
        ${D.PRODUCTS.filter((p) => p.cat === S.cat).map((p) => `
          <button class="prod ${p.available ? '' : 'off'} ${inTicket[p.id] ? 'in' : ''}" data-act="add" data-arg="${p.id}">
            ${!p.available ? '<span class="tag">Agotado</span>' : inTicket[p.id] ? `<span class="qtybadge num">${inTicket[p.id]}</span>` : ''}
            <span class="n">${esc(p.name)}</span>
            <span class="p num">${fmt(p.price)}</span>
          </button>`).join('')}
      </div>`}
      ${padHtml()}
    </div>`;
  }

  // Matriz de cantaritos: favoritos fijos + índice de grupos (salta, no filtra)
  // + un solo lienzo con scroll. Celda inexistente = no se dibuja nada.
  function matrixHtml(inTicket) {
    const B = D.BAR, sizes = ['ch', 'med', 'gde', 'shot'];
    const cid = (g, i, k) => 'C-' + g + '-' + i + '-' + k;
    const fav = D.FAVS.map((id) => {
      const p = prod(id), it = B.groups.find((g) => g.key === p.group).items[p.row], q = inTicket[id];
      return `<button class="fav ${q ? 'in' : ''}" data-act="add" data-arg="${id}">${q ? `<i class="num">×${q}</i>` : ''}<span class="b">${esc(it.name)}</span><span class="s num">${p.size.toUpperCase()} · ${fmt0(p.price)}</span></button>`;
    }).join('');
    const idx = B.groups.map((g) => `<button class="${g.key === S.mxGroup ? 'on' : ''}" data-act="mxJump" data-arg="${g.key}">${esc(g.name)}</button>`).join('');
    const groups = B.groups.map((g) => {
      const shotOnly = g.items.every((it) => it.ch == null && it.med == null && it.gde == null);
      const head = shotOnly
        ? `<div class="mx-cols mx-gh shotonly"><b>${esc(g.name)}<small>solo shot</small></b><span>SHOT</span></div>`
        : `<div class="mx-cols mx-gh"><b>${esc(g.name)}</b><span>CH</span><span>MED</span><span class="gde">GDE</span><span>SHOT</span></div>`;
      const rows = g.items.map((it, i) => {
        const has = sizes.some((k) => inTicket[cid(g.key, i, k)]);
        const cells = (shotOnly ? ['shot'] : sizes).map((k) => {
          if (it[k] == null) return '<span></span>';
          const id = cid(g.key, i, k), q = inTicket[id];
          return `<button class="mx-c ${k} ${q ? 'in' : ''} num" data-act="add" data-arg="${id}" aria-label="${k.toUpperCase()} ${esc(it.name)}">${fmt0(it[k])}${q ? `<i>×${q}</i>` : ''}</button>`;
        }).join('');
        return `<div class="mx-cols mx-row ${shotOnly ? 'shotonly' : ''} ${has ? 'has' : ''}"><span class="mx-name">${esc(it.name)}</span>${cells}</div>`;
      }).join('');
      return `<section class="mx-sec" data-g="${g.key}">${head}${rows}<div class="mx-gap"></div></section>`;
    }).join('');
    return `<div class="mx"><div class="mx-fav">${fav}</div><div class="mx-idx">${idx}</div><div class="mx-scroll">${groups}</div></div>`;
  }

  function padHtml() {
    const total = sum(S.lines);
    const n = count(S.lines);
    const addRow = S.addTo && rowOf(S.addTo);
    const who = S.mode === 'llevar' ? 'Para llevar' : S.mesa ? 'Mesa ' + S.mesa : 'Elige mesa';
    const folio = addRow ? folioNum(addRow.folio) : String(S.folio).padStart(4, '0');

    // --- cuerpo de la hoja
    let body = '';
    if (S.busyPrompt) {
      const r = rowOf(S.busyPrompt.folio);
      body += `<div class="prompt"><b>Mesa ${S.busyPrompt.mesa} ya tiene una cuenta abierta</b><span class="num">Nº ${folioNum(r.folio)} de ${esc(r.mesero)}, abierta a las ${r.hora}, ${fmt(r.total)}</span></div>`;
    }
    if (addRow) {
      body += `<div class="sec sent"><span>Ya enviado a las ${addRow.hora}</span><span class="num">${arts(count(addRow.items))}</span></div>`;
      body += addRow.items.map((l) => `<div class="line done"><div class="line-main"><span class="q num">${l.qty}</span><span class="nm">${esc(prod(l.pid).name)}</span></div></div>`).join('');
      body += `<div class="sec new"><span>Nuevo</span><span class="num">${n ? arts(n) : ''}</span></div>`;
    }
    if (S.lines.length) {
      const split = splitByDest(S.lines);
      const ds = destsOf(S.lines);
      body += ds.map((d) => `
        ${ds.length > 1 || d === 'barra' ? `<div class="sec ${d}"><span>${d === 'cocina' ? 'Cocina' : 'Barra'}</span><span class="num">${arts(count(split[d]))}</span></div>` : ''}
        ${split[d].map(lineHtml).join('')}`).join('');
    } else if (!S.busyPrompt) {
      body += needsMesa()
        ? `<div class="empty">${I.tap}<ol><li>Elige la mesa</li><li>Toca los productos</li></ol></div>`
        : `<div class="empty">${I.tap}Toca un producto para agregarlo</div>`;
    }

    // --- acción principal (una sola, rosa)
    let actions;
    if (S.busyPrompt) {
      actions = `<button class="btn primary" data-act="addToOpen"><span class="stack">Agregar a Nº ${folioNum(S.busyPrompt.folio)}<small>Se imprime solo lo nuevo</small></span></button>
                 <button class="btn quiet" data-act="separate">Abrir cuenta aparte</button>`;
    } else if (needsMesa()) {
      actions = `<button class="btn primary" data-act="modal" data-arg="mesa">Elige la mesa</button>`;
    } else if (!S.lines.length) {
      actions = `<button class="btn primary" disabled><span class="stack">Enviar<small>Agrega productos</small></span></button>`;
    } else {
      const label = addRow ? `Enviar ${n} nuevo${n === 1 ? '' : 's'} · ${who}` : `Enviar · ${who}`;
      actions = `<button class="btn primary" data-act="send"><span class="stack">${esc(label)}<small>${arts(n)}</small></span></button>`;
    }

    const fail = S.printFail ? `
      <div class="banner" role="alert">
        <span><b>No salió en ${S.printFail.dest.toUpperCase()}</b> (sin papel). ${S.printFail.ok.length ? 'Cocina sí la recibió.'.replace('Cocina', S.printFail.ok.map((d) => d[0].toUpperCase() + d.slice(1)).join(' y ')) : ''} Nº ${folioNum(S.printFail.folio)}</span>
        <div class="row"><button class="btn danger" data-act="retry">Reintentar ${S.printFail.dest}</button><button class="btn quiet" data-act="resolved">Ya lo resolví</button></div>
      </div>` : '';

    return `
      <aside class="pad">
        <div class="pad-head">
          <div class="who-row">
            <button class="who-btn ${needsMesa() ? 'empty-who' : ''}" data-act="modal" data-arg="mesa">${esc(who)}<span class="chev"></span></button>
            ${S.lines.length ? `<button class="discard" data-act="cancel" aria-label="Descartar comanda">${I.trash}Descartar</button>` : ''}
          </div>
          ${S.mode === 'llevar' ? `<label class="name-field"><input data-in="cliente" placeholder="Nombre (opcional)" value="${esc(S.cliente)}"></label>` : ''}
          <div class="meta num"><span class="folio">Nº ${folio}</span>${addRow ? '<span class="adding">Agregando a esta cuenta</span>' : `<span>${esc(S.mesero)}</span><span>${hhmm()}</span>`}</div>
        </div>
        <div class="lines">${body}</div>
        ${fail}
        <div class="totals num"><div class="trow big"><span>${addRow ? 'Nuevo' : 'Total'}</span><span>${fmt(total)}</span></div>${addRow ? `<div class="trow" style="color:var(--gris);font-size:17px"><span>Cuenta con lo nuevo</span><span>${fmt(addRow.total + total)}</span></div>` : ''}</div>
        <div class="actions">${actions}</div>
      </aside>`;
  }

  function lineHtml(l) {
    const p = prod(l.pid);
    const on = l.note ? l.note.split(', ') : [];
    const editing = S.editing === l.id;
    const opts = D.NOTES_BY_CAT[p.cat] || [];
    const custom = on.filter((x) => !opts.includes(x));
    return `
      <div class="line ${S.just === l.id ? 'just' : ''}" data-line="${l.id}">
        <div class="line-main">
          <div class="stepper">
            <button class="step" data-act="dec" data-arg="${l.id}" aria-label="${l.qty === 1 ? 'Quitar producto' : 'Quitar uno'}">${l.qty === 1 ? I.trash : '−'}</button>
            <span class="qty num">${l.qty}</span>
            <button class="step" data-act="inc" data-arg="${l.id}" aria-label="Agregar uno">+</button>
          </div>
          <button class="line-name" data-act="note" data-arg="${l.id}" aria-label="Nota para ${esc(p.name)}">
            <span class="nm">${esc(p.name)}<span class="pen">✎</span></span>
            ${l.note ? `<span class="nt">↳ ${esc(l.note)}</span>` : ''}
          </button>
          <span class="line-amt num">${fmt(l.qty * p.price)}</span>
        </div>
        ${editing ? `
          <div class="chips">
            ${[...opts, ...custom].map((q) => `<button class="chip ${on.includes(q) ? 'on' : ''}" data-act="chip" data-arg="${l.id}|${esc(q)}">${on.includes(q) ? '✓ ' : ''}${esc(q)}</button>`).join('')}
            ${S.typing === l.id
              ? `<input class="chip-input" data-in="noteText" data-line="${l.id}" placeholder="Escribe y pulsa Enter">`
              : `<button class="chip free" data-act="typeNote" data-arg="${l.id}">Escribir otra…</button>`}
          </div>` : ''}
      </div>`;
  }

  // ============================== Papel térmico ==============================
  function kitchenPaper(row, dest, lines, extra) {
    return `
      <div class="paper">
        <span class="paper-tag ${dest}">${dest === 'cocina' ? 'Cocina' : 'Barra'}</span>
        <div class="huge">${esc(row.mesa.toUpperCase())}</div>
        <div class="big">${dest.toUpperCase()}${extra ? ' · ' + extra : ''}</div>
        <div class="row"><span>Nº ${folioNum(row.folio)}  ${hhmm()}</span><span>${esc(row.mesero)}</span></div>
        <div class="hr"></div>
        ${lines.map((l) => `<div class="item"><span class="q">${l.qty}x</span><span>${esc(prod(l.pid).name.toUpperCase())}</span></div>${l.note ? `<div class="nt">&gt;&gt; ${esc(l.note.toUpperCase())}</div>` : ''}`).join('')}
        <div class="hr"></div>
        <div class="row"><span>Artículos</span><span>${count(lines)}</span></div>
      </div>`;
  }
  function clientPaper(row) {
    const t = sum(row.items);
    return `
      <div class="paper">
        <span class="paper-tag">Cuenta</span>
        <div class="c big">${esc(D.RESTAURANT.toUpperCase())}</div>
        <div class="c">Cuenta Nº ${folioNum(row.folio)}</div>
        <div class="hr"></div>
        <div class="row"><span>${esc(row.mesa)}</span><span>${ddmmyyyy()} ${hhmm()}</span></div>
        <div class="hr"></div>
        ${row.items.map((l) => { const p = prod(l.pid); return `<div class="row"><span>${l.qty} ${esc(p.name)}</span><span>${(l.qty * p.price).toFixed(2)}</span></div>`; }).join('')}
        <div class="hr"></div>
        <div class="row"><span>Subtotal</span><span>${(t / 1.16).toFixed(2)}</span></div>
        <div class="row"><span>IVA 16%</span><span>${(t - t / 1.16).toFixed(2)}</span></div>
        <div class="row big"><span>TOTAL</span><span>${fmt(t)}</span></div>
        <div class="hr"></div>
        <div class="c">Gracias por su visita</div>
      </div>`;
  }
  function previewHtml() {
    const P = S.preview, row = rowOf(P.folio);
    const isCuenta = P.kind === 'cuenta';
    const split = splitByDest(row.items);
    const papers = isCuenta ? clientPaper(row) : destsOf(row.items).map((d) => kitchenPaper(row, d, split[d], 'REIMPRESIÓN')).join('');
    return `
      <div class="preview">
        <div class="preview-top"><h2>${isCuenta ? 'Cuenta de ' + esc(row.mesa) : 'Reimprimir Nº ' + folioNum(row.folio)}</h2></div>
        <div class="preview-body">
          <div class="papers">${papers}</div>
          <div class="preview-side">
            <button class="btn primary" data-act="printPreview">⎙ ${isCuenta ? 'Imprimir cuenta' : 'Reimprimir'}</button>
            <button class="btn ghost" data-act="closePreview">← Volver</button>
          </div>
        </div>
      </div>`;
  }

  // ============================== Cuentas (Del día) ==============================
  function viewDia() {
    const rows = S.day.rows;
    const open = rows.filter((r) => r.estado === 'abierta').sort((a, b) => a.opened - b.opened);
    const closed = rows.filter((r) => r.estado !== 'abierta');
    const isOpen = S.day.filter === 'abierta';
    const shown = isOpen ? open : closed;
    if (!shown.find((r) => r.folio === S.day.sel)) S.day.sel = shown[0] ? shown[0].folio : null;
    const sel = rowOf(S.day.sel);
    const cols = isOpen ? 'grid-template-columns:100px 1fr 110px 150px 140px' : 'grid-template-columns:100px 80px 1fr 110px 140px 150px';
    const head = isOpen
      ? '<span>Folio</span><span>Mesa o cliente</span><span>Mesero</span><span>Abierta hace</span><span class="r">Total</span>'
      : '<span>Folio</span><span>Hora</span><span>Mesa o cliente</span><span>Mesero</span><span class="r">Total</span><span>Estado</span>';
    const rowHtml = (r) => `
      <div class="trow-d ${sel && r.folio === sel.folio ? 'sel' : ''}" style="${cols}" role="button" tabindex="0" data-act="daySel" data-arg="${r.folio}">
        <b class="num">${folioNum(r.folio)}</b>
        ${isOpen
          ? `<span>${esc(r.mesa)}${r.printFail ? ' <span class="badge fail">! Falta imprimir</span>' : ''}</span><span>${esc(r.mesero)}</span><span class="age num">${ago(r.opened)}</span><b class="r num">${fmt(r.total)}</b>`
          : `<span class="num">${r.hora}</span><span>${esc(r.mesa)}</span><span>${esc(r.mesero)}</span><b class="r num">${fmt(r.total)}</b>${badge(r.estado)}`}
      </div>`;
    return `
    <header class="topbar">
      <div class="title">Cuentas de hoy</div>
      <div class="spacer"></div>
      <div class="pills">
        <button class="pill ${isOpen ? 'on' : ''}" data-act="dayFilter" data-arg="abierta">Por cobrar<span class="c num">${open.length}</span></button>
        <button class="pill ${!isOpen ? 'on' : ''}" data-act="dayFilter" data-arg="cerrada">Cerradas<span class="c num">${closed.length}</span></button>
      </div>
    </header>
    <div class="body">
      <div class="table">
        <div class="thead" style="${cols}">${head}</div>
        ${shown.length ? shown.map(rowHtml).join('') : `<div class="empty">${isOpen ? '✓ No hay cuentas por cobrar' : 'Aún no hay cuentas cerradas hoy'}</div>`}
      </div>
      ${sel ? detailHtml(sel) : ''}
    </div>`;
  }
  const badge = (e) => `<span class="badge ${e}">${e === 'abierta' ? '● Abierta' : e === 'pagada' ? '✓ Pagada' : '✕ Cancelada'}</span>`;

  function detailHtml(r) {
    const open = r.estado === 'abierta';
    return `
      <aside class="detail">
        <h3>${esc(r.mesa)}</h3>
        <div class="meta num"><span class="folio">Nº ${folioNum(r.folio)}</span><span>${esc(r.mesero)}</span><span>${r.hora}</span>${open ? '' : badge(r.estado)}</div>
        <div class="items">
          ${r.items.map((l) => { const p = prod(l.pid); return `<div class="ditem"><b class="num">${l.qty}×</b><span class="nm">${esc(p.name)}${p.dest === 'barra' ? ' <span class="to-barra">Barra</span>' : ''}${l.note ? `<small>↳ ${esc(l.note)}</small>` : ''}</span><span class="amt num">${fmt(l.qty * p.price)}</span></div>`; }).join('')}
        </div>
        <div class="trow big num" style="font-size:30px"><span>Total</span><span>${fmt(r.total)}</span></div>
        ${open ? `
          <button class="btn primary" data-act="pay">Marcar pagada · ${fmt(r.total)}</button>
          <div class="two">
            <button class="btn ghost" data-act="cuenta">⎙ Imprimir cuenta</button>
            <button class="btn ghost" data-act="addMore">+ Agregar más</button>
          </div>` : `<div class="strip ${r.estado}">${r.estado === 'pagada' ? '✓ Pagada' : '✕ Cancelada'}</div>`}
        <button class="btn quiet" data-act="reprint">Reimprimir comanda</button>
      </aside>`;
  }

  // ============================== Corte ==============================
  function viewCorte() {
    const open = openRows();
    const mx = Math.max(...D.HOURS.map((h) => h[1]));
    const pmx = Math.max(...D.PROD_SALES.map((s) => s[2]));
    const notice = S.corteCerrado
      ? '<div class="notice ok">✓ Corte cerrado</div>'
      : open.length
        ? `<div class="notice pend"><span class="spacer"><b>Faltan ${open.length} cuenta${open.length === 1 ? '' : 's'} por cobrar:</b> ${open.map((r) => esc(r.mesa)).join(', ')}</span><button class="btn ghost" data-act="seeOpen">Ver por cobrar</button></div>`
        : '<div class="notice ok">✓ Todo cobrado. Listo para cerrar</div>';
    return `
    <header class="topbar">
      <div class="title">Corte del día</div>
      <div class="subtitle">${new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
    </header>
    <div class="corte">
      ${notice}
      <div class="kpis num">
        <div class="kpi hero"><div class="k">Total vendido</div><div class="v">$18,420.00</div></div>
        <div class="kpi"><div class="k">Cuentas</div><div class="v">42</div></div>
        <div class="kpi"><div class="k">Ticket promedio</div><div class="v">$438.57</div></div>
        <div class="kpi"><div class="k">Canceladas</div><div class="v">3 <small>por $1,045</small></div></div>
      </div>
      <div class="panels">
        <div class="panel">
          <h4>Lo más vendido <span>cantidad e importe</span></h4>
          <div style="overflow:auto">${D.PROD_SALES.map(([n, q, a]) => `<div class="srow num"><span>${esc(n)}</span><span class="r">${q}</span><b class="r">${fmt(a)}</b><div class="bar"><i style="width:${(a / pmx * 100).toFixed(1)}%"></i></div></div>`).join('')}</div>
        </div>
        <div class="panel">
          <h4>Ventas por hora <span>la hora más fuerte fue 14 h</span></h4>
          <div class="chart">${D.HOURS.map(([h, v]) => `<div class="col"><span class="bv num">${v ? (v / 1000).toFixed(1) + 'k' : ''}</span><div class="bb ${v === mx ? 'max' : ''}" style="height:${Math.max(2, v / mx * 100)}%"></div></div>`).join('')}</div>
          <div class="hours num">${D.HOURS.map(([h]) => `<span>${h}h</span>`).join('')}</div>
        </div>
      </div>
      <div class="corte-actions">
        <button class="btn ghost" data-act="toast" data-arg="Imprimiendo el corte">⎙ Imprimir corte</button>
        <button class="btn ghost" data-act="modal" data-arg="corte" ${open.length || S.corteCerrado ? 'disabled' : ''}>
          <span class="stack">Cerrar corte…${open.length ? '<small>Cobra o cancela las abiertas</small>' : ''}</span>
        </button>
      </div>
    </div>`;
  }

  // ============================== Catálogo ==============================
  function catRows() {
    const q = S.cat2.q.trim().toLowerCase();
    const list = D.PRODUCTS.filter((p) => !p.matrix && (S.cat2.cat === 'Todas' || p.cat === S.cat2.cat) && (!q || p.name.toLowerCase().includes(q)));
    if (!list.length) return '<div class="empty">No hay productos con ese nombre</div>';
    return list.map((p) => `
      <div class="trow-d ${p.id === S.cat2.sel ? 'sel' : ''}" role="button" tabindex="0" data-act="catSel" data-arg="${p.id}">
        <b class="${p.available ? '' : 'is-off'}">${esc(p.name)}</b>
        <span>${esc(p.cat)}</span>
        <span class="${p.dest === 'barra' ? 'to-barra' : ''}">${p.dest === 'barra' ? 'Barra' : 'Cocina'}</span>
        <span class="r num">${fmt(p.price)}</span>
        <button class="sw-inline ${p.available ? 'on' : ''}" data-act="avail" data-arg="${p.id}" aria-label="${p.available ? 'Marcar agotado' : 'Marcar disponible'}">${p.available ? 'Hay' : 'No'}</button>
      </div>`).join('');
  }
  const KITCHEN_CATS = () => D.CATS.filter((c) => c !== 'Cantaritos');
  function viewCatalogo() {
    if (!S.cat2.draft && S.cat2.sel) { const p = prod(S.cat2.sel); S.cat2.draft = p ? { ...p } : null; }
    const d = S.cat2.draft;
    return `
    <header class="topbar">
      <div class="title">Catálogo</div><div class="subtitle num">${D.PRODUCTS.filter((p) => !p.matrix).length} productos · cantaritos en su tabla de precios</div>
      <div class="spacer"></div>
      <button class="btn quiet" style="padding:0 12px" data-act="toast" data-arg="Importar desde Excel o CSV llegará después">Importar Excel o CSV</button>
      <button class="btn ghost" style="height:56px;padding:0 20px" data-act="catNew">+ Nuevo producto</button>
    </header>
    <div class="body">
      <div class="cat-main">
        <div class="filters">
          <label class="search">${I.search}<input data-in="q" placeholder="Buscar producto" value="${esc(S.cat2.q)}"></label>
          <span class="selectwrap"><select data-in="catFilter">${['Todas', ...KITCHEN_CATS()].map((c) => `<option ${c === S.cat2.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></span>
        </div>
        <div class="ctable">
          <div class="thead"><span>Nombre</span><span>Categoría</span><span>Se imprime en</span><span class="r">Precio</span><span class="r">Disponible</span></div>
          <div id="crows">${catRows()}</div>
        </div>
      </div>
      <aside class="form">
        ${d ? `
          <h3>${d.id ? esc(d.name || 'Producto') : 'Nuevo producto'}</h3>
          <div class="field"><label>Nombre</label><input data-in="dName" value="${esc(d.name)}" placeholder="Ej. Agua de tamarindo"></div>
          <div class="field"><label>Precio con IVA</label><input data-in="dPrice" inputmode="decimal" value="${d.price ? d.price.toFixed(2) : ''}" placeholder="0.00"></div>
          <div class="field"><label>Categoría</label><div class="chipset">${KITCHEN_CATS().map((c) => `<button class="${d.cat === c ? 'on' : ''}" data-act="dCat" data-arg="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>
          <div class="field"><label>Se imprime en</label>
            <div class="seg">
              <button class="${d.dest === 'cocina' ? 'on' : ''}" data-act="dDest" data-arg="cocina">Cocina</button>
              <button class="barra ${d.dest === 'barra' ? 'on' : ''}" data-act="dDest" data-arg="barra">Barra</button>
            </div>
          </div>
          <button class="toggle ${d.available ? 'on' : ''}" data-act="dAvail"><span class="sw"></span>${d.available ? 'Disponible' : 'Agotado: no aparece para vender'}</button>
          <div class="spacer"></div>
          <div style="display:flex;gap:8px;align-items:center">
            <button class="btn quiet" style="padding:0 10px" data-act="catCancel">Cancelar</button>
            <button class="btn primary" style="height:68px;flex:1" data-act="catSave">Guardar</button>
          </div>` : '<div class="empty">Elige un producto de la lista</div>'}
      </aside>
    </div>`;
  }

  // ============================== Overlays ==============================
  function overlayHtml() {
    if (S.preview) return previewHtml();
    if (S.modal === 'mesa') {
      const busy = busyMap();
      return `<div class="scrim" data-act="closeModal"><div class="sheet" data-act="noop"><h2>¿Para qué mesa?</h2>
        <div class="mesa-grid">
          <button class="llevar ${S.mode === 'llevar' ? 'on' : ''}" data-act="setLlevar">Para llevar</button>
          ${D.MESAS.map((m) => {
            const on = S.mode === 'mesa' && m === S.mesa;
            return `<button class="${on ? 'on' : busy[m] ? 'busy' : ''}" data-act="setMesa" data-arg="${m}">${m}<small>${busy[m] ? 'Ocupada' : 'Libre'}</small></button>`;
          }).join('')}
        </div></div></div>`;
    }
    if (S.modal === 'mesero') {
      return `<div class="scrim" data-act="closeModal"><div class="sheet" data-act="noop"><h2>¿Quién atiende?</h2>
        <div class="list-pick">${D.MESEROS.map((m) => `<button class="${m === S.mesero ? 'on' : ''}" data-act="setMesero" data-arg="${esc(m)}">${esc(m)}</button>`).join('')}</div></div></div>`;
    }
    if (S.modal === 'corte') {
      return `<div class="scrim" data-act="closeModal"><div class="sheet" data-act="noop"><h2>¿Cerrar el corte de hoy?</h2>
        <p>Ya no se podrán agregar cuentas a este día.</p>
        <div class="sheet-actions"><button class="btn primary" data-act="closeCorte">Sí, cerrar corte</button><button class="btn quiet" data-act="closeModal">Volver</button></div></div></div>`;
    }
    return '';
  }

  // ============================== Render ==============================
  const VIEWS = { comanda: viewComanda, dia: viewDia, corte: viewCorte, catalogo: viewCatalogo };
  const KEEP_SCROLL = ['.lines', '.grid', '.table', '.ctable', '.detail .items'];
  function render() {
    document.documentElement.dataset.theme = S.theme;
    const saved = KEEP_SCROLL.map((s) => { const el = $(s); return el ? el.scrollTop : 0; });
    $('#app').innerHTML = rail() + `<main class="main">${VIEWS[S.view]()}</main>`;
    $('#overlay').innerHTML = overlayHtml();
    KEEP_SCROLL.forEach((s, i) => { const el = $(s); if (el) el.scrollTop = saved[i]; });
    const mx = $('.mx-scroll'); if (mx) mx.scrollTop = S.mxScroll;   // la matriz no vuelve arriba al agregar
    if (S.just) {
      const el = document.querySelector(`.line[data-line="${S.just}"]`);
      if (el) el.scrollIntoView({ block: 'nearest' });
      S.just = null;
    }
  }

  // Toast único. Con `undo`, ofrece "Deshacer" y dura 8 s; sin él, 5 s.
  let toastTimer, undoFn = null;
  function toast(html, opts = {}) {
    const t = $('#toast');
    undoFn = opts.undo || null;
    t.innerHTML = `<span>${html}</span>${undoFn ? '<button class="undo" data-act="undo">Deshacer</button>' : ''}`;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; undoFn = null; }, opts.ms || (undoFn ? 8000 : 5000));
  }
  const ok = '<span class="ok">✓</span>';
  const findLine = (id) => S.lines.find((l) => l.id === +id);

  function resetOrder() {
    S.lines = []; S.mesa = null; S.mode = 'mesa'; S.cliente = '';
    S.addTo = null; S.busyPrompt = null; S.editing = S.typing = null;
  }

  // ============================== Acciones ==============================
  const A = {
    noop() {},
    nav(v) { S.view = v; S.editing = S.typing = null; S.modal = null; },
    cat(c) { S.cat = c; },
    add(pid) {
      const p = prod(pid);
      if (!p.available) { toast(`${esc(p.name)} está agotado`, { ms: 3000 }); return; }
      const ex = S.lines.find((l) => l.pid === pid && !l.note);
      let l = ex;
      if (ex) ex.qty++; else { l = { id: ++uid, pid, qty: 1, note: '' }; S.lines.push(l); }
      S.just = l.id;
      S.editing = S.typing = null;
      // GDE es caro (4–10× un CH): en vez de confirmar, se ofrece deshacer 8 s.
      if (p.size === 'gde') toast(`Agregado: ${esc(p.name)} · ${fmt0(p.price)}`, { undo: () => { if (l.qty > 1) l.qty--; else S.lines.splice(S.lines.indexOf(l), 1); } });
    },
    inc(id) { findLine(id).qty++; },
    dec(id) {
      const l = findLine(id);
      if (l.qty > 1) { l.qty--; return; }
      const idx = S.lines.indexOf(l);
      S.lines.splice(idx, 1);
      if (S.editing === l.id) S.editing = null;
      toast(`Se quitó ${esc(prod(l.pid).name)}`, { undo: () => S.lines.splice(idx, 0, l) });
    },
    note(id) { S.editing = S.editing === +id ? null : +id; S.typing = null; },
    chip(arg) {
      const [id, q] = arg.split('|');
      const l = findLine(id);
      const parts = l.note ? l.note.split(', ') : [];
      l.note = (parts.includes(q) ? parts.filter((p) => p !== q) : [...parts, q]).join(', ');
    },
    typeNote(id) { S.typing = +id; },
    modal(m) { S.modal = m; },
    closeModal() { S.modal = null; },
    setMesa(m) {
      m = +m;
      const busy = busyMap();
      S.mode = 'mesa'; S.mesa = m; S.modal = null; S.addTo = null;
      S.busyPrompt = busy[m] ? { mesa: m, folio: busy[m] } : null;
    },
    setLlevar() { S.mode = 'llevar'; S.mesa = null; S.addTo = null; S.busyPrompt = null; S.modal = null; },
    addToOpen() { S.addTo = S.busyPrompt.folio; S.busyPrompt = null; },
    separate() { S.busyPrompt = null; },
    setMesero(m) { S.mesero = m; S.modal = null; },
    cancel() {
      const snap = { lines: S.lines, mesa: S.mesa, mode: S.mode, cliente: S.cliente, addTo: S.addTo };
      const n = count(S.lines);
      resetOrder();
      toast(`Comanda descartada (${arts(n)})`, { undo: () => Object.assign(S, snap) });
    },
    send() {
      if (needsMesa()) { S.modal = 'mesa'; return; }
      const lines = S.lines.map((l) => ({ ...l }));
      const ds = destsOf(lines);
      const failDest = S.demoPrinterFail ? ds[ds.length - 1] : null;
      let row;
      if (S.addTo) {
        row = rowOf(S.addTo);
        row.items = [...row.items, ...lines];
        row.total = sum(row.items);
      } else {
        row = { folio: folioStr(S.folio++), hora: hhmm(), mesa: whereLabel(), mesero: S.mesero, estado: 'abierta', items: lines, total: sum(lines), opened: Date.now(), printFail: null };
        S.day.rows.unshift(row);
      }
      const where = row.mesa, extra = S.addTo ? ' (adicional)' : '';
      resetOrder();
      if (failDest) {
        row.printFail = failDest;
        S.printFail = { folio: row.folio, dest: failDest, ok: ds.filter((d) => d !== failDest) };
      } else {
        toast(`${ok} ${esc(where)}, Nº ${folioNum(row.folio)}${extra} enviada`);
      }
    },
    retry() {
      const f = S.printFail; const r = rowOf(f.folio); if (r) r.printFail = null;
      S.printFail = null; S.demoPrinterFail = false;
      toast(`${ok} Nº ${folioNum(f.folio)} impresa en ${f.dest}`);
    },
    resolved() { const r = rowOf(S.printFail.folio); if (r) r.printFail = null; S.printFail = null; },
    // Cuentas
    dayFilter(f) { S.day.filter = f; S.day.sel = null; },
    daySel(f) { S.day.sel = f; },
    pay() {
      const r = rowOf(S.day.sel);
      r.estado = 'pagada';
      toast(`${ok} ${esc(r.mesa)}, Nº ${folioNum(r.folio)} pagada`, { undo: () => { r.estado = 'abierta'; S.day.sel = r.folio; } });
    },
    cuenta() { S.preview = { kind: 'cuenta', folio: S.day.sel }; },
    reprint() { S.preview = { kind: 'reprint', folio: S.day.sel }; },
    printPreview() {
      const P = S.preview, r = rowOf(P.folio);
      if (P.kind === 'reprint') r.printFail = null;
      S.preview = null;
      toast(`${ok} ${P.kind === 'cuenta' ? 'Cuenta de ' + esc(r.mesa) + ' impresa' : 'Nº ' + folioNum(r.folio) + ' reimpresa'}`);
    },
    closePreview() { S.preview = null; },
    addMore() {
      const r = rowOf(S.day.sel);
      if (r.mesa.startsWith('Mesa ')) { S.mode = 'mesa'; S.mesa = +r.mesa.slice(5); }
      else { S.mode = 'llevar'; S.mesa = null; S.cliente = r.mesa.replace(/^Para llevar( · )?/, ''); }
      S.addTo = r.folio; S.busyPrompt = null; S.view = 'comanda';
    },
    // Corte
    seeOpen() { S.view = 'dia'; S.day.filter = 'abierta'; S.day.sel = null; },
    closeCorte() { S.corteCerrado = true; S.modal = null; toast(`${ok} Corte cerrado`); },
    toast(msg) { toast(esc(msg)); },
    theme() { S.theme = S.theme === 'day' ? 'night' : 'day'; manualBase = autoTheme(); },
    mxJump(k) {
      const sc = $('.mx-scroll'), sec = document.querySelector(`.mx-sec[data-g="${k}"]`);
      if (sc && sec) sc.scrollTop = sec.offsetTop;
      setGroup(k);
    },
    // Catálogo
    catSel(id) { S.cat2.sel = id; S.cat2.draft = null; },
    catNew() { S.cat2.sel = null; S.cat2.draft = { id: '', name: '', price: 0, cat: S.cat2.cat === 'Todas' ? KITCHEN_CATS()[0] : S.cat2.cat, dest: 'cocina', available: true }; },
    avail(id) {
      const p = prod(id);
      p.available = !p.available;
      if (S.cat2.draft && S.cat2.draft.id === id) S.cat2.draft.available = p.available;
      toast(`${esc(p.name)}: ${p.available ? 'disponible de nuevo' : 'agotado'}`, { undo: () => { p.available = !p.available; if (S.cat2.draft && S.cat2.draft.id === id) S.cat2.draft.available = p.available; } });
    },
    dCat(c) { S.cat2.draft.cat = c; },
    dDest(d) { S.cat2.draft.dest = d; },
    dAvail() { const d = S.cat2.draft; if (d.id) A.avail(d.id); else d.available = !d.available; },
    catCancel() { S.cat2.draft = null; if (!S.cat2.sel) S.cat2.sel = D.PRODUCTS[0].id; },
    catSave() {
      const d = S.cat2.draft;
      if (!d.name.trim()) { toast('Escribe el nombre del producto'); return; }
      if (!(d.price > 0)) { toast('Escribe un precio mayor a 0'); return; }
      if (d.id) Object.assign(prod(d.id), d);
      else { d.id = 'P-' + String(100 + D.PRODUCTS.length).padStart(3, '0'); D.PRODUCTS.push({ ...d }); S.cat2.sel = d.id; }
      S.cat2.draft = null;
      toast(`${ok} ${esc(d.name)} guardado`);
    },
    undo() { if (undoFn) { undoFn(); undoFn = null; } $('#toast').hidden = true; }
  };

  // ============================== Eventos ==============================
  const NO_RENDER = new Set(['toast', 'noop', 'mxJump']);
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (!t || t.disabled) return;
    // El clic que sigue a una pulsación larga sobre el reloj no abre el selector de mesero.
    if (Date.now() < suppressUntil && e.target.closest('[data-hold="demo"]')) return;
    const act = t.dataset.act;
    const fn = A[act];
    if (!fn || act === 'noop') return;
    fn(t.dataset.arg);
    if (!NO_RENDER.has(act)) render();
    const inp = document.querySelector('.chip-input');
    if (inp) inp.focus();
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute && t.getAttribute('role') === 'button') { e.preventDefault(); t.click(); return; }
    if (t.dataset && t.dataset.in === 'noteText') {
      if (e.key === 'Enter' && t.value.trim()) {
        const l = findLine(t.dataset.line);
        const parts = l.note ? l.note.split(', ') : [];
        l.note = [...parts, t.value.trim().replace(/,/g, '')].join(', ');
        S.typing = null; render();
      } else if (e.key === 'Escape') { S.typing = null; render(); }
    }
  });
  document.addEventListener('input', (e) => {
    const k = e.target.dataset.in, v = e.target.value;
    if (k === 'cliente') S.cliente = v;
    if (k === 'q') { S.cat2.q = v; $('#crows').innerHTML = catRows(); }
    if (k === 'dName') S.cat2.draft.name = v;
    if (k === 'dPrice') S.cat2.draft.price = parseFloat(v.replace(/[^0-9.]/g, '')) || 0;
  });
  document.addEventListener('change', (e) => {
    if (e.target.dataset.in === 'catFilter') { S.cat2.cat = e.target.value; $('#crows').innerHTML = catRows(); }
  });

  // Demo oculta: mantener presionado el reloj 0.8 s activa una falla de impresora
  // en el siguiente envío, para revisar el diseño del estado de error.
  let holdTimer, suppressUntil = 0;
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('[data-hold="demo"]')) return;
    holdTimer = setTimeout(() => {
      suppressUntil = Date.now() + 1500;
      S.demoPrinterFail = !S.demoPrinterFail;
      toast(S.demoPrinterFail ? 'Demo: el próximo envío fallará en una impresora' : 'Demo de falla desactivada');
    }, 800);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => clearTimeout(holdTimer)));

  // Índice de grupos: marca el grupo visible mientras se hace scroll (sin re-render).
  function setGroup(k) {
    S.mxGroup = k;
    document.querySelectorAll('.mx-idx button').forEach((b) => b.classList.toggle('on', b.dataset.arg === k));
  }
  document.addEventListener('scroll', (e) => {
    const sc = e.target;
    if (!sc.classList || !sc.classList.contains('mx-scroll')) return;
    S.mxScroll = sc.scrollTop;
    let cur = null;
    sc.querySelectorAll('.mx-sec').forEach((sec) => { if (sec.offsetTop <= sc.scrollTop + 40) cur = sec.dataset.g; });
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2) cur = sc.querySelector('.mx-sec:last-child').dataset.g;
    if (cur && cur !== S.mxGroup) setGroup(cur);
  }, true);

  // Tema automático por horario, pero NUNCA a media tarea: espera a que la
  // pantalla esté libre (sin comanda, sin ventanas) y 60 s sin toques. Si el
  // mesero lo cambió a mano, se respeta hasta la siguiente frontera de horario.
  let manualBase = null, lastTouch = Date.now();
  document.addEventListener('pointerdown', () => { lastTouch = Date.now(); }, true);
  setInterval(() => {
    const a = autoTheme();
    if (manualBase !== null) { if (a === manualBase) return; manualBase = null; }
    const idle = !S.lines.length && !S.modal && !S.preview && Date.now() - lastTouch > 60000;
    if (S.theme !== a && idle) { S.theme = a; render(); }
  }, 30000);

  function fit() {
    const s = Math.min(window.innerWidth / 1366, window.innerHeight / 768);
    $('#stage').style.transform = `translate(-50%, -50%) scale(${s})`;
  }
  window.addEventListener('resize', fit);
  setInterval(() => document.querySelectorAll('.clock').forEach((c) => (c.textContent = hhmm())), 15000);

  fit();
  render();
})();
