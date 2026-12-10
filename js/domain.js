// Reglas de negocio. Los cálculos de vista previa viven aquí; las acciones las valida y registra el servidor.
import * as S from './store.js';
import { api } from './api.js';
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

// ---------- Acciones: las valida y registra el servidor ----------
// Cada función llama a la API, aplica a la copia local las filas que cambiaron y devuelve el resultado.
const enviar = async (metodo, url, cuerpo) => S.aplicar(await api(metodo, url, cuerpo));

export async function registrarVenta({ lineas, descGlobalPct, metodo, pagos, recibido, clienteId = null }) {
  if (!lineas.length) throw new Error('El carrito está vacío.');
  const r = await enviar('POST', '/ventas', {
    lineas: lineas.map((l) => ({ productoId: l.productoId, cant: l.cant, descPct: l.descPct || 0 })),
    descGlobalPct: descGlobalPct || 0, metodo,
    tarjeta: metodo === 'mixto' ? pagos.tarjeta || 0 : 0,
    transferencia: metodo === 'mixto' ? pagos.transferencia || 0 : 0,
    recibido: Number.isFinite(recibido) ? recibido : 0, clienteId
  });
  return S.get('ventas').find((v) => v.id === r.ventaId) || r.cambios.ventas?.[0];
}

export async function anularVenta(ventaId, motivo) {
  await enviar('POST', `/ventas/${ventaId}/anular`, { motivo });
  return S.get('ventas').find((v) => v.id === ventaId);
}

// ---------- Compras (costo promedio ponderado, calculado en el servidor) ----------
export function costoPromedio(stockActual, costoActual, cant, costoNuevo) {
  const base = Math.max(stockActual, 0);
  if (base + cant <= 0) return costoNuevo;
  return Math.round(((base * costoActual + cant * costoNuevo) / (base + cant)) * 10000) / 10000;
}

export async function registrarCompra({ proveedorId, factura, fecha, lineas }) {
  const r = await enviar('POST', '/compras', { proveedorId, factura, fecha, lineas: lineas.map((l) => ({ productoId: l.productoId, cant: l.cant, costo: l.costo })) });
  return r.cambios.compras[0];
}

// ---------- Ajustes ----------
export async function ajustarInventario({ productoId, cantidad, motivo }) {
  await enviar('POST', `/productos/${productoId}/ajuste`, { cantidad, motivo });
  return S.get('productos').find((p) => p.id === productoId);
}

// ---------- Catálogo, clientes y configuración ----------
export const guardarProducto = (datos, id) => enviar(id ? 'PUT' : 'POST', id ? `/productos/${id}` : '/productos', datos);
export const guardarEn = (coleccion, datos, id) => enviar(id ? 'PUT' : 'POST', id ? `/${coleccion}/${id}` : `/${coleccion}`, datos);
export const borrarDe = (coleccion, id) => enviar('DELETE', `/${coleccion}/${id}`);
export const guardarConfig = (datos) => enviar('PUT', '/config', datos);
export async function numeroProforma() { return (await api('POST', '/proformas')).numero; }

// ---------- Turnos de caja ----------
export function turnoAbierto(usuarioId) {
  return S.get('turnos').find((t) => t.usuarioId === usuarioId && t.estado === 'abierto') || null;
}

export async function abrirTurno(usuario, fondo) {
  const existente = turnoAbierto(usuario.id);
  if (existente) return existente;
  const r = await enviar('POST', '/turnos', { fondo: round2(fondo) });
  return S.get('turnos').find((t) => t.id === r.turnoId);
}

// Vista previa del cierre; al cerrar, el servidor vuelve a calcularlo con sus propios datos.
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

export async function cerrarTurno(turnoId, contado, observacion) {
  await enviar('POST', `/turnos/${turnoId}/cerrar`, { contado: round2(contado), observacion: observacion || '' });
  return S.get('turnos').find((t) => t.id === turnoId);
}

// ---------- Consultas comunes ----------
export const ventasEmitidas = () => S.get('ventas').filter((v) => v.estado === 'emitida');
export const productosStockBajo = () => S.get('productos').filter((p) => p.activo && p.stock <= p.minimo);
export const nombreUsuario = (id) => S.get('usuarios').find((u) => u.id === id)?.nombre || '—';
export const nombreCategoria = (id) => S.get('categorias').find((c) => c.id === id)?.nombre || '—';
export const nombreProveedor = (id) => S.get('proveedores').find((p) => p.id === id)?.nombre || '—';
export const nombreCliente = (id) => (id ? S.get('clientes').find((c) => c.id === id)?.nombre || '—' : 'Consumidor final');
export const clientePorId = (id) => (id ? S.get('clientes').find((c) => c.id === id) || null : null);
