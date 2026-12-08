// Pedido sugerido al proveedor: cuánto reponer de cada producto según lo que se vende.
// Regla: venta diaria promedio de los últimos 30 días; se pide lo necesario para cubrir 21 días más el mínimo.
import * as S from '../store.js';
import { h, money, num, encabezado, tarjeta, boton, round2 } from '../ui.js';
import { ventasEmitidas } from '../domain.js';

const DIAS_HISTORIA = 30;
// Plural simple de la unidad de medida (unidad → unidades, galón → galones, metro → metros).
const plural = (u, n) => (n === 1 ? u : u.endsWith('ón') ? `${u.slice(0, -2)}ones` : /[aeiou]$/.test(u) ? `${u}s` : `${u}es`);
const dias = (d) => (d === Infinity ? 'sin ventas' : d < 1 ? 'menos de 1 día' : `${Math.floor(d)} ${Math.floor(d) === 1 ? 'día' : 'días'}`);
const DIAS_COBERTURA = 21;
const DIAS_URGENCIA = 10;

/** Proveedor habitual: el de la compra más reciente que incluyó el producto;
 *  si nunca se compró, el que más ha vendido productos de su misma categoría. */
function proveedorDe(p, compras, productos) {
  const orden = [...compras].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  const directo = orden.find((x) => x.lineas.some((l) => l.productoId === p.id));
  if (directo) return directo.proveedorId;
  const cuenta = new Map();
  for (const c of compras) for (const l of c.lineas) {
    if (productos.find((x) => x.id === l.productoId)?.categoriaId === p.categoriaId) cuenta.set(c.proveedorId, (cuenta.get(c.proveedorId) || 0) + 1);
  }
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export function calcularPedido() {
  const desde = Date.now() - DIAS_HISTORIA * 864e5;
  const vendido = new Map();
  for (const v of ventasEmitidas()) {
    if (new Date(v.fecha).getTime() < desde) continue;
    for (const l of v.lineas) vendido.set(l.productoId, (vendido.get(l.productoId) || 0) + l.cant);
  }
  const compras = S.get('compras');
  const filas = [];
  const productos = S.get('productos');
  for (const p of productos.filter((x) => x.activo)) {
    const diario = (vendido.get(p.id) || 0) / DIAS_HISTORIA;
    const cobertura = diario > 0 ? p.stock / diario : Infinity;
    const objetivo = Math.ceil(diario * DIAS_COBERTURA + p.minimo);
    const pedir = Math.max(0, objetivo - p.stock);
    // Solo lo urgente: 10 días de stock o menos, o ya bajo el mínimo.
    if (pedir <= 0 || (cobertura > DIAS_URGENCIA && p.stock > p.minimo)) continue;
    filas.push({ p, diario, cobertura, pedir, costo: round2(pedir * p.costo), proveedorId: proveedorDe(p, compras, productos) });
  }
  return filas.sort((a, b) => a.cobertura - b.cobertura);
}

function mensaje(prov, filas) {
  const cfg = S.get('config');
  const items = filas.map((f) => `• ${num(f.pedir)} ${plural(f.p.unidad, f.pedir)} — ${f.p.nombre} (${f.p.sku})`).join('\n');
  return `Hola ${prov?.contacto || ''}, le escribe ${cfg.negocio}. Quisiéramos hacer el siguiente pedido:\n\n${items}\n\n¿Nos confirma disponibilidad, precio y fecha de entrega? Gracias.`;
}

export default function pedido(main, ctx) {
  const filas = calcularPedido();
  const proveedores = S.get('proveedores');
  main.append(encabezado('Pedido sugerido', `Calculado con las ventas de los últimos ${DIAS_HISTORIA} días para cubrir ${DIAS_COBERTURA} días más el stock mínimo.`, [
    boton('Ir a compras', () => ctx.navegar('compras'), { variante: 'ghost' })]));

  if (!filas.length) {
    main.append(tarjeta('Todo en orden', h('p', {}, 'Ningún producto necesita reposición por ahora. Vuelve a revisar después de unas ventas.')));
    return;
  }
  const total = round2(filas.reduce((s, f) => s + f.costo, 0));
  main.append(h('p', { class: 'pedido-resumen' }, `${filas.length} productos para reponer · inversión estimada ${money(total)} a costo actual.`));

  const grupos = new Map();
  for (const f of filas) { const k = f.proveedorId ?? 0; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(f); }
  const lista = h('div', { class: 'pedido-grupos' });
  for (const [provId, items] of grupos) {
    const prov = proveedores.find((x) => x.id === provId);
    const subtotal = round2(items.reduce((s, f) => s + f.costo, 0));
    lista.append(h('section', { class: 'card pedido-prov', 'aria-label': prov?.nombre || 'Sin proveedor' },
      h('div', { class: 'pedido-prov-cab' },
        h('div', {}, h('h2', { class: 'card-title' }, prov?.nombre || 'Sin proveedor habitual'), prov ? h('p', { class: 'muted small' }, `Contacto: ${prov.contacto}`) : null),
        h('p', { class: 'pedido-sub' }, money(subtotal))),
      h('ul', { class: 'pedido-lineas' }, items.map((f) => h('li', {},
        h('div', {}, h('strong', {}, f.p.nombre), h('span', { class: 'muted small' }, ` ${f.p.sku}`)),
        h('div', { class: 'pedido-datos' },
          h('span', { class: f.p.stock <= f.p.minimo ? 'pill pill-warn' : 'pill' }, `Quedan ${num(f.p.stock)} · alcanza para ${dias(f.cobertura)}`),
          h('span', {}, `Vende ${num(round2(f.diario))}/día`),
          h('strong', { class: 'pedido-pedir' }, `Pedir ${num(f.pedir)} ${plural(f.p.unidad, f.pedir)}`))))),
      h('div', { class: 'pedido-acciones' },
        h('a', { class: 'btn btn-wa', href: `https://wa.me/?text=${encodeURIComponent(mensaje(prov, items))}`, target: '_blank', rel: 'noopener' }, 'Enviar pedido por WhatsApp'))));
  }
  main.append(lista);
}
