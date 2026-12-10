import * as S from '../store.js';
import { h, limpiar, money, num, tabla, encabezado, boton, campo, tarjeta, aviso, parseNumero, fechaHora, round2, confirmar, marcarError, limpiarErrores } from '../ui.js';
import { resumenTurno, cerrarTurno, nombreUsuario } from '../domain.js';

export default function cierre(main, ctx) {
  const turno = ctx.turno();
  main.append(encabezado('Cierre de turno', 'Cuadre de caja: ventas por método de pago y efectivo esperado vs. contado.'));

  if (turno) {
    const r = resumenTurno(turno);
    const resumen = h('dl', { class: 'summary' },
      ...par('Apertura', fechaHora(turno.apertura)),
      ...par('Cajero', nombreUsuario(turno.usuarioId)),
      ...par('Ventas emitidas', num(r.ventas)),
      ...par('Ventas anuladas', num(r.anuladas)),
      ...par('Efectivo', money(r.efectivo)),
      ...par('Tarjeta', money(r.tarjeta)),
      ...par('Transferencia', money(r.transferencia)),
      ...par('Total vendido', money(r.total)),
      ...par('Fondo inicial', money(turno.fondo)),
      ...par('Efectivo esperado en caja', money(r.esperado)));

    const diff = h('div', { class: 'diff ok', 'aria-live': 'polite' });
    const form = h('form', { novalidate: true },
      campo({ label: 'Efectivo contado (USD)', name: 'contado', required: true, attrs: { inputmode: 'decimal', placeholder: r.esperado.toFixed(2) } }),
      diff,
      h('div', { class: 'mt' }, campo({ label: 'Observación', name: 'obs', type: 'textarea', attrs: { maxlength: 200, placeholder: 'Opcional. Obligatoria si hay diferencia.' } })),
      boton('Cerrar turno', null, { type: 'submit', class: 'btn btn-primary mt' }));

    const actualizar = () => {
      const c = parseNumero(form.elements.contado.value);
      limpiar(diff);
      if (!Number.isFinite(c)) { diff.className = 'diff ok'; diff.append(h('span', {}, 'Ingresa el efectivo contado')); return; }
      const d = round2(c - r.esperado);
      diff.className = `diff ${d === 0 ? 'ok' : d > 0 ? 'over' : 'short'}`;
      diff.append(h('span', {}, d === 0 ? 'Caja cuadrada' : d > 0 ? 'Sobrante' : 'Faltante'), h('span', {}, money(Math.abs(d))));
    };
    form.addEventListener('input', actualizar);
    actualizar();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      limpiarErrores(form);
      const c = parseNumero(form.elements.contado.value);
      const obs = form.elements.obs.value.trim();
      if (!Number.isFinite(c)) { marcarError(form, 'contado', 'Monto inválido (número ≥ 0, 2 decimales).'); return; }
      const d = round2(c - r.esperado);
      if (d !== 0 && obs.length < 5) { marcarError(form, 'obs', 'Explica la diferencia (mínimo 5 caracteres).'); return; }
      const ok = await confirmar({ titulo: 'Cerrar turno', mensaje: `Se cerrará el turno #${turno.id} con ${d === 0 ? 'caja cuadrada' : `${d > 0 ? 'sobrante' : 'faltante'} de ${money(Math.abs(d))}`}.`, textoOk: 'Cerrar turno', variante: 'primary' });
      if (!ok) return;
      try { await cerrarTurno(turno.id, c, obs); } catch (er) { aviso(er.message, 'error'); return; }
      aviso('Turno cerrado.');
      ctx.refrescar();
    });

    main.append(h('div', { class: 'grid grid-2' }, tarjeta(`Turno #${turno.id} abierto`, resumen), tarjeta('Arqueo de efectivo', form)));
  } else {
    main.append(tarjeta('Sin turno abierto', h('p', {}, 'No tienes un turno abierto. Abre uno desde el punto de venta.'), boton('Ir al punto de venta', () => ctx.navegar('pos'))));
  }

  const historial = S.get('turnos')
    .filter((t) => t.estado === 'cerrado' && (ctx.esGerencia || t.usuarioId === ctx.usuario.id))
    .sort((a, b) => b.id - a.id);
  const cajaHist = tarjeta(ctx.esGerencia ? 'Turnos cerrados (todos los cajeros)' : 'Mis turnos cerrados');
  cajaHist.append(tabla([
    { label: 'Turno', render: (t) => `#${t.id}` },
    { label: 'Cajero', render: (t) => nombreUsuario(t.usuarioId) },
    { label: 'Apertura', render: (t) => fechaHora(t.apertura) },
    { label: 'Cierre', render: (t) => fechaHora(t.cierre.fecha) },
    { label: 'Ventas', class: 'num', render: (t) => num(t.cierre.ventas) },
    { label: 'Total', class: 'num', render: (t) => money(t.cierre.total) },
    { label: 'Esperado', class: 'num', render: (t) => money(t.cierre.esperado) },
    { label: 'Contado', class: 'num', render: (t) => money(t.cierre.contado) },
    { label: 'Diferencia', class: 'num', render: (t) => h('span', { class: t.cierre.diferencia < 0 ? 'delta-down' : t.cierre.diferencia > 0 ? 'delta-up' : null }, money(t.cierre.diferencia)) },
    { label: 'Observación', render: (t) => t.cierre.observacion || '—' }
  ], historial, { vacio: 'Aún no hay turnos cerrados.' }));
  main.append(h('div', { class: 'mt-1' }, cajaHist));
}

function par(a, b) { return [h('dt', {}, a), h('dd', {}, b)]; }
