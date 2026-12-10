// Ticket de 80 mm: vista previa en pantalla e impresión con @media print.
import * as S from '../store.js';
import { h, limpiar, money, num, fechaHora } from '../ui.js';
import { nombreUsuario, netoLinea, clientePorId } from '../domain.js';
import { etiquetaIdentificacion } from './clientes.js';

export function ticketVenta(v) {
  const cfg = S.get('config');
  const fila = (a, b, clase = '') => h('div', { class: `row ${clase}` }, h('span', {}, a), h('span', {}, b));
  const tasa = v.sub15 > 0 ? Math.round(v.iva / v.sub15 * 100) : cfg.iva;
  const cliente = clientePorId(v.clienteId);
  return h('div', { class: 'ticket' },
    h('div', { class: 'c b' }, cfg.negocio),
    h('div', { class: 'c' }, `RUC ${cfg.ruc}`),
    h('div', { class: 'c' }, cfg.direccion),
    h('div', { class: 'c' }, `Tel. ${cfg.telefono}`),
    h('hr'),
    h('div', { class: 'c b' }, 'COMPROBANTE DE VENTA — DEMO'),
    h('div', { class: 'c' }, 'Sin validez tributaria'),
    fila('N.º', v.numero), fila('Fecha', fechaHora(v.fecha)), fila('Cajero', nombreUsuario(v.usuarioId)),
    fila('Cliente', cliente ? cliente.nombre : 'Consumidor final'),
    cliente ? fila(etiquetaIdentificacion(cliente).split(' ')[0], cliente.identificacion) : null,
    v.estado === 'anulada' ? h('div', { class: 'c b' }, '*** VENTA ANULADA ***') : null,
    h('hr'),
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Cant'), h('th', {}, 'Descripción'), h('th', { class: 'num' }, 'Total'))),
      h('tbody', {}, v.lineas.map((l) => h('tr', {},
        h('td', {}, num(l.cant)),
        h('td', {}, `${l.nombre}${l.grava ? '' : ' (0%)'}`, h('br'), `${money(l.precio)} c/u${l.descPct ? ` -${l.descPct}%` : ''}`),
        h('td', { class: 'num' }, money(netoLinea(l, 0))))))),
    h('hr'),
    v.descuento > 0 ? fila('Descuentos', `-${money(v.descuento)}`) : null,
    v.descGlobalPct ? fila('Desc. global', `${v.descGlobalPct} %`) : null,
    fila('Subtotal 0 %', money(v.sub0)),
    fila(`Subtotal ${tasa} %`, money(v.sub15)),
    fila(`IVA ${tasa} %`, money(v.iva)),
    fila('TOTAL', money(v.total), 'total-row'),
    h('hr'),
    v.pagos.efectivo ? fila('Efectivo', money(v.pagos.efectivo)) : null,
    v.pagos.tarjeta ? fila('Tarjeta', money(v.pagos.tarjeta)) : null,
    v.pagos.transferencia ? fila('Transferencia', money(v.pagos.transferencia)) : null,
    v.pagos.efectivo ? fila('Recibido', money(v.recibido)) : null,
    v.pagos.efectivo ? fila('Vuelto', money(v.vuelto)) : null,
    h('hr'),
    h('div', { class: 'c' }, cfg.mensajeTicket));
}

export function imprimirTicket(v) {
  const area = document.getElementById('print-area');
  limpiar(area);
  area.append(ticketVenta(v));
  window.print();
}
