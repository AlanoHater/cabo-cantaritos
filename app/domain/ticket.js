// Render del ticket de comanda (cocina o barra) como documento HTML para la TM-T20II.
// Papel de 80 mm → área imprimible de ~72 mm. Fuente monoespaciada y mayúsculas para leer de lejos.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const may = (s) => esc(String(s).toLocaleUpperCase('es-MX'));

export function renderTicketHtml(ticket) {
  const { dest, header, items } = ticket;
  const filas = items.map((it) => {
    const notas = it.notes.map((n) => `<div class="nota">&gt;&gt; ${may(n)}</div>`).join('');
    return `<div class="item"><span class="qty">${it.qty}x</span> ${may(it.name)}</div>${notas}`;
  }).join('');
  const extra = header.extra ? `<div class="extra">${may(header.extra)}</div>` : '';
  return `<!DOCTYPE html>
<html lang="es-MX"><head><meta charset="utf-8"><title>Ticket ${esc(header.folio)}</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  body { width: 72mm; margin: 0; font-family: 'Consolas', 'Courier New', monospace; font-size: 12pt; color: #000; }
  .dest { background: #000; color: #fff; text-align: center; font-size: 16pt; font-weight: bold; padding: 1mm 0; }
  .label { font-size: 20pt; font-weight: bold; margin: 2mm 0 1mm; }
  .meta { display: flex; justify-content: space-between; border-bottom: 1px dashed #000; padding-bottom: 1mm; }
  .item { font-size: 14pt; font-weight: bold; margin-top: 2mm; }
  .nota { padding-left: 6mm; }
  .extra { margin-top: 2mm; }
  .fin { margin-top: 4mm; border-top: 1px dashed #000; }
</style></head>
<body>
  <div class="dest">${may(dest)}</div>
  <div class="label">${may(header.label)}</div>
  <div class="meta"><span>#${esc(header.folio)}</span><span>${esc(header.mesero)}</span><span>${esc(header.time)}</span></div>
  ${extra}${filas}
  <div class="fin"></div>
</body></html>`;
}
