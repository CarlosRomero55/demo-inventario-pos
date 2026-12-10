import * as S from '../store.js';
import { api } from '../api.js';
import { guardarConfig } from '../domain.js';
import { h, encabezado, boton, campo, tarjeta, aviso, confirmar, parseNumero, marcarError, limpiarErrores } from '../ui.js';

export default function configuracion(main, ctx) {
  const c = S.get('config');
  const form = h('form', { class: 'form-grid', novalidate: true },
    h('div', { class: 'span-2' }, campo({ label: 'Nombre del negocio', name: 'negocio', value: c.negocio, required: true, attrs: { maxlength: 60 } })),
    campo({ label: 'RUC', name: 'ruc', value: c.ruc, required: true, attrs: { inputmode: 'numeric', maxlength: 13 } }),
    campo({ label: 'Teléfono', name: 'telefono', value: c.telefono, attrs: { maxlength: 20 } }),
    h('div', { class: 'span-2' }, campo({ label: 'Dirección', name: 'direccion', value: c.direccion, attrs: { maxlength: 100 } })),
    h('div', { class: 'span-2' }, campo({ label: 'Mensaje al pie del ticket', name: 'mensajeTicket', value: c.mensajeTicket, attrs: { maxlength: 80 } })),
    campo({ label: 'Tarifa de IVA (%)', name: 'iva', value: c.iva, required: true, ayuda: 'Se aplica a los productos que gravan IVA. Ecuador: 15 %.', attrs: { inputmode: 'decimal' } }),
    campo({ label: 'Stock mínimo por defecto', name: 'stockMinimo', value: c.stockMinimo, required: true, ayuda: 'Valor sugerido al crear productos.', attrs: { inputmode: 'numeric' } }),
    campo({ label: 'Descuento máximo para cajero (%)', name: 'descMaxCajero', value: c.descMaxCajero, required: true, attrs: { inputmode: 'decimal' } }),
    campo({ label: 'Fondo de caja sugerido (USD)', name: 'fondoCaja', value: c.fondoCaja, required: true, attrs: { inputmode: 'decimal' } }),
    h('div', { class: 'span-2' }, boton('Guardar configuración', null, { type: 'submit' })));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    limpiarErrores(form);
    const f = form.elements;
    const n = {
      negocio: f.negocio.value.trim(), ruc: f.ruc.value.trim(), telefono: f.telefono.value.trim(),
      direccion: f.direccion.value.trim(), mensajeTicket: f.mensajeTicket.value.trim(),
      iva: parseNumero(f.iva.value, { max: 50 }), stockMinimo: parseNumero(f.stockMinimo.value, { dec: 0 }),
      descMaxCajero: parseNumero(f.descMaxCajero.value, { max: 100 }), fondoCaja: parseNumero(f.fondoCaja.value)
    };
    let ok = true;
    const err = (k, m) => { marcarError(form, k, m); ok = false; };
    if (n.negocio.length < 3) err('negocio', 'Mínimo 3 caracteres.');
    if (!/^\d{13}$/.test(n.ruc)) err('ruc', 'El RUC tiene 13 dígitos.');
    if (!Number.isFinite(n.iva)) err('iva', 'Porcentaje entre 0 y 50.');
    if (!Number.isFinite(n.stockMinimo)) err('stockMinimo', 'Número entero ≥ 0.');
    if (!Number.isFinite(n.descMaxCajero)) err('descMaxCajero', 'Porcentaje entre 0 y 100.');
    if (!Number.isFinite(n.fondoCaja)) err('fondoCaja', 'Monto ≥ 0 con 2 decimales.');
    if (!ok) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }
    try { await guardarConfig(n); } catch (er) { aviso(er.message, 'error'); return; }
    aviso('Configuración guardada.');
    ctx.refrescar();
  });

  const reset = tarjeta('Restablecer demo',
    h('p', {}, 'Borra tu tienda de prueba (ventas, compras, ajustes, clientes, turnos y configuración) y crea una nueva con los datos ficticios iniciales. Cierra la sesión.'),
    boton('Restablecer demo', async () => {
      const r = await confirmar({ titulo: 'Restablecer demo', mensaje: '¿Seguro? Se perderán todos los cambios de tu tienda de prueba.', textoOk: 'Sí, restablecer' });
      if (!r) return;
      try { await api('POST', '/demo/restablecer'); } catch (er) { aviso(er.message, 'error'); return; }
      aviso('Demo restablecida con datos iniciales.');
      setTimeout(() => location.assign(location.pathname), 600);
    }, { variante: 'danger' }));

  const info = tarjeta('Sobre esta demo',
    h('ul', {},
      h('li', {}, 'Tu tienda de prueba vive en un servidor (PostgreSQL), aislada de las de otros visitantes, y se borra sola a las 24 horas.'),
      h('li', {}, 'Cada permiso (descuentos, anulaciones, compras, configuración) lo valida el servidor, no solo la pantalla.'),
      h('li', {}, 'Todos los datos, incluidos los clientes, son ficticios.'),
      h('li', {}, 'El ticket es un comprobante de demostración sin validez tributaria.')));

  main.append(encabezado('Configuración', 'Datos del negocio y parámetros de venta.'),
    h('div', { class: 'grid grid-3' }, tarjeta('Datos del negocio y parámetros', form), h('div', { class: 'grid' }, reset, info)));
}
