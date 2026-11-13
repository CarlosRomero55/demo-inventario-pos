import * as S from '../store.js';
import { h, limpiar, money, num, tabla, encabezado, boton, badge, fechaHora, claveDia, desdeClave, descargarCsv } from '../ui.js';
import { nombreUsuario } from '../domain.js';
import { dialogoAjuste } from './productos.js';

const ETIQUETA = { entrada: ['Entrada', 'ok'], salida: ['Salida', 'neutral'], ajuste: ['Ajuste', 'warn'] };

export default function kardex(main, ctx) {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const productos = [...S.get('productos')].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const hoy = new Date();
  const hace30 = new Date(); hace30.setDate(hoy.getDate() - 30);
  const estado = { productoId: Number(params.get('p')) || 0, tipo: '', desde: claveDia(hace30), hasta: claveDia(hoy) };

  const selProd = h('select', { id: 'k-prod' }, h('option', { value: '0' }, 'Todos los productos'),
    productos.map((p) => h('option', { value: p.id, selected: p.id === estado.productoId }, `${p.nombre} (${p.sku})`)));
  const selTipo = h('select', { id: 'k-tipo' }, [['', 'Todos'], ['entrada', 'Entradas'], ['salida', 'Salidas'], ['ajuste', 'Ajustes']].map(([v, t]) => h('option', { value: v }, t)));
  const inDesde = h('input', { type: 'date', id: 'k-desde', value: estado.desde });
  const inHasta = h('input', { type: 'date', id: 'k-hasta', value: estado.hasta });
  for (const [el, k] of [[selProd, 'productoId'], [selTipo, 'tipo'], [inDesde, 'desde'], [inHasta, 'hasta']]) {
    el.addEventListener('change', () => { estado[k] = k === 'productoId' ? Number(el.value) : el.value; pintar(); });
  }

  const resumen = h('div');
  const lista = h('div');
  const btnAjuste = boton('+ Ajuste de inventario', () => {
    const p = S.get('productos').find((x) => x.id === estado.productoId);
    if (!p) { selProd.focus(); return; }
    dialogoAjuste(p, ctx, pintar);
  });

  main.append(
    encabezado('Kardex y ajustes', 'Cada movimiento de inventario con fecha, usuario, cantidad y saldo.',
      [btnAjuste, boton('Exportar CSV', () => exportar(), { variante: 'ghost' })]),
    h('div', { class: 'toolbar' },
      h('div', { class: 'field grow' }, h('label', { for: 'k-prod' }, 'Producto'), selProd),
      h('div', { class: 'field' }, h('label', { for: 'k-tipo' }, 'Tipo'), selTipo),
      h('div', { class: 'field' }, h('label', { for: 'k-desde' }, 'Desde'), inDesde),
      h('div', { class: 'field' }, h('label', { for: 'k-hasta' }, 'Hasta'), inHasta)),
    resumen, lista);

  function movimientos() {
    const desde = estado.desde ? desdeClave(estado.desde) : new Date(0);
    const hasta = estado.hasta ? desdeClave(estado.hasta, true) : new Date(8.64e15);
    return S.get('kardex').filter((k) => {
      if (estado.productoId && k.productoId !== estado.productoId) return false;
      if (estado.tipo && k.tipo !== estado.tipo) return false;
      const f = new Date(k.fecha);
      return f >= desde && f <= hasta;
    }).sort((a, b) => b.id - a.id);
  }

  const nombreProd = (id) => S.get('productos').find((p) => p.id === id)?.nombre || '—';

  function pintar() {
    const movs = movimientos();
    btnAjuste.disabled = !estado.productoId;
    btnAjuste.title = estado.productoId ? '' : 'Elige un producto para ajustar';
    limpiar(resumen);
    if (estado.productoId) {
      const p = S.get('productos').find((x) => x.id === estado.productoId);
      const ent = movs.filter((m) => m.cant > 0).reduce((s, m) => s + m.cant, 0);
      const sal = movs.filter((m) => m.cant < 0).reduce((s, m) => s - m.cant, 0);
      resumen.append(h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('p', { class: 'kpi-label' }, 'Stock actual'), h('p', { class: 'kpi-value' }, `${num(p.stock)}`), h('p', { class: 'kpi-sub' }, `${p.unidad} · mínimo ${num(p.minimo)}`)),
        h('div', { class: 'kpi' }, h('p', { class: 'kpi-label' }, 'Entradas en el rango'), h('p', { class: 'kpi-value' }, num(ent))),
        h('div', { class: 'kpi' }, h('p', { class: 'kpi-label' }, 'Salidas en el rango'), h('p', { class: 'kpi-value' }, num(sal))),
        h('div', { class: 'kpi' }, h('p', { class: 'kpi-label' }, 'Costo promedio'), h('p', { class: 'kpi-value' }, money(p.costo)))));
    }
    limpiar(lista);
    const visibles = movs.slice(0, 300);
    lista.append(h('p', { class: 'muted small' }, `${movs.length} movimiento(s)${movs.length > 300 ? ' · se muestran los 300 más recientes (el CSV los incluye todos)' : ''}`));
    lista.append(tabla([
      { label: 'Fecha', render: (k) => fechaHora(k.fecha) },
      estado.productoId ? null : { label: 'Producto', render: (k) => nombreProd(k.productoId) },
      { label: 'Tipo', render: (k) => badge(...ETIQUETA[k.tipo]) },
      { label: 'Referencia', key: 'ref' },
      { label: 'Usuario', render: (k) => nombreUsuario(k.usuarioId) },
      { label: 'Entrada', class: 'num', render: (k) => (k.cant > 0 ? num(k.cant) : '') },
      { label: 'Salida', class: 'num', render: (k) => (k.cant < 0 ? num(-k.cant) : '') },
      { label: 'Saldo', class: 'num', render: (k) => h('strong', {}, num(k.saldo)) },
      { label: 'Motivo', render: (k) => k.motivo || '' }
    ].filter(Boolean), visibles, { caption: 'Movimientos de kardex' }));
  }

  function exportar() {
    const movs = movimientos();
    descargarCsv(`kardex_${estado.desde}_${estado.hasta}.csv`,
      ['Fecha', 'Producto', 'Tipo', 'Referencia', 'Usuario', 'Cantidad', 'Saldo', 'Costo', 'Motivo'],
      movs.map((k) => [fechaHora(k.fecha), nombreProd(k.productoId), k.tipo, k.ref, nombreUsuario(k.usuarioId), k.cant, k.saldo, k.costo, k.motivo]));
  }

  pintar();
}
