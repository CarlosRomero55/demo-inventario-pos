// Helpers de render seguros: solo createElement / textContent. Nunca innerHTML con datos.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = String(v);
    else if (k === 'value') el.value = String(v);
    else if (k === 'checked') el.checked = Boolean(v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style') throw new Error('Usa el.style (CSSOM); el atributo style está bloqueado por la CSP');
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  agregar(el, children);
  return el;
}

export function agregar(el, children) {
  for (const c of [children].flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function limpiar(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

// ---------- Números, dinero y fechas ----------
export const round2 = (x) => Math.round((Number(x) + Number.EPSILON) * 100) / 100;
const fmtMoneda = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (n) => fmtMoneda.format(round2(n || 0));
const fmtNum = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
export const num = (n) => fmtNum.format(n || 0);
export const pct = (n) => `${(n || 0).toFixed(1)} %`;

const fmtFecha = new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtFechaHora = new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const fecha = (iso) => fmtFecha.format(new Date(iso));
export const fechaHora = (iso) => fmtFechaHora.format(new Date(iso));

export function claveDia(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
export function inicioDia(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
export function finDia(d = new Date()) { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; }
export function desdeClave(clave, fin = false) {
  const [y, m, d] = clave.split('-').map(Number);
  return fin ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d);
}

// ---------- Validación ----------
// Devuelve número o NaN. Acepta coma o punto. Máximo `dec` decimales y >= min.
export function parseNumero(valor, { dec = 2, min = 0, max = Infinity } = {}) {
  const s = String(valor ?? '').trim().replace(',', '.');
  if (s === '') return NaN;
  const re = dec === 0 ? /^\d+$/ : new RegExp(`^\\d+(\\.\\d{1,${dec}})?$`);
  if (!re.test(s)) return NaN;
  const n = Number(s);
  if (!Number.isFinite(n) || n < min || n > max) return NaN;
  return n;
}

export const UNIDADES_FRACCION = new Set(['metro', 'libra', 'kg', 'galón']);
export const decimalesUnidad = (unidad) => (UNIDADES_FRACCION.has(unidad) ? 2 : 0);

// ---------- Formularios ----------
let contadorId = 0;
export const uid = (p = 'f') => `${p}-${++contadorId}`;

export function campo({ label, name, type = 'text', value = '', required = false, opciones = null, ayuda = '', attrs = {} }) {
  const id = uid(name);
  let control;
  if (opciones) {
    control = h('select', { id, name, required, ...attrs },
      opciones.map((o) => h('option', { value: o.value, selected: String(o.value) === String(value) }, o.label)));
  } else if (type === 'textarea') {
    control = h('textarea', { id, name, required, rows: 2, ...attrs });
    control.value = value ?? '';
  } else {
    control = h('input', { id, name, type, required, value: value ?? '', ...attrs });
  }
  const error = h('p', { class: 'field-error', id: `${id}-err`, 'aria-live': 'polite' });
  control.setAttribute('aria-describedby', `${id}-err`);
  return h('div', { class: 'field' },
    h('label', { for: id }, label, required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    control,
    ayuda ? h('p', { class: 'field-help' }, ayuda) : null,
    error);
}

export function marcarError(form, name, mensaje) {
  const control = form.elements[name];
  if (!control) return;
  const err = form.querySelector(`#${CSS.escape(control.id)}-err`);
  if (err) err.textContent = mensaje || '';
  control.toggleAttribute('aria-invalid', Boolean(mensaje));
  if (mensaje) control.setAttribute('aria-invalid', 'true');
}

export function limpiarErrores(form) {
  form.querySelectorAll('.field-error').forEach((e) => { e.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
}

// ---------- Componentes ----------
export function boton(texto, onClick, { variante = 'primary', type = 'button', ...attrs } = {}) {
  return h('button', { type, class: `btn btn-${variante}`, onclick: onClick, ...attrs }, texto);
}

export function badge(texto, tipo = 'neutral') {
  return h('span', { class: `badge badge-${tipo}` }, texto);
}

// Listas largas: se muestran de a POR_PAGINA filas con un botón "Mostrar más".
// En el celular las filas son tarjetas más altas: menos por página.
const POR_PAGINA = window.matchMedia?.('(max-width: 640px)').matches ? 12 : 25;

export function tabla(columnas, filas, { vacio = 'Sin registros', caption = '' } = {}) {
  const thead = h('thead', {}, h('tr', {}, columnas.map((c) => h('th', { scope: 'col', class: c.class || null }, c.label))));
  const tbody = h('tbody');
  if (!filas.length) {
    tbody.append(h('tr', {}, h('td', { colspan: columnas.length, class: 'empty' }, vacio)));
  }
  const fila = (f) => h('tr', {}, columnas.map((c) => h('td', { class: c.class || null, 'data-label': c.label }, c.render ? c.render(f) : f[c.key])));
  let mostradas = 0;
  const mas = h('button', { type: 'button', class: 'btn btn-ghost btn-mas' });
  const pie = h('div', { class: 'tabla-pie' }, mas);
  const pintar = () => {
    const tope = Math.min(filas.length, mostradas + POR_PAGINA);
    for (let i = mostradas; i < tope; i++) tbody.append(fila(filas[i]));
    mostradas = tope;
    const quedan = filas.length - mostradas;
    pie.hidden = quedan <= 0;
    mas.textContent = `Mostrar ${Math.min(POR_PAGINA, quedan)} más · quedan ${quedan}`;
  };
  // Primera página más generosa para que listas medianas no necesiten el botón.
  if (filas.length <= POR_PAGINA + 6) { filas.forEach((f) => tbody.append(fila(f))); mostradas = filas.length; pie.hidden = true; } else pintar();
  mas.addEventListener('click', () => { const antes = mostradas; pintar(); tbody.children[antes]?.querySelector('a, button')?.focus(); });
  return h('div', { class: 'table-block' },
    h('div', { class: 'table-wrap' }, h('table', {}, caption ? h('caption', { class: 'sr-only' }, caption) : null, thead, tbody)),
    pie);
}

export function encabezado(titulo, subtitulo = '', acciones = []) {
  return h('div', { class: 'page-head' },
    h('div', {}, h('h1', { id: 'titulo-pagina', tabindex: '-1' }, titulo), subtitulo ? h('p', { class: 'muted' }, subtitulo) : null),
    acciones.length ? h('div', { class: 'page-actions' }, acciones) : null);
}

export function tarjeta(titulo, ...contenido) {
  return h('section', { class: 'card' }, titulo ? h('h2', { class: 'card-title' }, titulo) : null, contenido);
}

// ---------- Modal accesible con <dialog> ----------
export function modal({ titulo, cuerpo, acciones = [], ancho = '' }) {
  const idTitulo = uid('modal');
  const dlg = h('dialog', { class: `modal ${ancho}`, 'aria-labelledby': idTitulo },
    h('div', { class: 'modal-head' },
      h('h2', { id: idTitulo }, titulo),
      h('button', { type: 'button', class: 'btn-icon', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, '×')),
    h('div', { class: 'modal-body' }, cuerpo),
    acciones.length ? h('div', { class: 'modal-actions' }, acciones) : null);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return { dlg, cerrar: () => dlg.close() };
}

// Confirmación con motivo opcional u obligatorio. Devuelve Promise<string|null>.
export function confirmar({ titulo, mensaje, textoOk = 'Confirmar', variante = 'danger', pedirMotivo = false, etiquetaMotivo = 'Motivo' }) {
  return new Promise((resolve) => {
    let resuelto = false;
    const form = h('form', { novalidate: true },
      h('p', {}, mensaje),
      pedirMotivo ? campo({ label: etiquetaMotivo, name: 'motivo', type: 'textarea', required: true, attrs: { maxlength: 200 } }) : null);
    const m = modal({
      titulo, cuerpo: form,
      acciones: [boton('Cancelar', () => m.cerrar(), { variante: 'ghost' }), boton(textoOk, () => form.requestSubmit(), { variante })]
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let motivo = '';
      if (pedirMotivo) {
        motivo = form.elements.motivo.value.trim();
        if (motivo.length < 5) { marcarError(form, 'motivo', 'Escribe un motivo (mínimo 5 caracteres).'); return; }
      }
      resuelto = true;
      resolve(motivo || 'ok');
      m.cerrar();
    });
    m.dlg.addEventListener('close', () => { if (!resuelto) resolve(null); });
  });
}

// ---------- Avisos ----------
export function aviso(mensaje, tipo = 'ok') {
  const zona = document.getElementById('toasts');
  if (!zona) return;
  const t = h('div', { class: `toast toast-${tipo}`, role: tipo === 'error' ? 'alert' : 'status' }, mensaje);
  zona.append(t);
  setTimeout(() => t.remove(), 3800);
}

// ---------- CSV ----------
function celdaCsv(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // evita inyección de fórmulas
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function descargarCsv(nombre, encabezados, filas) {
  const lineas = [encabezados, ...filas].map((f) => f.map(celdaCsv).join(','));
  const blob = new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
