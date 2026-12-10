import * as S from '../store.js';
import { h, limpiar, money, num, encabezado, boton, campo, modal, aviso, parseNumero, decimalesUnidad, round2, tarjeta, marcarError, limpiarErrores } from '../ui.js';
import { calcularTotales, registrarVenta, precioConIva, netoLinea, ivaPct, clientePorId } from '../domain.js';
import { elegirCliente, etiquetaIdentificacion } from './clientes.js';
import { normalizar } from './productos.js';
import { ticketVenta, imprimirTicket } from './ticket.js';
import { abrirEscaner, verEtiquetas } from './escaner.js';
import { abrirProforma } from './proforma.js';

export default function pos(main, ctx) {
  const cfg = S.get('config');
  const turno = ctx.turno();
  if (!turno) { pantallaAbrirTurno(main, ctx); return; }

  const limite = ctx.esGerencia ? 100 : Number(cfg.descMaxCajero) || 0;
  const carrito = [];
  let descGlobal = 0;
  let ultimaVenta = null;
  let clienteId = null;

  // ---------- Búsqueda ----------
  const buscar = h('input', { type: 'search', id: 'pos-buscar', placeholder: 'Escanea o escribe nombre, SKU o código y presiona Enter', autocomplete: 'off', 'aria-describedby': 'pos-ayuda' });
  const resultados = h('ul', { class: 'pos-results', 'aria-label': 'Resultados de búsqueda' });

  const coincidencias = () => {
    const q = normalizar(buscar.value.trim());
    const activos = S.get('productos').filter((p) => p.activo);
    if (!q) return activos.slice().sort((a, b) => b.stock - a.stock).slice(0, 12);
    const exacto = activos.filter((p) => p.codigo === buscar.value.trim() || p.sku.toLowerCase() === q);
    if (exacto.length) return exacto;
    return activos.filter((p) => normalizar(`${p.nombre} ${p.sku} ${p.codigo}`).includes(q)).slice(0, 12);
  };

  function pintarResultados() {
    limpiar(resultados);
    const lista = coincidencias();
    if (!lista.length) resultados.append(h('li', { class: 'muted' }, 'Sin coincidencias.'));
    for (const p of lista) {
      const enCarrito = carrito.find((l) => l.productoId === p.id)?.cant || 0;
      const disponible = round2(p.stock - enCarrito);
      resultados.append(h('li', {}, h('button', {
        type: 'button', class: 'pos-item', disabled: disponible <= 0,
        onclick: () => { agregar(p); buscar.focus(); },
        'aria-label': `Agregar ${p.nombre}, ${money(precioConIva(p))}, disponible ${num(disponible)}`
      },
        h('span', { class: 'nombre' }, p.nombre),
        h('span', { class: 'meta' }, `${p.sku} · ${p.grava ? `IVA ${ivaPct()} %` : 'IVA 0 %'}`),
        h('span', { class: 'precio' }, money(precioConIva(p)), h('span', { class: 'meta' }, ' con IVA')),
        h('span', { class: 'meta' }, disponible <= 0 ? 'Sin stock' : `Disponible: ${num(disponible)} ${p.unidad}`))));
    }
  }

  buscar.addEventListener('input', pintarResultados);

  // Escáner con la cámara: busca el código exacto y lo agrega a la venta.
  const btnEscanear = h('button', { type: 'button', class: 'btn btn-scan', 'aria-label': 'Escanear código de barras con la cámara', onclick: () => abrirEscaner((codigo) => {
    const p = S.get('productos').find((x) => x.activo && (x.codigo === codigo || x.sku.toLowerCase() === codigo.toLowerCase()));
    if (!p) { aviso(`No hay un producto con el código ${codigo}.`, 'warn'); return; }
    if (agregar(p)) aviso(`${p.nombre} agregado.`);
    buscar.focus();
  }) }, h('span', { class: 'btn-scan-ico', 'aria-hidden': 'true' }), h('span', {}, 'Escanear'));
  buscar.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const lista = coincidencias().filter((p) => p.stock > 0);
    if (!buscar.value.trim()) return;
    if (!lista.length) { aviso('No hay productos con stock que coincidan.', 'warn'); return; }
    if (agregar(lista[0])) { buscar.value = ''; pintarResultados(); }
  });

  // ---------- Carrito ----------
  function agregar(p, cant = 1) {
    const linea = carrito.find((l) => l.productoId === p.id);
    const actual = linea ? linea.cant : 0;
    if (actual + cant > p.stock) { aviso(`Stock insuficiente de ${p.nombre}: disponible ${num(p.stock)}.`, 'error'); return false; }
    if (linea) linea.cant = round2(linea.cant + cant);
    else carrito.push({ productoId: p.id, nombre: p.nombre, sku: p.sku, precio: p.precio, grava: p.grava, unidad: p.unidad, cant, descPct: 0 });
    pintarCarrito(); pintarResultados();
    return true;
  }

  // Proforma: cotización en PDF o por WhatsApp sin registrar la venta.
  const btnProforma = boton('Proforma (PDF / WhatsApp)', () => abrirProforma(carrito, descGlobal, clientePorId(clienteId)?.nombre), { variante: 'ghost', class: 'btn btn-ghost btn-block mt' });

  const lineasEl = h('ul', { class: 'cart-lines', 'aria-label': 'Productos en la venta' });
  const totalesEl = h('dl', { class: 'totals' });
  const inDescGlobal = h('input', { type: 'text', inputmode: 'decimal', id: 'pos-desc-global', value: '0', 'aria-describedby': 'pos-desc-help' });
  inDescGlobal.addEventListener('change', () => {
    const v = parseNumero(inDescGlobal.value, { dec: 2, max: 100 });
    if (!Number.isFinite(v)) { aviso('Descuento global inválido.', 'error'); inDescGlobal.value = String(descGlobal); return; }
    if (v > limite) { aviso(`El descuento máximo para tu rol es ${limite} %.`, 'error'); inDescGlobal.value = String(descGlobal); return; }
    descGlobal = v; pintarTotales();
  });
  const btnCobrar = boton('Cobrar', () => cobrar(), { class: 'btn btn-primary btn-lg btn-block' });

  // Cliente de la venta: consumidor final o uno registrado (lo necesitará la factura).
  const clienteEl = h('div', { class: 'pos-cliente' });
  function pintarCliente() {
    const c = clientePorId(clienteId);
    limpiar(clienteEl);
    clienteEl.append(
      h('div', {}, h('span', { class: 'muted small' }, 'Cliente'),
        h('strong', { class: 'pos-cliente-nombre' }, c ? c.nombre : 'Consumidor final'),
        c ? h('span', { class: 'muted small' }, etiquetaIdentificacion(c)) : null),
      h('div', { class: 'actions' },
        c ? boton('Quitar', () => { clienteId = null; pintarCliente(); }, { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': 'Volver a consumidor final' }) : null,
        boton(c ? 'Cambiar' : 'Elegir cliente', () => elegirCliente((id) => { clienteId = id; pintarCliente(); }), { variante: 'ghost', class: 'btn btn-ghost btn-sm' })));
  }

  function pintarCarrito() {
    limpiar(lineasEl);
    if (!carrito.length) lineasEl.append(h('li', { class: 'cart-empty' }, 'Agrega productos con el buscador o tocando una tarjeta.'));
    for (const l of carrito) {
      const p = S.get('productos').find((x) => x.id === l.productoId);
      const dec = decimalesUnidad(l.unidad);
      const paso = dec ? 1 : 1;
      const inCant = h('input', { type: 'text', inputmode: 'decimal', value: String(l.cant), 'aria-label': `Cantidad de ${l.nombre}` });
      inCant.addEventListener('change', () => {
        const v = parseNumero(inCant.value, { dec });
        if (!Number.isFinite(v) || v <= 0) { aviso(dec ? 'Cantidad inválida (hasta 2 decimales).' : 'La cantidad debe ser un entero mayor a 0.', 'error'); inCant.value = String(l.cant); return; }
        if (v > p.stock) { aviso(`Stock insuficiente: disponible ${num(p.stock)}.`, 'error'); inCant.value = String(l.cant); return; }
        l.cant = v; pintarCarrito(); pintarResultados();
      });
      const inDesc = h('input', { type: 'text', inputmode: 'decimal', value: String(l.descPct), 'aria-label': `Descuento % de ${l.nombre}` });
      inDesc.addEventListener('change', () => {
        const v = parseNumero(inDesc.value, { dec: 2, max: 100 });
        if (!Number.isFinite(v)) { aviso('Descuento inválido.', 'error'); inDesc.value = String(l.descPct); return; }
        if (v > limite) { aviso(`El descuento máximo para tu rol es ${limite} %.`, 'error'); inDesc.value = String(l.descPct); return; }
        l.descPct = v; pintarCarrito();
      });
      const menos = boton('−', () => { if (l.cant - paso <= 0) quitar(l); else { l.cant = round2(l.cant - paso); pintarCarrito(); pintarResultados(); } }, { variante: 'ghost', 'aria-label': `Restar uno a ${l.nombre}` });
      const mas = boton('+', () => agregar(p, paso), { variante: 'ghost', 'aria-label': `Sumar uno a ${l.nombre}` });
      lineasEl.append(h('li', { class: 'cart-line' },
        h('div', {}, h('div', { class: 'nombre' }, l.nombre), h('div', { class: 'muted small' }, `${money(l.precio)} + ${l.grava ? `IVA ${ivaPct()} %` : 'IVA 0 %'} · ${l.sku}`)),
        h('strong', { class: 'num' }, money(netoLinea(l, 0))),
        h('div', { class: 'controls' },
          h('span', { class: 'qty' }, menos, inCant, mas),
          h('label', {}, 'Desc. %', inDesc),
          boton('Quitar', () => quitar(l), { variante: 'ghost', class: 'btn btn-ghost btn-sm', 'aria-label': `Quitar ${l.nombre}` }))));
    }
    pintarTotales();
  }

  function quitar(l) { carrito.splice(carrito.indexOf(l), 1); pintarCarrito(); pintarResultados(); }

  function pintarTotales() {
    const t = calcularTotales(carrito, descGlobal);
    limpiar(totalesEl);
    const par = (a, b, clase) => [h('dt', { class: clase }, a), h('dd', { class: clase }, b)];
    totalesEl.append(
      ...par('Subtotal bruto', money(t.bruto)),
      ...(t.descuento ? par('Descuentos', `−${money(t.descuento)}`) : []),
      ...par('Subtotal 0 %', money(t.sub0)),
      ...par(`Subtotal ${ivaPct()} %`, money(t.sub15)),
      ...par(`IVA ${ivaPct()} %`, money(t.iva)),
      ...par('Total', money(t.total), 'total'));
    btnCobrar.disabled = !carrito.length;
    btnProforma.disabled = !carrito.length;
    btnCobrar.textContent = carrito.length ? `Cobrar ${money(t.total)}` : 'Cobrar';
  }

  // ---------- Cobro ----------
  function cobrar() {
    if (!carrito.length) return;
    const t = calcularTotales(carrito, descGlobal);
    let metodo = 'efectivo';
    const metodos = [['efectivo', 'Efectivo'], ['tarjeta', 'Tarjeta'], ['transferencia', 'Transferencia'], ['mixto', 'Mixto']];
    const radios = h('div', { class: 'pay-methods', role: 'radiogroup', 'aria-label': 'Método de pago' },
      metodos.map(([v, t2]) => {
        const id = `pm-${v}`;
        const r = h('input', { type: 'radio', name: 'metodo', id, value: v, checked: v === metodo });
        r.addEventListener('change', () => { metodo = v; pintarPago(); });
        return [r, h('label', { for: id }, t2)];
      }));
    const zona = h('div');
    const form = h('form', { novalidate: true },
      h('p', { class: 'kpi-value' }, `Total: ${money(t.total)}`),
      radios, zona);
    const m = modal({
      titulo: 'Cobrar venta', cuerpo: form,
      acciones: [boton('Volver', () => m.cerrar(), { variante: 'ghost' }), boton('Confirmar venta', () => form.requestSubmit(), { variante: 'ok', class: 'btn btn-ok' })]
    });

    function pintarPago() {
      limpiar(zona);
      if (metodo === 'efectivo' || metodo === 'mixto') {
        if (metodo === 'mixto') {
          zona.append(h('div', { class: 'form-grid' },
            campo({ label: 'Con tarjeta', name: 'tarjeta', value: '0', attrs: { inputmode: 'decimal' } }),
            campo({ label: 'Con transferencia', name: 'transferencia', value: '0', attrs: { inputmode: 'decimal' } })),
          h('p', { class: 'muted small mt', id: 'resto' }));
        }
        zona.append(campo({ label: 'Efectivo recibido', name: 'recibido', value: metodo === 'efectivo' ? t.total.toFixed(2) : '', attrs: { inputmode: 'decimal' } }));
        const sugerencias = [...new Set([t.total, Math.ceil(t.total), Math.ceil(t.total / 5) * 5, Math.ceil(t.total / 10) * 10, 20, 50].filter((x) => x >= t.total))].slice(0, 5);
        if (metodo === 'efectivo') {
          zona.append(h('div', { class: 'quick-cash', 'aria-label': 'Montos rápidos' }, sugerencias.map((s) => boton(money(s), () => { form.elements.recibido.value = s.toFixed(2); calcular(); }, { variante: 'ghost', class: 'btn btn-ghost btn-sm' }))));
        }
        zona.append(h('div', { class: 'change', id: 'vuelto', 'aria-live': 'polite' }));
        calcular();
      } else {
        zona.append(h('p', { class: 'muted' }, metodo === 'tarjeta' ? 'Se cobra el total con tarjeta (datáfono simulado).' : 'Se registra el total como transferencia recibida.'));
      }
      form.querySelector('input[name="recibido"], input[name="tarjeta"]')?.focus();
    }

    function montos() {
      const f = form.elements;
      let tarjeta = 0, transferencia = 0, efectivo = 0;
      if (metodo === 'tarjeta') tarjeta = t.total;
      else if (metodo === 'transferencia') transferencia = t.total;
      else if (metodo === 'efectivo') efectivo = t.total;
      else {
        tarjeta = parseNumero(f.tarjeta.value || '0');
        transferencia = parseNumero(f.transferencia.value || '0');
        efectivo = round2(t.total - (tarjeta || 0) - (transferencia || 0));
      }
      const recibido = f.recibido ? parseNumero(f.recibido.value || '0') : 0;
      return { tarjeta, transferencia, efectivo, recibido };
    }

    function calcular() {
      const x = montos();
      const vueltoEl = zona.querySelector('#vuelto');
      const resto = zona.querySelector('#resto');
      if (resto) resto.textContent = Number.isFinite(x.efectivo) ? `Resta por cobrar en efectivo: ${money(Math.max(x.efectivo, 0))}` : '';
      if (!vueltoEl) return;
      if (!Number.isFinite(x.recibido) || !Number.isFinite(x.efectivo)) { vueltoEl.className = 'change bad'; vueltoEl.textContent = 'Monto inválido'; return; }
      const v = round2(x.recibido - x.efectivo);
      vueltoEl.className = v < 0 ? 'change bad' : 'change';
      limpiar(vueltoEl);
      vueltoEl.append(h('span', {}, v < 0 ? 'Falta' : 'Vuelto'), h('span', {}, money(Math.abs(v))));
    }
    form.addEventListener('input', calcular);
    pintarPago();

    let enviando = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (enviando) return;
      limpiarErrores(form);
      const x = montos();
      if ([x.tarjeta, x.transferencia, x.efectivo].some((n) => !Number.isFinite(n))) { marcarError(form, 'tarjeta', 'Revisa los montos (números ≥ 0, 2 decimales).'); return; }
      if (x.efectivo < 0) { marcarError(form, 'tarjeta', 'Tarjeta + transferencia superan el total.'); return; }
      if (x.efectivo > 0 && (!Number.isFinite(x.recibido) || x.recibido + 0.005 < x.efectivo)) { marcarError(form, 'recibido', `Debe recibir al menos ${money(x.efectivo)}.`); return; }
      enviando = true;
      const confirmarBtn = m.dlg.querySelector('.btn-ok');
      if (confirmarBtn) { confirmarBtn.disabled = true; confirmarBtn.textContent = 'Registrando…'; }
      try {
        const venta = await registrarVenta({
          lineas: carrito, descGlobalPct: descGlobal, metodo,
          pagos: { efectivo: x.efectivo, tarjeta: x.tarjeta, transferencia: x.transferencia },
          recibido: x.recibido, clienteId
        });
        m.cerrar();
        ultimaVenta = venta;
        carrito.length = 0; descGlobal = 0; inDescGlobal.value = '0'; clienteId = null;
        pintarCarrito(); pintarResultados(); pintarCliente();
        mostrarTicket(venta);
      } catch (er) {
        aviso(er.message, 'error');
        if (confirmarBtn) { confirmarBtn.disabled = false; confirmarBtn.textContent = 'Confirmar venta'; }
      } finally { enviando = false; }
    });
  }

  function mostrarTicket(venta) {
    const m = modal({
      titulo: `Venta ${venta.numero} registrada`,
      cuerpo: h('div', {}, venta.vuelto > 0 ? h('div', { class: 'change' }, h('span', {}, 'Entregar vuelto'), h('span', {}, money(venta.vuelto))) : null, h('div', { class: 'mt' }, ticketVenta(venta))),
      acciones: [boton('Imprimir ticket', () => imprimirTicket(venta), { variante: 'ghost' }), boton('Nueva venta', () => m.cerrar())]
    });
    m.dlg.addEventListener('close', () => buscar.focus());
  }

  // ---------- Layout ----------
  main.append(encabezado('Punto de venta', `Turno #${turno.id} abierto · fondo ${money(turno.fondo)}`, [
    boton('Códigos de prueba', () => verEtiquetas(S.get('productos').filter((p) => p.activo && p.stock > 0).slice(0, 8)), { variante: 'ghost' }),
    boton('Reimprimir último', () => (ultimaVenta ? imprimirTicket(ultimaVenta) : aviso('Aún no hay ventas en esta sesión.', 'warn')), { variante: 'ghost' }),
    boton('Cierre de turno', () => ctx.navegar('cierre'), { variante: 'ghost' })]));

  main.append(h('div', { class: 'pos' },
    h('section', { class: 'card', 'aria-label': 'Buscar productos' },
      h('div', { class: 'field pos-search' }, h('label', { for: 'pos-buscar' }, 'Producto'), h('div', { class: 'pos-search-fila' }, buscar, btnEscanear),
        h('p', { class: 'field-help', id: 'pos-ayuda' }, 'Enter agrega la primera coincidencia. Prueba: "foco", "PLO-002" o un código que empiece con 200.')),
      resultados),
    h('section', { class: 'card cart', 'aria-label': 'Venta actual' },
      h('h2', { class: 'card-title' }, 'Venta actual'),
      lineasEl,
      h('div', { class: 'desc-global' }, h('label', { for: 'pos-desc-global' }, 'Descuento global %'), inDescGlobal,
        h('p', { class: 'field-help', id: 'pos-desc-help' }, ctx.esGerencia ? 'Sin límite para tu rol.' : `Máximo ${limite} % para cajero.`)),
      clienteEl,
      totalesEl,
      btnCobrar,
      btnProforma,
      boton('Vaciar venta', () => { carrito.length = 0; pintarCarrito(); pintarResultados(); }, { variante: 'ghost', class: 'btn btn-ghost btn-block mt' }))));

  pintarResultados();
  pintarCarrito();
  pintarCliente();
  buscar.focus();
}

function pantallaAbrirTurno(main, ctx) {
  const cfg = S.get('config');
  const form = h('form', { novalidate: true },
    h('p', {}, 'Para vender necesitas un turno de caja abierto.'),
    campo({ label: 'Fondo inicial en efectivo (USD)', name: 'fondo', value: String(cfg.fondoCaja ?? 0), required: true, attrs: { inputmode: 'decimal' } }),
    boton('Abrir turno', null, { type: 'submit', class: 'btn btn-primary mt' }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = parseNumero(form.elements.fondo.value);
    if (!Number.isFinite(v)) { marcarError(form, 'fondo', 'Monto inválido.'); return; }
    try { await ctx.abrirTurno(v); } catch (er) { marcarError(form, 'fondo', er.message); return; }
    aviso('Turno abierto.');
    ctx.refrescar();
  });
  main.append(encabezado('Punto de venta'), tarjeta('Abrir turno de caja', form));
}
