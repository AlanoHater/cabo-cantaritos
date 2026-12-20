import { accountTotal } from '../domain/ledger.js';
import { fmtMXN } from '../domain/money.js';
import { tableName } from '../domain/layout.js';
import { MESEROS } from './ui-config.js';
import { esc } from './views.js';

export function accountsAt(S, n) {
  return S.estado.accounts.filter(a => a.estado === 'abierta' && a.tableId === n);
}

function chairs(sides) {
  return [...new Set(sides)].map(side => {
    const count = sides.split(side).length - 1;
    return `<span class="chairs ${side}">${'<i></i>'.repeat(count)}</span>`;
  }).join('');
}

export function floor(S) {
  let occupied = 0;
  const editor = S.editor;
  const layout = editor?.tables || S.plan.tables;
  const tables = layout.map(({ x, y, sides, shape, id: n, name }) => {
    const accounts = accountsAt(S, n);
    if (accounts.length) occupied++;
    const sum = accounts.reduce((s,a) => s + accountTotal(a), 0);
    return `<button class="seat ${editor?.selected === n ? 'selected' : ''} ${shape} ${accounts.length ? 'taken' : ''}" style="left:${x}px;top:${y}px"
      data-act="${editor ? 'pickTable' : 'seat'}" data-arg="${n}" aria-label="${esc(name)}" title="${esc(name)}" aria-description="${accounts.length ? 'Ocupada' : 'Libre'}">
      ${chairs(sides)}<b>${esc(name)}</b><small>${accounts.length ? fmtMXN(sum) : 'Libre'}</small></button>`;
  }).join('');
  const selected = layout.find(t => t.id === editor?.selected);
  const locked = selected && (accountsAt(S,selected.id).length || S.draft.target?.n === selected.id && S.draft.lines.length);
  const header = editor ? `<header class="floorhead editor-head">
    <h1>Editar mapa</h1>
    <button data-act="addTable">+ Agregar mesa</button>
    <label>Nombre <input id="tableName" maxlength="24" value="${esc(selected.name)}"></label>
    <button data-act="removeTable" ${locked || layout.length === 1 ? 'disabled' : ''}>Quitar mesa</button>
    <div class="spacer"></div>
    <button data-act="cancelLayout">Cancelar</button>
    <button data-act="saveLayout">Guardar mapa</button>
  </header>` : `<header class="floorhead"><h1>Mapa de mesas</h1>
    <span class="legend">${layout.length - occupied} libre${occupied === layout.length - 1 ? '' : 's'}</span><span class="legend taken">${occupied} ocupada${occupied === 1 ? '' : 's'}</span>
    <div class="spacer"></div>
    ${S.pendientes.length ? '<button class="pending-map" data-act="nav" data-arg="'+ (S.pendientes.some(j => j.dest === 'propinas') ? 'corte' : 'dia') +'">Falta imprimir · ' + S.pendientes.length + '</button>' : ''}
    <button data-act="editLayout">Editar mapa</button><button data-act="takeout">Para llevar</button><button data-act="reports">Cierre y reportes ↗</button></header>`;
  return `${header}<section class="floor ${editor ? 'editing' : ''}"><div class="room"><i></i><i></i><i></i></div>
      <strong class="inside">Salón</strong><strong class="outside">Terraza</strong>
          ${tables}</section>
    <div class="map-hint">${editor ? (locked ? 'Mesa con pedido · Puedes moverla o cambiarle el nombre' : 'Arrastra una mesa o usa las flechas para moverla') : 'Arrastra una mesa ocupada sobre otra para juntarlas · Clic derecho para ver opciones'}</div>`;
}

const actions = {
  info: 'Ver información', capture: 'Capturar productos', print: 'Imprimir ticket', pay: 'Pagar mesa',
  split: 'Dividir mesa', move: 'Editar mesa', waiter: 'Cambiar mesero',
  discount: 'Aplicar descuento', cancel: 'Cancelar producto'
};
export function options(S, context = false) {
  const { n, folio } = S.selection;
  const account = accountsAt(S, n).find(a => a.folio === folio);
  return `<aside class="operations ${context ? 'popup' : ''}">
    <button class="back" data-act="nav" data-arg="map">← Mapa de mesas</button>
    <h2>${esc(tableName(S.plan.tables,n))}</h2><p>${account ? esc(account.mesero) + ' · ' + fmtMXN(accountTotal(account)) : 'Libre · ' + esc(S.mesero)}</p>
    ${Object.entries(actions).map(([key,label]) => {
      const disabled = (!account && !['capture','waiter','move','info'].includes(key)) ||
        (S.draft.lines.length && !['capture','info','print'].includes(key));
      return `<button class="${!context && key === 'capture' ? 'current-action' : ''}" data-act="operation" data-arg="${key}" ${disabled ? 'disabled' : ''}>${context && key === 'info' ? 'Ver comanda' : label}</button>`;
    }).join('')}
  </aside>`;
}

export function tableDialog(S, sheet) {
  const { n, folio } = S.selection;
  const name = tableName(S.plan.tables, n);
  const accounts = accountsAt(S, n);
  const a = accounts.find(item => item.folio === folio);
  const choice = S.selection.mergeChoice;
  const prompt = choice ? (n === choice.from ? 'Elige la cuenta que se moverá' : 'Elige la cuenta que recibirá los productos') : 'Elige cuenta';
  if (S.modal === 'choose') return sheet(name + ' · ' + prompt, `<div class="list-pick">${accounts.map(item =>
    `<button data-act="choose" data-arg="${item.folio}">Nº ${item.folio} · ${esc(item.mesero)} · ${fmtMXN(accountTotal(item))}</button>`).join('')}</div>`);
  const action = S.modal;
  if (action === 'info') {
    const lines = a ? a.lines : [];
    const items = list => list.map(l => `<div>${l.qty} × ${esc(l.name || S.productNames[l.pid])}${l.notes.length ? ' · ' + esc(l.notes.join(', ')) : ''}</div>`).join('');
    return sheet(name, `<div class="operation-form"><p>${a ? 'Nº ' + folio + ' · ' + esc(a.mesero) : 'Sin cuenta abierta'}</p>
      ${items(lines)}
      ${a ? '<b>Total ' + fmtMXN(accountTotal(a)) + ' · Descuento ' + (a.discount || 0) + '%</b>' : ''}
      ${S.draft.lines.length ? '<b>Sin enviar</b>' + items(S.draft.lines) : ''}
      <button class="btn ghost" data-act="closeModal">Volver</button></div>`);
  }
  const select = (id, items) => `<select id="${id}">${items.map(([v,t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>`;
  let form = '';
  if (action === 'move' || action === 'split') {
    const free = S.plan.tables.map(t => t.id).filter(m => m !== n && !accountsAt(S,m).length);
    form = free.length ? 'Mesa de destino' + select('value', free.map(m => [m, tableName(S.plan.tables,m)])) : '';
  }
  if (action === 'waiter') form = select('value', [...new Set([a.mesero, ...MESEROS])].map(m => [m,m]));
  if (action === 'discount') form = `Descuento sobre la cuenta (%)<input type="number" min="0" max="100" id="value" value="${a.discount || 0}">`;
  if (action === 'cancel') form = 'Motivo<input id="value" maxlength="150" required>';
  if (form && ['cancel','split'].includes(action)) {
    form = select('lineId', a.lines.map(l => [l.id, l.qty + ' × ' + l.name + ' ' + l.notes.join(', ')])) +
      'Cantidad<input type="number" id="qty" min="1" value="1">' + form;
  }
  return sheet(actions[action] + ' · ' + name, `<div class="operation-form">${form || 'No hay otra mesa disponible.'}
    ${form ? '<button class="btn primary" data-act="saveTable">Aplicar</button>' : ''}
    <button class="btn ghost" data-act="closeModal">Volver</button></div>`);
}
