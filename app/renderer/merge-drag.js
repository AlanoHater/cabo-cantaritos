// El editor mueve muebles. En el mapa de servicio solo arrastramos la cuenta.
export function installMergeDrag(S, merge) {
  let drag = null;
  let suppressClick = false;

  function destination(e) {
    const seat = document.elementFromPoint(e.clientX, e.clientY)?.closest('.seat.taken');
    return seat && seat !== drag.source && drag.floor.contains(seat) ? seat : null;
  }

  function clear() {
    if (!drag) return;
    drag.target?.classList.remove('merge-target');
    drag.source.classList.remove('merge-source');
    drag.floor.classList.remove('merging');
    drag.preview?.remove();
    drag = null;
  }

  document.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    suppressClick = false;
    const source = e.target.closest('.floor:not(.editing) .seat.taken');
    if (!source || S.modal || S.ocupado || S.enviando || S.estado.corteCerrado) return;
    source.setPointerCapture(e.pointerId);
    drag = { source, floor: source.closest('.floor'), id: e.pointerId, x: e.clientX, y: e.clientY };
  });

  document.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const { source, floor } = drag;
    if (!drag.preview) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
      suppressClick = true;
      drag.preview = document.createElement('div');
      drag.preview.className = 'merge-preview';
      floor.append(drag.preview);
      floor.classList.add('merging');
      source.classList.add('merge-source');
    }
    const target = destination(e);
    if (drag.target !== target) {
      drag.target?.classList.remove('merge-target');
      drag.target = target;
      target?.classList.add('merge-target');
    }
    const rect = floor.getBoundingClientRect();
    const scale = rect.width / floor.offsetWidth;
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    drag.preview.textContent = target
      ? source.title + ' → ' + target.title
      : source.title + ' · Suelta sobre otra mesa ocupada';
    const halfWidth = drag.preview.offsetWidth / 2;
    drag.preview.style.left = Math.max(halfWidth, Math.min(floor.clientWidth - halfWidth, x)) + 'px';
    drag.preview.style.top = (y < 60 ? y + 32 : y - 62) + 'px';
  });

  document.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const from = Number(drag.source.dataset.arg);
    const target = drag.preview && destination(e);
    clear();
    if (target) merge(from, Number(target.dataset.arg));
  });
  for (const event of ['pointercancel', 'lostpointercapture']) {
    document.addEventListener(event, e => {
      if (drag?.id === e.pointerId) clear();
    });
  }
  window.addEventListener('blur', clear);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') clear();
  });
  // La captura del puntero también envía un clic al origen tras soltar.
  document.addEventListener('click', e => {
    if (!suppressClick || !e.detail) return;
    suppressClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
}
