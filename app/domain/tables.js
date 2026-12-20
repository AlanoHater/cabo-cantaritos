import { defaultLayout, displayAccount } from './layout.js';

export function tableChanges(state, cmd, layout = defaultLayout) {
  const account = state.accounts.get(cmd.folio);
  if (!account || account.estado !== 'abierta') return { error: 'cuenta_no_abierta' };
  if (cmd.version !== state.version) return { error: 'cuenta_modificada' };
  const change = (a, fields) => ({ type: 'AccountChanged', folio: a.folio, fields });
  const invalid = { error: 'datos_invalidos' };
  const { action, value, qty, lineId } = cmd;
  const line = account.lines.find(item => item.id === lineId);
  const validQty = line && Number.isSafeInteger(qty) && qty > 0 && qty <= line.qty;
  const remaining = () => account.lines.map(item => item === line ? { ...item, qty: item.qty - qty } : item).filter(item => item.qty);
  switch (action) {
    case 'waiter':
      if (typeof value !== 'string' || !value.trim() || value.length > 60) return invalid;
      return [change(account, { mesero: value })];
    case 'discount':
      if (!Number.isInteger(value) || value < 0 || value > 100) return { error: 'descuento_invalido' };
      return [change(account, { discount: value })];
    case 'move':
    case 'split': {
      if (!layout.some(t => t.id === value)) return invalid;
      const label = 'Mesa ' + value;
      if ([...state.accounts.values()].some(a => a.estado === 'abierta' && a.label === label)) return { error: 'mesa_ocupada' };
      if (action === 'move') return [change(account, { label })];
      if (!validQty) return { error: 'cantidad_invalida' };
      if (!remaining().length) return { error: 'division_vacia' };
      const folio = String(state.nextFolio).padStart(4, '0');
      return [
        change(account, { lines: remaining() }),
        { type: 'AccountOpened', folio, label, mesero: account.mesero },
        change({ folio }, { lines: [{ ...line, qty, id: cmd.commandId + '/split' }], discount: account.discount || 0 })
      ];
    }
    case 'merge': {
      const other = state.accounts.get(value);
      if (!other || other === account || other.estado !== 'abierta') return invalid;
      if ((other.discount || 0) !== (account.discount || 0)) return { error: 'descuentos_distintos' };
      return [change(account, { lines: [...account.lines, ...other.lines] }),
        change(other, { estado: 'unida', mergedInto: account.folio, lines: [] })];
    }
    case 'cancel': {
      if (!validQty) return { error: 'cantidad_invalida' };
      if (typeof value !== 'string' || !value.trim() || value.length > 150) return { error: 'motivo_invalido' };
      const lines = remaining();
      return [{ ...change(account, { lines, estado: lines.length ? 'abierta' : 'cancelada' }),
        cancellation: { label: displayAccount(account, layout).label, mesero: account.mesero, name: line.name, qty, priceCents: line.priceCents, reason: value } }];
    }
    default: return invalid;
  }
}
