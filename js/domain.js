// Reglas de negocio: ventas, compras, kardex, turnos. La UI solo llama a estas funciones.
import * as S from './store.js';
import { round2 } from './ui.js';

export const ivaPct = () => Number(S.get('config').iva) || 0;
export const precioConIva = (p) => round2(p.precio * (p.grava ? 1 + ivaPct() / 100 : 1));
export const etiquetaIva = (grava) => (grava ? `${ivaPct()} %` : '0 %');

export function calcularTotales(lineas, descGlobalPct = 0) {
  const tasa = ivaPct() / 100;
  let bruto = 0, descuento = 0, sub0 = 0, subIva = 0;
  for (const l of lineas) {
    const b = l.cant * l.precio;
    const dLinea = b * (l.descPct || 0) / 100;
    const dGlobal = (b - dLinea) * (descGlobalPct || 0) / 100;
    const neto = b - dLinea - dGlobal;
    bruto += b; descuento += dLinea + dGlobal;
    if (l.grava) subIva += neto; else sub0 += neto;
  }
  sub0 = round2(sub0); subIva = round2(subIva);
  const iva = round2(subIva * tasa);
  return { bruto: round2(bruto), descuento: round2(descuento), sub0, sub15: subIva, iva, total: round2(sub0 + subIva + iva) };
}

export const netoLinea = (l, descGlobalPct = 0) =>
  l.cant * l.precio * (1 - (l.descPct || 0) / 100) * (1 - (descGlobalPct || 0) / 100);

function registrarKardex(kardex, { productoId, tipo, ref, cant, saldo, costo, usuarioId, motivo = '', fecha }) {
  kardex.push({ id: S.nextId('kardex'), fecha: fecha || new Date().toISOString(), productoId, tipo, ref, cant, saldo, costo, usuarioId, motivo });
}

// ---------- Ventas ----------
export function registrarVenta({ lineas, descGlobalPct, metodo, pagos, recibido, usuario, turnoId }) {
  if (!lineas.length) throw new Error('El carrito está vacío.');
  const productos = S.get('productos');
  for (const l of lineas) {
    const p = productos.find((x) => x.id === l.productoId);
    if (!p || !p.activo) throw new Error(`Producto no disponible: ${l.nombre}`);
    if (!(l.cant > 0)) throw new Error(`Cantidad inválida en ${l.nombre}`);
    if (l.cant > p.stock) throw new Error(`Stock insuficiente de ${p.nombre} (disponible: ${p.stock}).`);
  }
  const limite = Number(S.get('config').descMaxCajero) || 0;
  if (usuario.rol !== 'admin') {
    if (descGlobalPct > limite || lineas.some((l) => (l.descPct || 0) > limite)) {
      throw new Error(`El descuento máximo para cajero es ${limite} %.`);
    }
  }
  const t = calcularTotales(lineas, descGlobalPct);
  const suma = round2((pagos.efectivo || 0) + (pagos.tarjeta || 0) + (pagos.transferencia || 0));
  if (Math.abs(suma - t.total) > 0.005) throw new Error('Los pagos no suman el total de la venta.');
  if ((pagos.efectivo || 0) > 0 && recibido + 0.005 < pagos.efectivo) throw new Error('El efectivo recibido es menor al monto a cobrar en efectivo.');

  const id = S.nextId('venta');
  const ahora = new Date().toISOString();
  const venta = {
    id, numero: 'V-' + String(id).padStart(6, '0'), fecha: ahora, usuarioId: usuario.id, turnoId,
    lineas: lineas.map((l) => {
      const p = productos.find((x) => x.id === l.productoId);
      return { productoId: p.id, sku: p.sku, nombre: p.nombre, cant: l.cant, precio: p.precio, costo: p.costo, grava: p.grava, descPct: l.descPct || 0 };
    }),
    descGlobalPct: descGlobalPct || 0, ...t, metodo, pagos: { efectivo: 0, tarjeta: 0, transferencia: 0, ...pagos },
    recibido: (pagos.efectivo || 0) > 0 ? round2(recibido) : 0,
    vuelto: (pagos.efectivo || 0) > 0 ? round2(recibido - pagos.efectivo) : 0,
    estado: 'emitida', anulacion: null
  };
  const kardex = S.get('kardex');
  for (const l of venta.lineas) {
    const p = productos.find((x) => x.id === l.productoId);
    p.stock = round2(p.stock - l.cant);
    registrarKardex(kardex, { productoId: p.id, tipo: 'salida', ref: `Venta ${venta.numero}`, cant: -l.cant, saldo: p.stock, costo: p.costo, usuarioId: usuario.id, fecha: ahora });
  }
  const ventas = S.get('ventas');
  ventas.push(venta);
  S.set('productos', productos); S.set('kardex', kardex); S.set('ventas', ventas);
  return venta;
}

export function anularVenta(ventaId, motivo, usuario) {
  if (usuario.rol !== 'admin') throw new Error('Solo un administrador puede anular ventas.');
  if (!motivo || motivo.trim().length < 5) throw new Error('El motivo es obligatorio.');
  const ventas = S.get('ventas');
  const v = ventas.find((x) => x.id === ventaId);
  if (!v || v.estado === 'anulada') throw new Error('La venta no existe o ya está anulada.');
  const ahora = new Date().toISOString();
  v.estado = 'anulada';
  v.anulacion = { motivo: motivo.trim(), usuarioId: usuario.id, fecha: ahora };
  const productos = S.get('productos');
  const kardex = S.get('kardex');
  for (const l of v.lineas) {
    const p = productos.find((x) => x.id === l.productoId);
    if (!p) continue;
    p.stock = round2(p.stock + l.cant);
    registrarKardex(kardex, { productoId: p.id, tipo: 'entrada', ref: `Anulación ${v.numero}`, cant: l.cant, saldo: p.stock, costo: p.costo, usuarioId: usuario.id, motivo: v.anulacion.motivo, fecha: ahora });
  }
  S.set('ventas', ventas); S.set('productos', productos); S.set('kardex', kardex);
  return v;
}

// ---------- Compras (costo promedio ponderado) ----------
export function costoPromedio(stockActual, costoActual, cant, costoNuevo) {
  const base = Math.max(stockActual, 0);
  if (base + cant <= 0) return costoNuevo;
  return Math.round(((base * costoActual + cant * costoNuevo) / (base + cant)) * 10000) / 10000;
}

export function registrarCompra({ proveedorId, factura, fecha, lineas, usuario }) {
  if (!proveedorId) throw new Error('Selecciona un proveedor.');
  if (!lineas.length) throw new Error('Agrega al menos un producto.');
  const productos = S.get('productos');
  const kardex = S.get('kardex');
  const id = S.nextId('compra');
  const compra = {
    id, numero: 'C-' + String(id).padStart(5, '0'), fecha, proveedorId, factura: factura || '',
    lineas: [], total: 0, usuarioId: usuario.id
  };
  for (const l of lineas) {
    const p = productos.find((x) => x.id === l.productoId);
    if (!p) throw new Error('Producto inválido en la compra.');
    const nuevoCosto = costoPromedio(p.stock, p.costo, l.cant, l.costo);
    p.stock = round2(p.stock + l.cant);
    p.costo = nuevoCosto;
    compra.lineas.push({ productoId: p.id, nombre: p.nombre, cant: l.cant, costo: l.costo });
    registrarKardex(kardex, { productoId: p.id, tipo: 'entrada', ref: `Compra ${compra.numero}`, cant: l.cant, saldo: p.stock, costo: l.costo, usuarioId: usuario.id, fecha });
  }
  compra.total = round2(compra.lineas.reduce((s, l) => s + l.cant * l.costo, 0));
  const compras = S.get('compras');
  compras.push(compra);
  S.set('compras', compras); S.set('productos', productos); S.set('kardex', kardex);
  return compra;
}

// ---------- Ajustes ----------
export function ajustarInventario({ productoId, cantidad, motivo, usuario }) {
  if (!motivo || motivo.trim().length < 5) throw new Error('El motivo del ajuste es obligatorio.');
  if (!cantidad) throw new Error('La cantidad del ajuste no puede ser cero.');
  const productos = S.get('productos');
  const p = productos.find((x) => x.id === productoId);
  if (!p) throw new Error('Producto no encontrado.');
  if (p.stock + cantidad < 0) throw new Error(`El ajuste dejaría el stock en negativo (actual: ${p.stock}).`);
  p.stock = round2(p.stock + cantidad);
  const kardex = S.get('kardex');
  registrarKardex(kardex, { productoId: p.id, tipo: 'ajuste', ref: 'Ajuste manual', cant: cantidad, saldo: p.stock, costo: p.costo, usuarioId: usuario.id, motivo: motivo.trim() });
  S.set('productos', productos); S.set('kardex', kardex);
  return p;
}

export function stockInicial(producto, usuario) {
  if (!(producto.stock > 0)) return;
  const kardex = S.get('kardex');
  registrarKardex(kardex, { productoId: producto.id, tipo: 'entrada', ref: 'Inventario inicial', cant: producto.stock, saldo: producto.stock, costo: producto.costo, usuarioId: usuario.id });
  S.set('kardex', kardex);
}

// ---------- Turnos de caja ----------
export function turnoAbierto(usuarioId) {
  return S.get('turnos').find((t) => t.usuarioId === usuarioId && t.estado === 'abierto') || null;
}

export function abrirTurno(usuario, fondo) {
  const existente = turnoAbierto(usuario.id);
  if (existente) return existente;
  const turnos = S.get('turnos');
  const t = { id: S.nextId('turno'), usuarioId: usuario.id, apertura: new Date().toISOString(), fondo: round2(fondo), estado: 'abierto', cierre: null };
  turnos.push(t);
  S.set('turnos', turnos);
  return t;
}

export function resumenTurno(turno) {
  const ventas = S.get('ventas').filter((v) => v.turnoId === turno.id);
  const emitidas = ventas.filter((v) => v.estado === 'emitida');
  const suma = (k) => round2(emitidas.reduce((s, v) => s + (v.pagos[k] || 0), 0));
  const r = {
    ventas: emitidas.length,
    anuladas: ventas.length - emitidas.length,
    efectivo: suma('efectivo'), tarjeta: suma('tarjeta'), transferencia: suma('transferencia'),
    total: round2(emitidas.reduce((s, v) => s + v.total, 0))
  };
  r.esperado = round2(turno.fondo + r.efectivo);
  return r;
}

export function cerrarTurno(turnoId, contado, observacion, usuario) {
  const turnos = S.get('turnos');
  const t = turnos.find((x) => x.id === turnoId);
  if (!t || t.estado !== 'abierto') throw new Error('El turno no está abierto.');
  if (t.usuarioId !== usuario.id && usuario.rol !== 'admin') throw new Error('No puedes cerrar el turno de otro usuario.');
  const r = resumenTurno(t);
  t.estado = 'cerrado';
  t.cierre = { fecha: new Date().toISOString(), ...r, contado: round2(contado), diferencia: round2(contado - r.esperado), observacion: observacion || '', cerradoPor: usuario.id };
  S.set('turnos', turnos);
  return t;
}

// ---------- Consultas comunes ----------
export const ventasEmitidas = () => S.get('ventas').filter((v) => v.estado === 'emitida');
export const productosStockBajo = () => S.get('productos').filter((p) => p.activo && p.stock <= p.minimo);
export const nombreUsuario = (id) => S.get('usuarios').find((u) => u.id === id)?.nombre || '—';
export const nombreCategoria = (id) => S.get('categorias').find((c) => c.id === id)?.nombre || '—';
export const nombreProveedor = (id) => S.get('proveedores').find((p) => p.id === id)?.nombre || '—';
