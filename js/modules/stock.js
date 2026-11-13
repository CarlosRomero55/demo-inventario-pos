import * as S from '../store.js';
import { h, limpiar, money, num, tabla, encabezado, badge } from '../ui.js';
import { nombreCategoria, precioConIva, etiquetaIva } from '../domain.js';
import { normalizar } from './productos.js';

// Consulta de solo lectura para el cajero.
export default function stock(main) {
  const lista = h('div');
  const buscar = h('input', { type: 'search', id: 's-buscar', placeholder: 'Nombre, SKU o código de barras', autocomplete: 'off' });
  buscar.addEventListener('input', pintar);
  main.append(
    encabezado('Consulta de stock', 'Disponibilidad y precio al público (con IVA). Solo lectura.'),
    h('div', { class: 'toolbar' }, h('div', { class: 'field grow' }, h('label', { for: 's-buscar' }, 'Buscar'), buscar)),
    lista);

  function pintar() {
    const q = normalizar(buscar.value.trim());
    const filas = S.get('productos').filter((p) => p.activo && (!q || normalizar(`${p.nombre} ${p.sku} ${p.codigo}`).includes(q)));
    limpiar(lista);
    lista.append(tabla([
      { label: 'SKU', render: (p) => h('code', {}, p.sku) },
      { label: 'Producto', render: (p) => p.nombre },
      { label: 'Categoría', render: (p) => nombreCategoria(p.categoriaId) },
      { label: 'Precio al público', class: 'num', render: (p) => money(precioConIva(p)) },
      { label: 'IVA', render: (p) => etiquetaIva(p.grava) },
      { label: 'Disponible', class: 'num', render: (p) => `${num(p.stock)} ${p.unidad}` },
      { label: 'Estado', render: (p) => (p.stock <= 0 ? badge('Agotado', 'danger') : p.stock <= p.minimo ? badge('Stock bajo', 'warn') : badge('Disponible', 'ok')) }
    ], filas, { vacio: 'Sin resultados', caption: 'Consulta de stock' }));
  }
  pintar();
  buscar.focus();
}
