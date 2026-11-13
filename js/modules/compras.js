import * as S from '../store.js';
import { h, limpiar, money, num, tabla, encabezado, boton, campo, modal, aviso, marcarError, limpiarErrores, parseNumero, decimalesUnidad, fecha, claveDia, desdeClave, round2 } from '../ui.js';
import { registrarCompra, costoPromedio, nombreProveedor, nombreUsuario, nombreCategoria } from '../domain.js';

export default function compras(main, ctx) {
  const lista = h('div');
  main.append(encabezado('Compras', 'Cada compra suma stock y recalcula el costo con promedio ponderado.', [boton('+ Nueva compra', () => nuevaCompra())]), lista);

  function pintar() {
    limpiar(lista);
    const items = [...S.get('compras')].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    lista.append(tabla([
      { label: 'Fecha', render: (c) => fecha(c.fecha) },
      { label: 'N.º', render: (c) => h('code', {}, c.numero) },
      { label: 'Proveedor', render: (c) => nombreProveedor(c.proveedorId) },
      { label: 'Factura', render: (c) => c.factura || '—' },
      { label: 'Ítems', class: 'num', render: (c) => num(c.lineas.length) },
      { label: 'Total', class: 'num', render: (c) => money(c.total) },
      { label: 'Registró', render: (c) => nombreUsuario(c.usuarioId) },
      { label: '', render: (c) => boton('Ver', () => detalle(c), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Ver compra ${c.numero}` }) }
    ], items, { caption: 'Compras registradas' }));
  }

  function detalle(c) {
    modal({
      titulo: `Compra ${c.numero}`, ancho: 'ancho',
      cuerpo: h('div', {},
        h('p', {}, `${nombreProveedor(c.proveedorId)} · Factura ${c.factura || '—'} · ${fecha(c.fecha)}`),
        tabla([
          { label: 'Producto', key: 'nombre' },
          { label: 'Cantidad', class: 'num', render: (l) => num(l.cant) },
          { label: 'Costo unit.', class: 'num', render: (l) => money(l.costo) },
          { label: 'Subtotal', class: 'num', render: (l) => money(l.cant * l.costo) }
        ], c.lineas),
        h('p', { class: 'num mt' }, h('strong', {}, `Total: ${money(c.total)}`)))
    });
  }

  function nuevaCompra() {
    const productos = S.get('productos').filter((p) => p.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const lineas = [];
    const cuerpoLineas = h('tbody');
    const totalEl = h('strong', {}, money(0));

    const form = h('form', { novalidate: true },
      h('div', { class: 'form-grid' },
        campo({ label: 'Proveedor', name: 'proveedorId', required: true, opciones: [{ value: '', label: 'Selecciona…' }, ...S.get('proveedores').map((p) => ({ value: p.id, label: p.nombre }))] }),
        campo({ label: 'N.º de factura del proveedor', name: 'factura', required: true, attrs: { placeholder: '001-001-000000123', maxlength: 17 } }),
        campo({ label: 'Fecha', name: 'fecha', type: 'date', required: true, value: claveDia(new Date()), attrs: { max: claveDia(new Date()) } })),
      h('div', { class: 'toolbar mt' },
        h('div', { class: 'field grow' }, h('label', { for: 'c-prod' }, 'Agregar producto'),
          h('select', { id: 'c-prod' }, h('option', { value: '' }, 'Selecciona un producto…'),
            productos.map((p) => h('option', { value: p.id }, `${p.nombre} · ${p.sku} · stock ${num(p.stock)}${p.stock <= p.minimo ? ' (bajo)' : ''}`)))),
        boton('Agregar', () => agregar(), { variante: 'ghost' })),
      h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Producto', 'Stock', 'Cantidad', 'Costo unit.', 'Costo prom. nuevo', 'Subtotal', ''].map((t, i) => h('th', { scope: 'col', class: i >= 1 && i <= 5 ? 'num' : null }, t)))),
        cuerpoLineas)),
      h('p', { class: 'field-error', id: 'c-lineas-err', role: 'alert' }),
      h('p', { class: 'num mt' }, 'Total de la compra: ', totalEl));

    const m = modal({
      titulo: 'Nueva compra', cuerpo: form, ancho: 'ancho',
      acciones: [boton('Cancelar', () => m.cerrar(), { variante: 'ghost' }), boton('Registrar compra', () => form.requestSubmit())]
    });

    function agregar() {
      const sel = form.querySelector('#c-prod');
      const id = Number(sel.value);
      if (!id) return;
      if (lineas.some((l) => l.productoId === id)) { aviso('Ese producto ya está en la compra.', 'warn'); return; }
      const p = productos.find((x) => x.id === id);
      lineas.push({ productoId: id, cant: '', costo: String(p.costo.toFixed(2)) });
      sel.value = '';
      pintarLineas();
      cuerpoLineas.querySelector(`input[data-cant="${id}"]`)?.focus();
    }

    function pintarLineas() {
      limpiar(cuerpoLineas);
      let total = 0;
      if (!lineas.length) cuerpoLineas.append(h('tr', {}, h('td', { colspan: 7, class: 'empty' }, 'Agrega productos a la compra.')));
      for (const l of lineas) {
        const p = productos.find((x) => x.id === l.productoId);
        const cant = parseNumero(l.cant, { dec: decimalesUnidad(p.unidad) });
        const costo = parseNumero(l.costo, { dec: 4 });
        const valido = Number.isFinite(cant) && cant > 0 && Number.isFinite(costo);
        const prom = valido ? costoPromedio(p.stock, p.costo, cant, costo) : null;
        if (valido) total += cant * costo;
        const inCant = h('input', { type: 'text', inputmode: 'decimal', value: l.cant, 'aria-label': `Cantidad de ${p.nombre}`, dataset: { cant: p.id } });
        inCant.addEventListener('change', () => { l.cant = inCant.value; pintarLineas(); });
        const inCosto = h('input', { type: 'text', inputmode: 'decimal', value: l.costo, 'aria-label': `Costo unitario de ${p.nombre}` });
        inCosto.addEventListener('change', () => { l.costo = inCosto.value; pintarLineas(); });
        cuerpoLineas.append(h('tr', {},
          h('td', {}, h('strong', {}, p.nombre), h('div', { class: 'muted small' }, `${p.sku} · ${nombreCategoria(p.categoriaId)}`)),
          h('td', { class: 'num' }, num(p.stock)),
          h('td', { class: 'num' }, inCant),
          h('td', { class: 'num' }, inCosto),
          h('td', { class: 'num' }, prom === null ? '—' : `${money(p.costo)} → ${money(prom)}`),
          h('td', { class: 'num' }, valido ? money(cant * costo) : '—'),
          h('td', {}, boton('Quitar', () => { lineas.splice(lineas.indexOf(l), 1); pintarLineas(); }, { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Quitar ${p.nombre}` }))));
      }
      totalEl.textContent = money(total);
    }
    pintarLineas();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      limpiarErrores(form);
      const errLineas = form.querySelector('#c-lineas-err');
      errLineas.textContent = '';
      const f = form.elements;
      let ok = true;
      if (!f.proveedorId.value) { marcarError(form, 'proveedorId', 'Selecciona un proveedor.'); ok = false; }
      if (!/^[0-9-]{3,17}$/.test(f.factura.value.trim())) { marcarError(form, 'factura', 'Usa solo números y guiones.'); ok = false; }
      if (!f.fecha.value || f.fecha.value > claveDia(new Date())) { marcarError(form, 'fecha', 'Fecha no válida (no puede ser futura).'); ok = false; }
      const listas = [];
      for (const l of lineas) {
        const p = productos.find((x) => x.id === l.productoId);
        const cant = parseNumero(l.cant, { dec: decimalesUnidad(p.unidad) });
        const costo = parseNumero(l.costo, { dec: 4 });
        if (!Number.isFinite(cant) || cant <= 0 || !Number.isFinite(costo)) { errLineas.textContent = `Revisa cantidad y costo de ${p.nombre}.`; ok = false; break; }
        listas.push({ productoId: p.id, cant, costo });
      }
      if (!lineas.length) { errLineas.textContent = 'Agrega al menos un producto.'; ok = false; }
      if (!ok) return;
      const hoy = claveDia(new Date());
      const fechaCompra = f.fecha.value === hoy ? new Date() : desdeClave(f.fecha.value);
      if (f.fecha.value !== hoy) fechaCompra.setHours(9, 0, 0);
      try {
        const c = registrarCompra({ proveedorId: Number(f.proveedorId.value), factura: f.factura.value.trim(), fecha: fechaCompra.toISOString(), lineas: listas, usuario: ctx.usuario });
        aviso(`Compra ${c.numero} registrada: ${money(c.total)}.`);
        m.cerrar();
        pintar();
      } catch (er) { errLineas.textContent = er.message; }
    });
  }

  pintar();
}
