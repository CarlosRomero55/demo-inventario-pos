import * as S from '../store.js';
import { h, limpiar, money, num, tabla, encabezado, boton, badge, modal, aviso, confirmar, fechaHora, claveDia, desdeClave } from '../ui.js';
import { anularVenta, nombreUsuario, nombreCliente } from '../domain.js';
import { ticketVenta, imprimirTicket } from './ticket.js';

const METODO = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', mixto: 'Mixto' };

export default function ventas(main, ctx) {
  const hoy = new Date();
  const hace7 = new Date(); hace7.setDate(hoy.getDate() - 7);
  const estado = { desde: claveDia(hace7), hasta: claveDia(hoy), estado: '', q: '' };
  const inDesde = h('input', { type: 'date', id: 'v-desde', value: estado.desde });
  const inHasta = h('input', { type: 'date', id: 'v-hasta', value: estado.hasta });
  const selEstado = h('select', { id: 'v-estado' }, [['', 'Todas'], ['emitida', 'Emitidas'], ['anulada', 'Anuladas']].map(([v, t]) => h('option', { value: v }, t)));
  const inQ = h('input', { type: 'search', id: 'v-q', placeholder: 'N.º de venta' });
  for (const [el, k] of [[inDesde, 'desde'], [inHasta, 'hasta'], [selEstado, 'estado'], [inQ, 'q']]) el.addEventListener('input', () => { estado[k] = el.value; pintar(); });

  const lista = h('div');
  main.append(encabezado('Historial de ventas', 'Consulta, reimpresión y anulación (supervisor o administrador, con motivo).'),
    h('div', { class: 'toolbar' },
      h('div', { class: 'field' }, h('label', { for: 'v-desde' }, 'Desde'), inDesde),
      h('div', { class: 'field' }, h('label', { for: 'v-hasta' }, 'Hasta'), inHasta),
      h('div', { class: 'field' }, h('label', { for: 'v-estado' }, 'Estado'), selEstado),
      h('div', { class: 'field grow' }, h('label', { for: 'v-q' }, 'Buscar'), inQ)),
    lista);

  function pintar() {
    const d = estado.desde ? desdeClave(estado.desde) : new Date(0);
    const ha = estado.hasta ? desdeClave(estado.hasta, true) : new Date(8.64e15);
    const q = estado.q.trim().toUpperCase();
    const filas = S.get('ventas').filter((v) => {
      const f = new Date(v.fecha);
      return f >= d && f <= ha && (!estado.estado || v.estado === estado.estado) && (!q || v.numero.includes(q));
    }).sort((a, b) => b.id - a.id);
    const total = filas.filter((v) => v.estado === 'emitida').reduce((s, v) => s + v.total, 0);
    limpiar(lista);
    lista.append(h('p', { class: 'muted small' }, `${filas.length} venta(s) · total emitido ${money(total)}`));
    lista.append(tabla([
      { label: 'N.º', render: (v) => h('code', {}, v.numero) },
      { label: 'Fecha', render: (v) => fechaHora(v.fecha) },
      { label: 'Cajero', render: (v) => nombreUsuario(v.usuarioId) },
      { label: 'Cliente', render: (v) => nombreCliente(v.clienteId) },
      { label: 'Ítems', class: 'num', render: (v) => num(v.lineas.length) },
      { label: 'Pago', render: (v) => METODO[v.metodo] || v.metodo },
      { label: 'Total', class: 'num', render: (v) => money(v.total) },
      { label: 'Estado', render: (v) => (v.estado === 'anulada' ? badge('Anulada', 'danger') : badge('Emitida', 'ok')) },
      {
        label: 'Acciones', render: (v) => h('div', { class: 'actions' },
          boton('Ver', () => ver(v), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Ver venta ${v.numero}` }),
          ctx.esGerencia && v.estado === 'emitida' ? boton('Anular', () => anular(v), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Anular venta ${v.numero}` }) : null)
      }
    ], filas.slice(0, 300), { caption: 'Historial de ventas' }));
  }

  function ver(v) {
    const m = modal({
      titulo: `Venta ${v.numero}`,
      cuerpo: h('div', {},
        v.anulacion ? h('p', { class: 'badge badge-danger' }, `Anulada por ${nombreUsuario(v.anulacion.usuarioId)}: ${v.anulacion.motivo}`) : null,
        h('div', { class: 'mt' }, ticketVenta(v))),
      acciones: [boton('Imprimir', () => imprimirTicket(v), { variante: 'ghost' }), boton('Cerrar', () => m.cerrar())]
    });
  }

  async function anular(v) {
    const motivo = await confirmar({
      titulo: `Anular venta ${v.numero}`,
      mensaje: `Se devolverá el stock de ${v.lineas.length} producto(s) y la venta de ${money(v.total)} saldrá de los reportes.`,
      textoOk: 'Anular venta', pedirMotivo: true, etiquetaMotivo: 'Motivo de la anulación'
    });
    if (!motivo) return;
    try { await anularVenta(v.id, motivo); aviso(`Venta ${v.numero} anulada.`); pintar(); } catch (e) { aviso(e.message, 'error'); }
  }

  pintar();
}
