// CRUD genérico para catálogos simples (categorías, proveedores).
import * as S from '../store.js';
import { guardarEn, borrarDe } from '../domain.js';
import { h, limpiar, tabla, encabezado, boton, campo, modal, aviso, marcarError, limpiarErrores, confirmar } from '../ui.js';

/**
 * cfg: { coleccion, contador, titulo, subtitulo, singular, campos: [{name,label,required,ayuda,validar(v,todos,item)->msg}],
 *        columnas, enUso(item)->string|null }
 */
export function crudSimple(main, cfg) {
  const lista = h('div');
  main.append(encabezado(cfg.titulo, cfg.subtitulo, [boton(`+ Nueva ${cfg.singular}`.replace('Nueva proveedor', 'Nuevo proveedor'), () => formulario(null))]), lista);

  function pintar() {
    limpiar(lista);
    const items = S.get(cfg.coleccion);
    lista.append(tabla([
      ...cfg.columnas,
      {
        label: 'Acciones', render: (it) => h('div', { class: 'actions' },
          boton('Editar', () => formulario(it), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Editar ${it.nombre}` }),
          boton('Eliminar', () => eliminar(it), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Eliminar ${it.nombre}` }))
      }
    ], items, { caption: cfg.titulo }));
  }

  function formulario(item) {
    const form = h('form', { class: 'form-grid', novalidate: true },
      cfg.campos.map((c) => h('div', { class: c.ancho ? 'span-2' : null },
        campo({ label: c.label, name: c.name, required: c.required, value: item ? item[c.name] : '', ayuda: c.ayuda, type: c.type, attrs: { maxlength: c.max || 120, ...(c.attrs || {}) } }))));
    const m = modal({
      titulo: item ? `Editar ${item.nombre}` : `Nueva ${cfg.singular}`.replace('Nueva proveedor', 'Nuevo proveedor'), cuerpo: form, ancho: 'ancho',
      acciones: [boton('Cancelar', () => m.cerrar(), { variante: 'ghost' }), boton('Guardar', () => form.requestSubmit())]
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      limpiarErrores(form);
      const todos = S.get(cfg.coleccion);
      const datos = {};
      let ok = true;
      for (const c of cfg.campos) {
        const v = form.elements[c.name].value.trim();
        datos[c.name] = v;
        let msg = '';
        if (c.required && !v) msg = 'Campo obligatorio.';
        else if (v && c.validar) msg = c.validar(v, todos, item) || '';
        if (msg) { marcarError(form, c.name, msg); ok = false; }
      }
      if (!ok) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }
      try { await guardarEn(cfg.coleccion, datos, item?.id); } catch (er) { marcarError(form, cfg.campos[0].name, er.message); return; }
      aviso('Guardado.');
      m.cerrar();
      pintar();
    });
  }

  async function eliminar(item) {
    const uso = cfg.enUso(item);
    if (uso) { aviso(`No se puede eliminar: ${uso}`, 'error'); return; }
    const r = await confirmar({ titulo: 'Eliminar', mensaje: `¿Eliminar "${item.nombre}"? Esta acción no se puede deshacer.`, textoOk: 'Eliminar' });
    if (!r) return;
    try { await borrarDe(cfg.coleccion, item.id); } catch (er) { aviso(er.message, 'error'); return; }
    aviso('Eliminado.');
    pintar();
  }

  pintar();
}

export const nombreUnico = (etiqueta) => (v, todos, item) =>
  (todos.some((x) => x.nombre.toLowerCase() === v.toLowerCase() && x.id !== item?.id) ? `Ya existe ${etiqueta} con ese nombre.` : '');
