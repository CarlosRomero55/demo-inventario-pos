// Clientes: los necesita la factura (RUC, cédula o pasaporte) y, más adelante, el fiado.
// La identificación se guarda cifrada en el servidor; aquí solo se muestra a quien tiene sesión.
import * as S from '../store.js';
import { h, limpiar, tabla, encabezado, boton, campo, modal, aviso, confirmar, marcarError, limpiarErrores, money } from '../ui.js';
import { guardarEn, borrarDe } from '../domain.js';
import { normalizar } from './productos.js';

const TIPOS = [
  { value: 'cedula', label: 'Cédula' },
  { value: 'ruc', label: 'RUC' },
  { value: 'pasaporte', label: 'Pasaporte' }
];
const NOMBRE_TIPO = Object.fromEntries(TIPOS.map((t) => [t.value, t.label]));

export const etiquetaIdentificacion = (c) => `${NOMBRE_TIPO[c.tipoId] || 'Id.'} ${c.identificacion}`;

function validarId(tipo, v) {
  if (tipo === 'cedula' && !/^\d{10}$/.test(v)) return 'La cédula tiene 10 dígitos.';
  if (tipo === 'ruc' && !/^\d{13}$/.test(v)) return 'El RUC tiene 13 dígitos.';
  if (tipo === 'pasaporte' && !/^[A-Z0-9]{5,20}$/.test(v)) return 'De 5 a 20 letras o números.';
  return '';
}

const buscarEn = (lista, q) => {
  const n = normalizar(q.trim());
  if (!n) return lista;
  return lista.filter((c) => normalizar(`${c.nombre} ${c.identificacion} ${c.telefono} ${c.email}`).includes(n));
};

/** Formulario para crear o editar un cliente. `despues(cliente)` recibe el cliente guardado. */
export function formularioCliente(cliente, despues) {
  const form = h('form', { class: 'form-grid', novalidate: true },
    campo({ label: 'Tipo de identificación', name: 'tipoId', value: cliente?.tipoId || 'cedula', opciones: TIPOS }),
    campo({ label: 'Número', name: 'identificacion', value: cliente?.identificacion || '', required: true, attrs: { maxlength: 20, autocomplete: 'off', inputmode: 'text' } }),
    h('div', { class: 'span-2' }, campo({ label: 'Nombre o razón social', name: 'nombre', value: cliente?.nombre || '', required: true, attrs: { maxlength: 120, autocomplete: 'off' } })),
    campo({ label: 'Teléfono', name: 'telefono', value: cliente?.telefono || '', attrs: { maxlength: 20, inputmode: 'tel' } }),
    campo({ label: 'Correo', name: 'email', type: 'email', value: cliente?.email || '', ayuda: 'Para enviarle la factura.', attrs: { maxlength: 120 } }),
    h('div', { class: 'span-2' }, campo({ label: 'Dirección', name: 'direccion', value: cliente?.direccion || '', attrs: { maxlength: 200 } })));
  const m = modal({
    titulo: cliente ? `Editar ${cliente.nombre}` : 'Nuevo cliente', cuerpo: form, ancho: 'ancho',
    acciones: [boton('Cancelar', () => m.cerrar(), { variante: 'ghost' }), boton('Guardar cliente', () => form.requestSubmit())]
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    limpiarErrores(form);
    const f = form.elements;
    const datos = {
      tipoId: f.tipoId.value, identificacion: f.identificacion.value.trim().toUpperCase(), nombre: f.nombre.value.trim(),
      telefono: f.telefono.value.trim(), email: f.email.value.trim(), direccion: f.direccion.value.trim()
    };
    let ok = true;
    const err = (n, msg) => { marcarError(form, n, msg); ok = false; };
    const msgId = validarId(datos.tipoId, datos.identificacion);
    if (msgId) err('identificacion', msgId);
    if (datos.nombre.length < 3) err('nombre', 'Mínimo 3 caracteres.');
    if (datos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email)) err('email', 'Correo no válido.');
    if (!ok) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }
    try {
      const r = await guardarEn('clientes', datos, cliente?.id);
      aviso(cliente ? 'Cliente actualizado.' : `Cliente ${datos.nombre} registrado.`);
      m.cerrar();
      despues?.(r.cambios.clientes[0]);
    } catch (er) {
      marcarError(form, er.message.includes('identificación') ? 'identificacion' : 'nombre', er.message);
    }
  });
  return m;
}

/** Selector para la caja: buscar, elegir o registrar al cliente de la venta. */
export function elegirCliente(alElegir) {
  const inQ = h('input', { type: 'search', placeholder: 'Nombre, cédula, RUC o teléfono', 'aria-label': 'Buscar cliente', autocomplete: 'off' });
  const lista = h('ul', { class: 'cliente-lista', 'aria-label': 'Clientes' });
  const pintar = () => {
    limpiar(lista);
    const filas = buscarEn(S.get('clientes'), inQ.value).slice(0, 8);
    if (!filas.length) lista.append(h('li', { class: 'muted' }, 'Sin coincidencias. Regístralo con el botón de abajo.'));
    for (const c of filas) {
      lista.append(h('li', {}, h('button', { type: 'button', class: 'cliente-item', onclick: () => { m.cerrar(); alElegir(c.id); } },
        h('strong', {}, c.nombre), h('span', { class: 'muted small' }, etiquetaIdentificacion(c)))));
    }
  };
  inQ.addEventListener('input', pintar);
  const m = modal({
    titulo: 'Cliente de la venta',
    cuerpo: h('div', {}, h('div', { class: 'field' }, inQ), lista),
    acciones: [
      boton('Consumidor final', () => { m.cerrar(); alElegir(null); }, { variante: 'ghost' }),
      boton('+ Registrar cliente', () => { m.cerrar(); formularioCliente(null, (c) => alElegir(c.id)); })
    ]
  });
  pintar();
  inQ.focus();
}

export default function clientes(main, ctx) {
  const inQ = h('input', { type: 'search', id: 'cli-q', placeholder: 'Nombre, identificación, teléfono o correo' });
  const lista = h('div');
  main.append(
    encabezado('Clientes', 'Para facturar con nombre e identificación. Todos los clientes de la demo son ficticios.', [
      boton('+ Nuevo cliente', () => formularioCliente(null, pintar))]),
    h('div', { class: 'toolbar' }, h('div', { class: 'field grow' }, h('label', { for: 'cli-q' }, 'Buscar'), inQ)),
    lista);
  inQ.addEventListener('input', () => pintar());

  function pintar() {
    const ventas = S.get('ventas').filter((v) => v.estado === 'emitida' && v.clienteId);
    const compras = (c) => ventas.filter((v) => v.clienteId === c.id);
    const filas = buscarEn(S.get('clientes'), inQ.value).slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    limpiar(lista);
    lista.append(tabla([
      { label: 'Nombre', render: (c) => c.nombre },
      { label: 'Identificación', render: (c) => etiquetaIdentificacion(c) },
      { label: 'Teléfono', render: (c) => c.telefono || '—' },
      { label: 'Correo', render: (c) => c.email || '—' },
      ...(ctx.esGerencia ? [
        { label: 'Compras', class: 'num', render: (c) => String(compras(c).length) },
        { label: 'Total comprado', class: 'num', render: (c) => money(compras(c).reduce((s, v) => s + v.total, 0)) }
      ] : []),
      {
        label: 'Acciones', render: (c) => h('div', { class: 'actions' },
          boton('Editar', () => formularioCliente(c, pintar), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Editar ${c.nombre}` }),
          ctx.esAdmin ? boton('Eliminar', () => eliminar(c), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Eliminar ${c.nombre}` }) : null)
      }
    ], filas, { caption: 'Clientes', vacio: 'No hay clientes que coincidan.' }));
  }

  async function eliminar(c) {
    const ok = await confirmar({ titulo: 'Eliminar cliente', mensaje: `¿Eliminar a "${c.nombre}"? Solo se puede si no tiene ventas a su nombre.`, textoOk: 'Eliminar' });
    if (!ok) return;
    try { await borrarDe('clientes', c.id); aviso('Cliente eliminado.'); pintar(); } catch (e) { aviso(e.message, 'error'); }
  }

  pintar();
}
