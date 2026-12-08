import * as S from '../store.js';
import { h, money, num, pct, tabla, encabezado, tarjeta, boton, claveDia, inicioDia, round2 } from '../ui.js';
import { ventasEmitidas, productosStockBajo, nombreCategoria } from '../domain.js';
import { graficoBarras } from '../charts.js';
import { tarjetaPregunta } from './pregunta.js';

const netoSinIva = (v) => v.sub0 + v.sub15;
const costoVenta = (v) => v.lineas.reduce((s, l) => s + l.cant * l.costo, 0);

function sumar(ventas) {
  const total = round2(ventas.reduce((s, v) => s + v.total, 0));
  return { total, n: ventas.length };
}

function kpi(label, valor, sub) {
  return h('div', { class: 'kpi' }, h('p', { class: 'kpi-label' }, label), h('p', { class: 'kpi-value' }, valor), sub ? h('p', { class: 'kpi-sub' }, sub) : null);
}

function variacion(actual, anterior) {
  if (!anterior) return null;
  const d = (actual - anterior) / anterior * 100;
  const sube = d >= 0;
  return h('span', { class: sube ? 'delta-up' : 'delta-down' }, `${sube ? '▲' : '▼'} ${Math.abs(d).toFixed(1)} %`);
}

export default function dashboard(main, ctx) {
  const ventas = ventasEmitidas();
  const ahora = new Date();
  const hoy = inicioDia(ahora);
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  const hace7 = new Date(hoy); hace7.setDate(hoy.getDate() - 6);
  const hace14 = new Date(hoy); hace14.setDate(hoy.getDate() - 13);
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);

  const enRango = (desde, hasta) => ventas.filter((v) => { const f = new Date(v.fecha); return f >= desde && f < hasta; });
  const vHoy = enRango(hoy, new Date(hoy.getTime() + 864e5));
  const vAyerMismaHora = enRango(ayer, new Date(ahora.getTime() - 864e5));
  const vSemana = enRango(hace7, new Date(hoy.getTime() + 864e5));
  const vSemanaAnt = enRango(hace14, hace7);
  const vMes = enRango(inicioMes, new Date(hoy.getTime() + 864e5));

  const sHoy = sumar(vHoy), sSemana = sumar(vSemana), sMes = sumar(vMes);
  const ticket = sMes.n ? sMes.total / sMes.n : 0;
  const netoMes = vMes.reduce((s, v) => s + netoSinIva(v), 0);
  const costoMes = vMes.reduce((s, v) => s + costoVenta(v), 0);
  const margen = netoMes ? (netoMes - costoMes) / netoMes * 100 : 0;

  const nombreMes = new Intl.DateTimeFormat('es-EC', { month: 'long' }).format(hoy);

  main.append(encabezado('Dashboard', `Resumen al ${new Intl.DateTimeFormat('es-EC', { dateStyle: 'full' }).format(ahora)}`,
    [boton('Abrir punto de venta', () => ctx.navegar('pos'))]));

  const subHoy = h('span', {}, `${sHoy.n} ventas `, variacion(sHoy.total, sumar(vAyerMismaHora).total), sumar(vAyerMismaHora).total ? ' vs. ayer a esta hora' : '');
  const subSemana = h('span', {}, `${sSemana.n} ventas `, variacion(sSemana.total, sumar(vSemanaAnt).total), ' vs. 7 días previos');

  main.append(h('div', { class: 'kpis' },
    kpi('Ventas de hoy', money(sHoy.total), subHoy),
    kpi('Últimos 7 días', money(sSemana.total), subSemana),
    kpi(`Ventas de ${nombreMes}`, money(sMes.total), `${sMes.n} ventas en el mes`),
    kpi('Ticket promedio', money(ticket), `Mes en curso`),
    kpi('Margen bruto', pct(margen), `${money(netoMes - costoMes)} sobre venta sin IVA`)));

  // Ventas por día (últimos 30 días)
  const dias = [];
  for (let i = 29; i >= 0; i--) { const d = new Date(hoy); d.setDate(hoy.getDate() - i); dias.push(d); }
  const porDia = new Map(dias.map((d) => [claveDia(d), 0]));
  for (const v of ventas) { const k = claveDia(v.fecha); if (porDia.has(k)) porDia.set(k, porDia.get(k) + v.total); }
  const fmtCorto = new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short' });
  const etiquetas = dias.map((d) => fmtCorto.format(d));
  const valores = [...porDia.values()].map(round2);

  const cajaDias = tarjeta('Ventas por día · últimos 30 días');
  cajaDias.append(h('p', { class: 'muted small' }, 'Total con IVA. Los sábados y las quincenas concentran más movimiento.'));
  const limpiezas = [];
  limpiezas.push(graficoBarras(cajaDias, { etiquetas, valores, nombre: 'Ventas' }));
  cajaDias.append(h('details', { class: 'datos' }, h('summary', {}, 'Ver datos en tabla'),
    tabla([{ label: 'Día', key: 'd' }, { label: 'Ventas', class: 'num', render: (r) => money(r.v) }],
      dias.map((d, i) => ({ d: fecha(d), v: valores[i] })).reverse(), { caption: 'Ventas por día' })));

  // Top 5 productos (30 días)
  const desde30 = dias[0];
  const acumulado = new Map();
  for (const v of ventas) {
    if (new Date(v.fecha) < desde30) continue;
    for (const l of v.lineas) {
      const a = acumulado.get(l.productoId) || { nombre: l.nombre, cant: 0, venta: 0 };
      a.cant += l.cant;
      a.venta += l.cant * l.precio * (1 - l.descPct / 100) * (1 - (v.descGlobalPct || 0) / 100);
      acumulado.set(l.productoId, a);
    }
  }
  const top = [...acumulado.values()].sort((a, b) => b.venta - a.venta).slice(0, 5);
  const cajaTop = tarjeta('Top 5 productos · 30 días');
  cajaTop.append(h('p', { class: 'muted small' }, 'Por venta neta sin IVA.'));
  limpiezas.push(graficoBarras(cajaTop, { etiquetas: top.map((t) => t.nombre), valores: top.map((t) => round2(t.venta)), horizontal: true, nombre: 'Venta neta' }));
  cajaTop.append(h('details', { class: 'datos' }, h('summary', {}, 'Ver datos en tabla'),
    tabla([{ label: 'Producto', key: 'nombre' }, { label: 'Unidades', class: 'num', render: (r) => num(r.cant) }, { label: 'Venta neta', class: 'num', render: (r) => money(r.venta) }], top, { caption: 'Top 5 productos' })));

  // Alertas de stock bajo
  const bajos = productosStockBajo().sort((a, b) => a.stock / (a.minimo || 1) - b.stock / (b.minimo || 1));
  const cajaAlertas = tarjeta(`Alertas de stock bajo (${bajos.length})`);
  if (!bajos.length) cajaAlertas.append(h('p', { class: 'muted' }, 'Todo el inventario está sobre el mínimo.'));
  else {
    cajaAlertas.append(h('ul', { class: 'alert-list' }, bajos.map((p) => h('li', { class: 'alert-item' },
      h('div', {}, h('strong', {}, p.nombre), h('span', { class: 'muted small' }, `${p.sku} · ${nombreCategoria(p.categoriaId)}`)),
      h('span', { class: `badge ${p.stock === 0 ? 'badge-danger' : 'badge-warn'}` }, `${num(p.stock)} / mín. ${num(p.minimo)}`)))));
    cajaAlertas.append(h('div', { class: 'actions' }, boton('Registrar compra', () => ctx.navegar('compras'), { variante: 'ghost', class: 'btn btn-ghost btn-sm' })));
    cajaAlertas.lastChild.classList.add('mt');
  }

  main.append(tarjetaPregunta(ctx));
  main.append(h('div', { class: 'grid grid-3' }, cajaDias, h('div', { class: 'grid' }, cajaAlertas)));
  main.append(h('div', { class: 'grid grid-2 mt-1' }, cajaTop, resumenMetodos(vMes)));

  return () => limpiezas.forEach((f) => f());
}

function fecha(d) { return new Intl.DateTimeFormat('es-EC', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(d); }

function resumenMetodos(ventasMes) {
  const tot = { efectivo: 0, tarjeta: 0, transferencia: 0 };
  for (const v of ventasMes) for (const k of Object.keys(tot)) tot[k] += v.pagos[k] || 0;
  const total = Object.values(tot).reduce((s, x) => s + x, 0) || 1;
  const filas = Object.entries(tot).map(([k, v]) => ({ k: k[0].toUpperCase() + k.slice(1), v, p: v / total * 100 }));
  const caja = tarjeta('Cobros del mes por método de pago');
  caja.append(h('ul', { class: 'bars' }, filas.map((f) => {
    const barra = h('span', { class: 'bar-fill' });
    barra.style.width = `${f.p.toFixed(1)}%`;
    return h('li', {},
      h('div', { class: 'bar-head' }, h('span', {}, f.k), h('span', { class: 'num' }, `${money(f.v)} · ${f.p.toFixed(0)} %`)),
      h('span', { class: 'bar-track' }, barra));
  })));
  caja.append(h('p', { class: 'muted small' }, `Total cobrado: ${money(total)}`));
  return caja;
}
