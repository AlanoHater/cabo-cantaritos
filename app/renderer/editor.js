import { boundedPosition, newTable, overlaps, layoutError } from '../domain/layout.js';

export function editorActions(S, notify, saved) {
  return {
    editLayout() {
      const tables = structuredClone(S.plan.tables);
      S.editor = { tables, selected: tables[0].id, nextId: S.plan.nextId };
    },
    cancelLayout() { S.editor = null; },
    pickTable(id) { S.editor.selected = Number(id); },
    addTable() {
      const editor = S.editor;
      const table = newTable(editor.tables, editor.nextId);
      if (!table) return notify('Mueve las mesas para dejar espacio.');
      editor.tables.push(table);
      editor.selected = table.id;
      editor.nextId = table.id + 1;
      S.focusName = true;
    },
    removeTable() {
      const editor = S.editor;
      editor.tables = editor.tables.filter(t => t.id !== editor.selected);
      editor.selected = editor.tables[0].id;
    },
    async saveLayout() {
      const error = layoutError(S.editor.tables);
      if (error) return notify(error);
      S.ocupado = true;
      try {
        const result = await window.pos.saveLayout(S.editor.tables, S.plan.revision);
        if (result.error) return notify(result.error);
        S.plan = result.plan;
        S.estado = result.state;
        S.editor = null;
        saved();
        notify('Distribución guardada');
      } finally {
        S.ocupado = false;
      }
    }
  };
}

export function installEditor(S, render, notify) {
  let drag = null;
  const find = id => S.editor.tables.find(t => t.id === Number(id));
  document.addEventListener('input', e => {
    if (e.target.id !== 'tableName' || S.ocupado) return;
    const table = find(S.editor.selected);
    table.name = e.target.value;
    const seat = document.querySelector('.seat.selected');
    seat.querySelector('b').textContent = table.name;
    seat.title = table.name;
    seat.setAttribute('aria-label', table.name);
  });
  document.addEventListener('pointerdown', e => {
    const seat = e.target.closest('.editing .seat');
    if (!seat || drag || !e.isPrimary || e.button !== 0 || S.ocupado) return;
    const table = find(seat.dataset.arg);
    const scale = seat.getBoundingClientRect().width / seat.offsetWidth;
    seat.setPointerCapture(e.pointerId);
    drag = { seat, table, scale, pointer: e.pointerId, x: e.clientX, y: e.clientY };
  });
  document.addEventListener('pointermove', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { table, seat, x, y, scale } = drag;
    const pos = boundedPosition(table, table.x + (e.clientX - x) / scale, table.y + (e.clientY - y) / scale);
    drag.position = pos;
    seat.style.left = pos.x + 'px';
    seat.style.top = pos.y + 'px';
    seat.classList.add('dragging');
    seat.classList.toggle('collision', overlaps({ ...table, ...pos }, S.editor.tables));
  });
  function finish(e) {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { table, position } = drag;
    drag = null;
    if (!S.editor) return;
    if (e.type === 'pointerup') {
      S.editor.selected = table.id;
      if (position && overlaps({ ...table, ...position }, S.editor.tables)) notify('Ese espacio ya está ocupado.');
      else Object.assign(table, position);
    }
    render();
    document.querySelector('.seat.selected')?.focus({ preventScroll: true });
  }
  document.addEventListener('pointerup', finish);
  document.addEventListener('pointercancel', finish);
  document.addEventListener('keydown', e => {
    const seat = e.target.closest('.editing .seat');
    if (!seat || S.ocupado || drag) return;
    const delta = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] }[e.key];
    if (!delta) return;
    e.preventDefault();
    const step = e.shiftKey ? 1 : 8;
    const table = find(seat.dataset.arg);
    S.editor.selected = table.id;
    const pos = boundedPosition(table, table.x + delta[0] * step, table.y + delta[1] * step);
    if (!overlaps({ ...table, ...pos }, S.editor.tables)) Object.assign(table, pos);
    render();
  });
}
