import * as S from '../store.js';
import { h, limpiar, money, num, tabla, encabezado, boton, badge, campo, modal, aviso, marcarError, limpiarErrores, parseNumero, decimalesUnidad } from '../ui.js';
import { nombreCategoria, etiquetaIva, ajustarInventario, stockInicial, ivaPct } from '../domain.js';

const UNIDADES = ['unidad', 'metro', 'libra', 'kg', 'galón', 'caja', 'bolsa'];

export function normalizar(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export default function productos(main, ctx) {
  const estado = { q: '', cat: '', activo: 'activos', bajo: false };
  const lista = h('div');

  const buscar = h('input', { type: 'search', id: 'p-buscar', placeholder: 'Nombre, SKU o código de barras', autocomplete: 'off' });
  buscar.addEventListener('input', () => { estado.q = buscar.value; pintar(); });
  const selCat = h('select', { id: 'p-cat' }, h('option', { value: '' }, 'Todas'), S.get('categorias').map((c) => h('option', { value: c.id }, c.nombre)));
  selCat.addEventListener('change', () => { estado.cat = selCat.value; pintar(); });
  const selActivo = h('select', { id: 'p-activo' }, [['activos', 'Activos'], ['inactivos', 'Inactivos'], ['todos', 'Todos']].map(([v, t]) => h('option', { value: v }, t)));
  selActivo.addEventListener('change', () => { estado.activo = selActivo.value; pintar(); });
  const chkBajo = h('input', { type: 'checkbox', id: 'p-bajo' });
  chkBajo.addEventListener('change', () => { estado.bajo = chkBajo.checked; pintar(); });

  main.append(
    encabezado('Productos', 'Catálogo, precios y stock. El stock solo cambia con compras, ventas o ajustes (queda en el kardex).',
      [boton('+ Nuevo producto', () => formulario(null))]),
    h('div', { class: 'toolbar' },
      h('div', { class: 'field grow' }, h('label', { for: 'p-buscar' }, 'Buscar'), buscar),
      h('div', { class: 'field' }, h('label', { for: 'p-cat' }, 'Categoría'), selCat),
      h('div', { class: 'field' }, h('label', { for: 'p-activo' }, 'Estado'), selActivo),
      h('label', { class: 'check', for: 'p-bajo' }, chkBajo, 'Solo stock bajo')),
    lista);

  function filtrados() {
    const q = normalizar(estado.q.trim());
    return S.get('productos').filter((p) => {
      if (estado.activo === 'activos' && !p.activo) return false;
      if (estado.activo === 'inactivos' && p.activo) return false;
      if (estado.cat && String(p.categoriaId) !== estado.cat) return false;
      if (estado.bajo && p.stock > p.minimo) return false;
      if (q && !normalizar(`${p.nombre} ${p.sku} ${p.codigo}`).includes(q)) return false;
      return true;
    });
  }

  function pintar() {
    const filas = filtrados();
    limpiar(lista);
    lista.append(h('p', { class: 'muted small' }, `${filas.length} producto(s)`));
    lista.append(tabla([
      { label: 'SKU', render: (p) => h('code', {}, p.sku) },
      { label: 'Producto', render: (p) => h('div', {}, h('strong', {}, p.nombre), h('div', { class: 'muted small' }, p.codigo || 'sin código')) },
      { label: 'Categoría', render: (p) => nombreCategoria(p.categoriaId) },
      { label: 'Unidad', key: 'unidad' },
      { label: 'Costo', class: 'num', render: (p) => money(p.costo) },
      { label: 'Precio', class: 'num', render: (p) => money(p.precio) },
      { label: 'IVA', render: (p) => etiquetaIva(p.grava) },
      { label: 'Stock', class: 'num', render: (p) => h('span', {}, num(p.stock), ' ', p.stock <= p.minimo ? badge('bajo', p.stock === 0 ? 'danger' : 'warn') : null) },
      { label: 'Mín.', class: 'num', render: (p) => num(p.minimo) },
      { label: 'Estado', render: (p) => (p.activo ? badge('Activo', 'ok') : badge('Inactivo')) },
      {
        label: 'Acciones', render: (p) => h('div', { class: 'actions' },
          boton('Editar', () => formulario(p), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Editar ${p.nombre}` }),
          boton('Ajustar', () => dialogoAjuste(p, ctx, pintar), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Ajustar stock de ${p.nombre}` }),
          boton('Kardex', () => ctx.navegar(`kardex?p=${p.id}`), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Ver kardex de ${p.nombre}` }))
      }
    ], filas, { vacio: 'No hay productos con esos filtros', caption: 'Listado de productos' }));
  }

  function formulario(prod) {
    const cfg = S.get('config');
    const esNuevo = !prod;
    const p = prod || { sku: '', codigo: '', nombre: '', categoriaId: S.get('categorias')[0]?.id, unidad: 'unidad', costo: '', precio: '', stock: 0, minimo: cfg.stockMinimo, grava: true, activo: true };
    const form = h('form', { class: 'form-grid', novalidate: true },
      campo({ label: 'SKU', name: 'sku', value: p.sku, required: true, attrs: { maxlength: 20 } }),
      campo({ label: 'Código de barras', name: 'codigo', value: p.codigo, ayuda: 'Opcional. 8 a 14 dígitos.', attrs: { inputmode: 'numeric', maxlength: 14 } }),
      h('div', { class: 'span-2' }, campo({ label: 'Nombre', name: 'nombre', value: p.nombre, required: true, attrs: { maxlength: 80 } })),
      campo({ label: 'Categoría', name: 'categoriaId', value: p.categoriaId, required: true, opciones: S.get('categorias').map((c) => ({ value: c.id, label: c.nombre })) }),
      campo({ label: 'Unidad', name: 'unidad', value: p.unidad, opciones: UNIDADES.map((u) => ({ value: u, label: u })) }),
      campo({ label: 'Costo (USD)', name: 'costo', value: p.costo, required: true, attrs: { inputmode: 'decimal' }, ayuda: esNuevo ? '' : 'Se recalcula con cada compra (promedio ponderado).' }),
      campo({ label: 'Precio de venta sin IVA (USD)', name: 'precio', value: p.precio, required: true, attrs: { inputmode: 'decimal' } }),
      esNuevo ? campo({ label: 'Stock inicial', name: 'stock', value: 0, attrs: { inputmode: 'decimal' } })
        : h('div', { class: 'field' }, h('span', { class: 'field-help' }, 'Stock actual'), h('strong', {}, `${num(p.stock)} ${p.unidad}`), h('span', { class: 'field-help' }, 'Para cambiarlo usa "Ajustar".')),
      campo({ label: 'Stock mínimo', name: 'minimo', value: p.minimo, required: true, attrs: { inputmode: 'decimal' } }),
      campo({ label: 'Tarifa IVA', name: 'grava', value: p.grava ? '1' : '0', opciones: [{ value: '1', label: `${ivaPct()} % (grava IVA)` }, { value: '0', label: '0 % (no grava)' }] }),
      campo({ label: 'Estado', name: 'activo', value: p.activo ? '1' : '0', opciones: [{ value: '1', label: 'Activo' }, { value: '0', label: 'Inactivo (no aparece en el POS)' }] }),
      h('p', { class: 'span-2 muted small', id: 'margen-preview' }));

    const preview = () => {
      const c = parseNumero(form.elements.costo.value, { dec: 4 });
      const pr = parseNumero(form.elements.precio.value);
      const el = form.querySelector('#margen-preview');
      el.textContent = Number.isFinite(c) && Number.isFinite(pr) && pr > 0 ? `Margen sobre precio: ${((pr - c) / pr * 100).toFixed(1)} %` : '';
    };
    form.addEventListener('input', preview);
    preview();

    const m = modal({
      titulo: esNuevo ? 'Nuevo producto' : `Editar ${p.nombre}`, cuerpo: form, ancho: 'ancho',
      acciones: [boton('Cancelar', () => m.cerrar(), { variante: 'ghost' }), boton('Guardar', () => form.requestSubmit())]
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      limpiarErrores(form);
      const f = form.elements;
      const todos = S.get('productos');
      const datos = {
        sku: f.sku.value.trim().toUpperCase(),
        codigo: f.codigo.value.trim(),
        nombre: f.nombre.value.trim(),
        categoriaId: Number(f.categoriaId.value),
        unidad: f.unidad.value,
        costo: parseNumero(f.costo.value, { dec: 4 }),
        precio: parseNumero(f.precio.value),
        minimo: parseNumero(f.minimo.value, { dec: decimalesUnidad(f.unidad.value) }),
        grava: f.grava.value === '1',
        activo: f.activo.value === '1'
      };
      let ok = true;
      const err = (n, msg) => { marcarError(form, n, msg); ok = false; };
      if (!/^[A-Z0-9-]{3,20}$/.test(datos.sku)) err('sku', 'Usa 3 a 20 caracteres: letras, números o guiones.');
      else if (todos.some((x) => x.sku === datos.sku && x.id !== prod?.id)) err('sku', 'Ese SKU ya existe.');
      if (datos.codigo && !/^\d{8,14}$/.test(datos.codigo)) err('codigo', 'Debe tener entre 8 y 14 dígitos.');
      else if (datos.codigo && todos.some((x) => x.codigo === datos.codigo && x.id !== prod?.id)) err('codigo', 'Ese código ya está asignado.');
      if (datos.nombre.length < 3) err('nombre', 'Escribe un nombre (mínimo 3 caracteres).');
      if (!Number.isFinite(datos.costo)) err('costo', 'Número ≥ 0 con máximo 4 decimales.');
      if (!Number.isFinite(datos.precio)) err('precio', 'Número ≥ 0 con máximo 2 decimales.');
      else if (datos.precio === 0) err('precio', 'El precio debe ser mayor a 0.');
      if (!Number.isFinite(datos.minimo)) err('minimo', decimalesUnidad(datos.unidad) ? 'Número ≥ 0 (hasta 2 decimales).' : 'Número entero ≥ 0.');
      let stockIni = 0;
      if (esNuevo) {
        stockIni = parseNumero(f.stock.value || '0', { dec: decimalesUnidad(datos.unidad) });
        if (!Number.isFinite(stockIni)) err('stock', 'Cantidad inválida para la unidad elegida.');
      }
      if (!ok) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }

      if (esNuevo) {
        const nuevo = { id: S.nextId('producto'), ...datos, stock: stockIni };
        todos.push(nuevo);
        S.set('productos', todos);
        stockInicial(nuevo, ctx.usuario);
        aviso(`Producto ${nuevo.nombre} creado.`);
      } else {
        Object.assign(prod, datos);
        S.set('productos', todos);
        aviso('Cambios guardados.');
      }
      m.cerrar();
      pintar();
    });
  }

  pintar();
}

export function dialogoAjuste(prod, ctx, despues) {
  const dec = decimalesUnidad(prod.unidad);
  const form = h('form', { class: 'form-grid', novalidate: true },
    h('p', { class: 'span-2' }, `Stock actual de `, h('strong', {}, prod.nombre), `: ${num(prod.stock)} ${prod.unidad}`),
    campo({ label: 'Tipo de ajuste', name: 'tipo', opciones: [{ value: 'salida', label: 'Salida (merma, daño, pérdida)' }, { value: 'entrada', label: 'Entrada (sobrante, devolución)' }] }),
    campo({ label: 'Cantidad', name: 'cantidad', required: true, attrs: { inputmode: 'decimal' } }),
    h('div', { class: 'span-2' }, campo({ label: 'Motivo (obligatorio)', name: 'motivo', type: 'textarea', required: true, attrs: { maxlength: 200, placeholder: 'Ej.: Producto dañado en bodega' } })));
  const m = modal({
    titulo: 'Ajuste de inventario', cuerpo: form,
    acciones: [boton('Cancelar', () => m.cerrar(), { variante: 'ghost' }), boton('Registrar ajuste', () => form.requestSubmit())]
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    limpiarErrores(form);
    const cant = parseNumero(form.elements.cantidad.value, { dec, min: 0 });
    const motivo = form.elements.motivo.value.trim();
    let ok = true;
    if (!Number.isFinite(cant) || cant === 0) { marcarError(form, 'cantidad', dec ? 'Cantidad > 0 (hasta 2 decimales).' : 'Cantidad entera > 0.'); ok = false; }
    if (motivo.length < 5) { marcarError(form, 'motivo', 'El motivo es obligatorio (mínimo 5 caracteres).'); ok = false; }
    if (!ok) return;
    try {
      ajustarInventario({ productoId: prod.id, cantidad: form.elements.tipo.value === 'salida' ? -cant : cant, motivo, usuario: ctx.usuario });
      aviso('Ajuste registrado en el kardex.');
      m.cerrar();
      despues?.();
    } catch (er) {
      marcarError(form, 'cantidad', er.message);
    }
  });
}
