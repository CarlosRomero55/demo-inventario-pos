import * as S from '../store.js';
import { h, limpiar, money, num, pct, tabla, encabezado, boton, claveDia, desdeClave, descargarCsv, round2, fecha } from '../ui.js';
import { ventasEmitidas, nombreUsuario, nombreCategoria, netoLinea } from '../domain.js';

const PESTANAS = [
  ['dia', 'Por día'],
  ['producto', 'Por producto'],
  ['categoria', 'Por categoría'],
  ['cajero', 'Por cajero']
];

export default function reportes(main) {
  const hoy = new Date();
  const hace30 = new Date(); hace30.setDate(hoy.getDate() - 29);
  const estado = { desde: claveDia(hace30), hasta: claveDia(hoy), tab: 'dia' };
  let actual = { encabezados: [], filas: [] };

  const inDesde = h('input', { type: 'date', id: 'r-desde', value: estado.desde });
  const inHasta = h('input', { type: 'date', id: 'r-hasta', value: estado.hasta });
  inDesde.addEventListener('change', () => { estado.desde = inDesde.value; pintar(); });
  inHasta.addEventListener('change', () => { estado.hasta = inHasta.value; pintar(); });

  const preset = (dias, etiqueta) => boton(etiqueta, () => {
    const d = new Date(); d.setDate(d.getDate() - (dias - 1));
    inDesde.value = estado.desde = claveDia(d);
    inHasta.value = estado.hasta = claveDia(new Date());
    pintar();
  }, { variante: 'ghost', class: 'btn btn-ghost btn-sm' });
  const mesActual = boton('Este mes', () => {
    inDesde.value = estado.desde = claveDia(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
    inHasta.value = estado.hasta = claveDia(hoy);
    pintar();
  }, { variante: 'ghost', class: 'btn btn-ghost btn-sm' });

  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Tipo de reporte' });
  const panel = h('div', { role: 'tabpanel', id: 'r-panel' });
  const resumen = h('div', { class: 'kpis' });

  main.append(
    encabezado('Reportes', 'Ventas emitidas (sin anuladas). Montos netos sin IVA salvo donde se indica.', [boton('Exportar CSV', () => exportar())]),
    h('div', { class: 'toolbar' },
      h('div', { class: 'field' }, h('label', { for: 'r-desde' }, 'Desde'), inDesde),
      h('div', { class: 'field' }, h('label', { for: 'r-hasta' }, 'Hasta'), inHasta),
      h('div', { class: 'actions' }, preset(7, 'Últimos 7 días'), preset(30, 'Últimos 30 días'), mesActual, preset(60, 'Últimos 60 días'))),
    resumen, tabs, panel);

  function ventasRango() {
    const d = estado.desde ? desdeClave(estado.desde) : new Date(0);
    const ha = estado.hasta ? desdeClave(estado.hasta, true) : new Date(8.64e15);
    return ventasEmitidas().filter((v) => { const f = new Date(v.fecha); return f >= d && f <= ha; });
  }

  function pintarTabs() {
    limpiar(tabs);
    for (const [k, t] of PESTANAS) {
      const b = h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === estado.tab), 'aria-controls': 'r-panel', tabindex: k === estado.tab ? '0' : '-1' }, t);
      b.addEventListener('click', () => { estado.tab = k; pintar(); });
      b.addEventListener('keydown', (e) => {
        if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
        const i = PESTANAS.findIndex(([x]) => x === estado.tab);
        estado.tab = PESTANAS[(i + (e.key === 'ArrowRight' ? 1 : PESTANAS.length - 1)) % PESTANAS.length][0];
        pintar();
        tabs.querySelector('[aria-selected="true"]').focus();
      });
      tabs.append(b);
    }
  }

  function pintar() {
    pintarTabs();
    const ventas = ventasRango();
    const neto = ventas.reduce((s, v) => s + v.sub0 + v.sub15, 0);
    const costo = ventas.reduce((s, v) => s + v.lineas.reduce((a, l) => a + l.cant * l.costo, 0), 0);
    const total = ventas.reduce((s, v) => s + v.total, 0);
    limpiar(resumen);
    resumen.append(
      kpi('Ventas', num(ventas.length)), kpi('Total con IVA', money(total)), kpi('Venta neta', money(neto)),
      kpi('Utilidad bruta', money(neto - costo)), kpi('Margen', pct(neto ? (neto - costo) / neto * 100 : 0)));

    limpiar(panel);
    const r = { dia: porDia, producto: porProducto, categoria: porCategoria, cajero: porCajero }[estado.tab](ventas);
    actual = r;
    panel.append(tabla(r.columnas, r.filas, { vacio: 'Sin ventas en el rango.', caption: PESTANAS.find(([k]) => k === estado.tab)[1] }));
  }

  function exportar() {
    descargarCsv(`reporte_${estado.tab}_${estado.desde}_${estado.hasta}.csv`, actual.encabezados, actual.filas.map(actual.csv));
  }

  pintar();
}

function kpi(l, v) { return h('div', { class: 'kpi' }, h('p', { class: 'kpi-label' }, l), h('p', { class: 'kpi-value' }, v)); }

function margen(neto, costo) { return neto ? (neto - costo) / neto * 100 : 0; }

function porDia(ventas) {
  const m = new Map();
  for (const v of ventas) {
    const k = claveDia(v.fecha);
    const a = m.get(k) || { k, n: 0, sub0: 0, sub15: 0, iva: 0, total: 0 };
    a.n++; a.sub0 += v.sub0; a.sub15 += v.sub15; a.iva += v.iva; a.total += v.total;
    m.set(k, a);
  }
  const filas = [...m.values()].sort((a, b) => (a.k < b.k ? 1 : -1));
  return {
    filas,
    columnas: [
      { label: 'Día', render: (r) => fecha(desdeClave(r.k)) },
      { label: 'Ventas', class: 'num', render: (r) => num(r.n) },
      { label: 'Subtotal 0 %', class: 'num', render: (r) => money(r.sub0) },
      { label: 'Subtotal con IVA', class: 'num', render: (r) => money(r.sub15) },
      { label: 'IVA', class: 'num', render: (r) => money(r.iva) },
      { label: 'Total', class: 'num', render: (r) => money(r.total) },
      { label: 'Ticket prom.', class: 'num', render: (r) => money(r.total / r.n) }
    ],
    encabezados: ['Fecha', 'Ventas', 'Subtotal 0%', 'Subtotal gravado', 'IVA', 'Total', 'Ticket promedio'],
    csv: (r) => [r.k, r.n, round2(r.sub0), round2(r.sub15), round2(r.iva), round2(r.total), round2(r.total / r.n)]
  };
}

function acumularLineas(ventas, clave) {
  const m = new Map();
  for (const v of ventas) {
    for (const l of v.lineas) {
      const k = clave(l, v);
      const a = m.get(k) || { k, cant: 0, neto: 0, costo: 0, ventas: new Set() };
      a.cant += l.cant; a.neto += netoLinea(l, v.descGlobalPct); a.costo += l.cant * l.costo; a.ventas.add(v.id);
      m.set(k, a);
    }
  }
  return [...m.values()].sort((a, b) => b.neto - a.neto);
}

function porProducto(ventas) {
  const prods = S.get('productos');
  const filas = acumularLineas(ventas, (l) => l.productoId).map((a) => ({ ...a, p: prods.find((x) => x.id === a.k) }));
  return {
    filas,
    columnas: [
      { label: 'Producto', render: (r) => r.p?.nombre || '—' },
      { label: 'SKU', render: (r) => r.p?.sku || '—' },
      { label: 'Cantidad', class: 'num', render: (r) => num(r.cant) },
      { label: 'Venta neta', class: 'num', render: (r) => money(r.neto) },
      { label: 'Costo', class: 'num', render: (r) => money(r.costo) },
      { label: 'Utilidad', class: 'num', render: (r) => money(r.neto - r.costo) },
      { label: 'Margen', class: 'num', render: (r) => pct(margen(r.neto, r.costo)) }
    ],
    encabezados: ['Producto', 'SKU', 'Categoría', 'Cantidad', 'Venta neta', 'Costo', 'Utilidad', 'Margen %'],
    csv: (r) => [r.p?.nombre, r.p?.sku, nombreCategoria(r.p?.categoriaId), round2(r.cant), round2(r.neto), round2(r.costo), round2(r.neto - r.costo), round2(margen(r.neto, r.costo))]
  };
}

function porCategoria(ventas) {
  const prods = S.get('productos');
  const total = ventas.reduce((s, v) => s + v.sub0 + v.sub15, 0) || 1;
  const filas = acumularLineas(ventas, (l) => prods.find((p) => p.id === l.productoId)?.categoriaId ?? 0);
  return {
    filas,
    columnas: [
      { label: 'Categoría', render: (r) => nombreCategoria(r.k) },
      { label: 'Unidades', class: 'num', render: (r) => num(r.cant) },
      { label: 'Venta neta', class: 'num', render: (r) => money(r.neto) },
      { label: 'Participación', class: 'num', render: (r) => pct(r.neto / total * 100) },
      { label: 'Utilidad', class: 'num', render: (r) => money(r.neto - r.costo) },
      { label: 'Margen', class: 'num', render: (r) => pct(margen(r.neto, r.costo)) }
    ],
    encabezados: ['Categoría', 'Unidades', 'Venta neta', 'Participación %', 'Utilidad', 'Margen %'],
    csv: (r) => [nombreCategoria(r.k), round2(r.cant), round2(r.neto), round2(r.neto / total * 100), round2(r.neto - r.costo), round2(margen(r.neto, r.costo))]
  };
}

function porCajero(ventas) {
  const anuladas = S.get('ventas').filter((v) => v.estado === 'anulada');
  const m = new Map();
  for (const v of ventas) {
    const a = m.get(v.usuarioId) || { k: v.usuarioId, n: 0, total: 0, desc: 0, efectivo: 0, tarjeta: 0, transferencia: 0 };
    a.n++; a.total += v.total; a.desc += v.descuento;
    a.efectivo += v.pagos.efectivo || 0; a.tarjeta += v.pagos.tarjeta || 0; a.transferencia += v.pagos.transferencia || 0;
    m.set(v.usuarioId, a);
  }
  const filas = [...m.values()].sort((a, b) => b.total - a.total).map((a) => ({ ...a, anul: anuladas.filter((v) => v.usuarioId === a.k).length }));
  return {
    filas,
    columnas: [
      { label: 'Cajero', render: (r) => nombreUsuario(r.k) },
      { label: 'Ventas', class: 'num', render: (r) => num(r.n) },
      { label: 'Total con IVA', class: 'num', render: (r) => money(r.total) },
      { label: 'Ticket prom.', class: 'num', render: (r) => money(r.total / r.n) },
      { label: 'Descuentos', class: 'num', render: (r) => money(r.desc) },
      { label: 'Efectivo', class: 'num', render: (r) => money(r.efectivo) },
      { label: 'Tarjeta', class: 'num', render: (r) => money(r.tarjeta) },
      { label: 'Transferencia', class: 'num', render: (r) => money(r.transferencia) },
      { label: 'Anuladas (total)', class: 'num', render: (r) => num(r.anul) }
    ],
    encabezados: ['Cajero', 'Ventas', 'Total', 'Ticket promedio', 'Descuentos', 'Efectivo', 'Tarjeta', 'Transferencia', 'Anuladas'],
    csv: (r) => [nombreUsuario(r.k), r.n, round2(r.total), round2(r.total / r.n), round2(r.desc), round2(r.efectivo), round2(r.tarjeta), round2(r.transferencia), r.anul]
  };
}
