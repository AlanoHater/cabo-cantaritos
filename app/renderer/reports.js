import { accountTotal, paymentSummary } from '../domain/ledger.js';
import { fmtMXN } from '../domain/money.js';
import { esc } from './views.js';
import { OPCIONES_PAGO } from './ui-config.js';

const tabs = ['Resumen','Mesas','Productos','Meseros','Caja','Inventario','Cancelaciones','Descuentos'];
export function reportData(report, catalog) {
  const { tab, accounts, cancellations } = report;
  const groups = new Map();
  let subtotal = 0, total = 0;
  const group = (key, initial) => {
    if (!groups.has(key)) groups.set(key, initial);
    return groups.get(key);
  };
  for (const a of accounts) {
    const amount = accountTotal(a);
    const gross = a.lines.reduce((sum,l) => sum + l.qty * l.priceCents, 0);
    if (tab === 'Descuentos' && amount === gross) continue;
    subtotal += gross;
    total += amount;
    if (tab === 'Resumen') {
      const date = a.date + (a.closed ? '' : ' · En curso');
      group(date, []).push(a);
    }
  }
  const columns = ['Venta efectivo','Venta tarjeta','Transferencia','Propinas tarjeta','Terminal','Efectivo neto','Venta total'];
  const amounts = list => {
    const p = paymentSummary(list);
    return [p.cash,p.card,p.transfer,p.tips,p.terminal,p.drawer,p.sales].map(fmtMXN);
  };
  if (tab === 'Resumen') {
    const headers = ['Fecha de cierre', ...columns];
    const rows = [...groups].map(([date,list]) => [date, ...amounts(list)]);
    return { headers, rows, totals: ['Totales', ...amounts(accounts)] };
  }
  if (tab === 'Caja') {
    const headers = ['Fecha de pago','Folio','Mesa','Método','Venta','Efectivo','Tarjeta','Propina tarjeta','Terminal','Efectivo neto'];
    const rows = accounts.map(a => {
      const p = paymentSummary([a]);
      return [a.paidAt.slice(0,16).replace('T',' '),a.folio,a.label,
        OPCIONES_PAGO.find(m => m.id === a.method)?.label || a.method,
        ...[p.sales,p.cash,p.card,p.tips,p.terminal,p.drawer].map(fmtMXN)];
    });
    const p = paymentSummary(accounts);
    return { headers, rows, totals: ['Totales','','','', ...[p.sales,p.cash,p.card,p.tips,p.terminal,p.drawer].map(fmtMXN)] };
  }
  let headers, rows;
  if (tab === 'Inventario') {
    headers = ['Producto','Categoría','Unidades vendidas','Unidades canceladas'];
    for (const a of accounts) {
      for (const l of a.lines) {
        const item = group(l.name, { qty: 0, cancelled: 0, cat: catalog.get(l.pid)?.cat || '—' });
        item.qty += l.qty;
      }
    }
    for (const c of cancellations) {
      const item = group(c.name, { qty: 0, cancelled: 0, cat: '—' });
      item.cancelled += c.qty;
    }
    rows = [...groups].map(([name,item]) => [name,item.cat,item.qty,item.cancelled]);
  }
  if (tab === 'Productos') {
    headers = ['Producto','Categoría','Cantidad','Precio de venta','Importe bruto'];
    for (const a of accounts) {
      for (const l of a.lines) {
        const p = group(JSON.stringify([l.pid,l.name,l.priceCents]), { ...l, qty: 0 });
        p.qty += l.qty;
      }
    }
    rows = [...groups.values()].sort((a,b) => a.name.localeCompare(b.name)).map(p =>
      [p.name, catalog.get(p.pid)?.cat || 'Sin categoría', p.qty, fmtMXN(p.priceCents), fmtMXN(p.qty * p.priceCents)]);
  }
  if (tab === 'Mesas' || tab === 'Meseros') {
    headers = [tab === 'Mesas' ? 'Mesa o cliente' : 'Mesero','Cuentas','Artículos','Total'];
    for (const a of accounts) {
      const item = group(tab === 'Mesas' ? a.label : a.mesero, { count: 0, qty: 0, total: 0 });
      item.count++;
      item.qty += a.lines.reduce((sum,l) => sum + l.qty, 0);
      item.total += accountTotal(a);
    }
    rows = [...groups].map(([name, item]) => [name,item.count,item.qty,fmtMXN(item.total)]);
  }
  if (tab === 'Descuentos') {
    headers = ['Folio','Mesa','Mesero','Descuento','Importe descontado','Total'];
    rows = accounts.filter(a => a.discount).map(a => [a.folio,a.label,a.mesero,a.discount + '%',
      fmtMXN(accountTotal({ ...a, discount: 0 }) - accountTotal(a)),fmtMXN(accountTotal(a))]);
  }
  if (tab === 'Cancelaciones') {
    headers = ['Fecha','Mesa','Producto','Cantidad','Motivo','Importe cancelado'];
    rows = cancellations.map(c => [c.at.slice(0,10),c.label,c.name,c.qty,c.reason,fmtMXN(c.priceCents * c.qty)]);
    total = subtotal = cancellations.reduce((sum,c) => sum + c.priceCents * c.qty, 0);
  }
  const totals = tab === 'Cancelaciones' ? ['Total cancelado',fmtMXN(total)] :
    ['Subtotal',fmtMXN(subtotal),'Descuento',fmtMXN(subtotal - total),'Total',fmtMXN(total)];
  return { headers, rows, totals };
}

export function reports(r, catalog) {
  const { headers, rows, totals } = reportData(r,catalog);
  const payments = ['Resumen','Caja'].includes(r.tab);
  const row = values => '<tr>' + values.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>';
  return `<section class="reports"><header><h1>Cierre y reportes</h1><div class="spacer"></div>
    <button data-act="nav" data-arg="corte">Corte del turno →</button></header>
    <nav>${tabs.map(t => `<button class="${t === r.tab ? 'active' : ''}" data-act="reportTab" data-arg="${t}">${t}</button>`).join('')}</nav>
    <div class="report-tools"><label>Desde <input type="date" id="from" value="${r.from}"></label>
      <label>Hasta <input type="date" id="to" value="${r.to}"></label>
      <button data-act="dates">Consultar</button><div class="spacer"></div>
      <button data-act="csv">Exportar CSV</button><button data-act="mail">Enviar</button><button data-act="printReport">Imprimir</button></div>
    <h3>${r.tab} · ${r.from} — ${r.to}</h3>
    <div class="report-scroll"><table><thead>${row(headers)}</thead><tbody>${rows.map(row).join('')}</tbody></table>
    ${rows.length ? '' : '<div class="empty">Sin registros en este periodo</div>'}</div>
    <footer class="${payments ? 'payment-totals' : ''}">${totals.map((v,i) => v === '' ? '' :
      `<span>${payments && i ? '<small>' + headers[i] + '</small>' : ''}${esc(v)}</span>`).join('')}</footer></section>`;
}

export function exportCsv(r, catalog) {
  const { headers, rows, totals } = reportData(r,catalog);
  const quote = v => '"' + String(v).replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"','""') + '"';
  const csv = [headers,...rows,totals].map(row => row.map(quote).join(',')).join('\r\n');
  return window.pos.csv(csv);
}
